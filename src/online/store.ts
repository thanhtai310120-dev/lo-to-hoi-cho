import { create } from 'zustand'
import { sfx } from '../audio/sfx'
import type { GameSettings } from '../engine/types'
import { go, toast } from '../store/ui'
import { backend, OnlineError } from './backend'
import type { Snapshot } from './types'

const KEY = 'loto-room'
const saved = { get: () => { try { return localStorage.getItem(KEY) } catch { return null } }, set: (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY) } catch { /* trình duyệt chặn lưu trữ */ } } }

interface OnlineStore {
  snap: Snapshot | null
  /** Chênh lệch đồng hồ máy chủ so với máy này, tính bằng ms. */
  skew: number
  link: 'connecting' | 'live' | 'polling' | 'offline'
  busy: boolean
  /** Dấu vừa bấm nhưng máy chủ chưa xác nhận: `${cardId}:${số}` -> bật/tắt. */
  pending: Record<string, boolean>
  act: (f: (room: string) => Promise<Snapshot | null | void>, quiet?: string[]) => Promise<boolean>
  create: (name: string, me: string, s: GameSettings) => Promise<boolean>
  join: (code: string, me: string, cards: number | null) => Promise<boolean>
  restore: () => Promise<void>
  mark: (card: string, n: number, on: boolean) => Promise<void>
  flushMarks: () => Promise<void>
  leave: () => Promise<void>
}

let unwatch: (() => void) | null = null, timer: number | null = null
let lastTick = 0, inflight = false, dueAt = 0
const marksInFlight = new Set<Promise<void>>()

export const useOnline = create<OnlineStore>((set, get) => {
  const apply = (s: Snapshot) => {
    const cur = get().snap
    if (cur && cur.room.id === s.room.id) {
      if (s.room.version < cur.room.version) return // câu trả lời cũ tới muộn
      if (s.players.length > cur.players.length) sfx.join()
      if (s.me.isHost && !cur.me.isHost) toast('Chủ phòng đã rời đi. Giờ bạn là người quản trò.', 'good')
    }
    set({ snap: s, skew: s.serverNow - Date.now() })
  }
  const drop = (code?: string) => {
    unwatch?.(); unwatch = null
    if (timer !== null) clearInterval(timer)
    timer = null; saved.set(null); set({ snap: null, link: 'connecting', pending: {} })
    if (code) { toast(new OnlineError(code).message, 'error'); go('home') }
  }
  const fatal = (e: unknown) => e instanceof OnlineError && ['NOT_MEMBER', 'KICKED', 'ROOM_NOT_FOUND'].includes(e.code)

  const refresh = async (heartbeat: boolean) => {
    const id = get().snap?.room.id
    if (!id || inflight) return
    inflight = true
    try {
      const s = await (heartbeat ? backend.tick(id) : backend.state(id))
      if (heartbeat) lastTick = Date.now()
      if (get().snap?.room.id === id) apply(s)
      if (get().link === 'offline') set({ link: 'polling' })
    } catch (e) {
      if (fatal(e)) drop((e as OnlineError).code)
      else { lastTick = Date.now() - 7000; set({ link: 'offline' }) } // thử lại sau 3 giây
    } finally { inflight = false }
  }
  const enter = (s: Snapshot) => {
    unwatch?.(); if (timer !== null) clearInterval(timer)
    set({ snap: null, pending: {}, link: 'connecting' }); apply(s); saved.set(s.room.id); lastTick = Date.now()
    unwatch = backend.watch(s.room.id, (v) => { if (v > (get().snap?.room.version ?? 0)) { if (inflight) setTimeout(() => void refresh(false), 250); else void refresh(false) } },
      (live) => { if (get().link !== 'offline' || live) set({ link: live ? 'live' : 'polling' }) })
    timer = window.setInterval(() => {
      const { snap, skew, link } = get(); if (!snap) return
      const now = Date.now(), g = snap.session
      const due = g.status === 'playing' || g.status === 'paused' ? (g.claimUntil ?? (g.status === 'playing' ? g.nextDrawAt : null)) : null
      if (due !== null && now + skew >= due) {
        // Máy của chủ phòng hỏi trước, máy khác hỏi trễ hơn một chút để không dồn cùng lúc.
        if (!dueAt) dueAt = now + (snap.me.isHost ? 0 : 500 + Math.random() * 900)
        if (now >= dueAt) { dueAt = now + 1200; void refresh(true) }
        return
      }
      dueAt = 0
      if (now - lastTick > (link === 'live' ? 10_000 : link === 'offline' ? 10_000 : 2_500)) void refresh(true)
    }, 250)
    go('room')
  }
  const guard = async (f: () => Promise<void>, quiet: string[] = []) => {
    set({ busy: true })
    try { await f(); return true } catch (e) {
      if (fatal(e) && get().snap) drop((e as OnlineError).code)
      else if (!(e instanceof OnlineError && quiet.includes(e.code))) { toast(e instanceof Error ? e.message : String(e), 'error'); sfx.error() }
      return false
    } finally { set({ busy: false }) }
  }

  addEventListener('online', () => void refresh(true))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(true) })

  return {
    snap: null, skew: 0, link: 'connecting', busy: false, pending: {},
    act: (f, quiet) => guard(async () => { const id = get().snap?.room.id; if (!id) return; const s = await f(id); if (s) apply(s) }, quiet),
    create: (name, me, s) => guard(async () => enter(await backend.create(name, me, s))),
    join: (code, me, cards) => guard(async () => enter(await backend.join(code, me, cards))),
    restore: async () => {
      const id = saved.get(); if (!id || get().snap) return
      try { enter(await backend.tick(id)) } catch (e) { if (fatal(e)) saved.set(null); go('home'); toast(e instanceof Error ? e.message : String(e), 'error') }
    },
    mark: (card, n, on) => {
      const k = `${card}:${n}`
      set((s) => ({ pending: { ...s.pending, [k]: on } }))
      const job = (async () => {
        try {
          await backend.mark(card, n, on)
          set((s) => s.snap ? { snap: { ...s.snap, cards: s.snap.cards.map((c) => c.id !== card ? c : { ...c, marks: on ? [...new Set([...c.marks, n])] : c.marks.filter((m) => m !== n) }) } } : {})
        } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error') }
        finally { set((s) => { if (s.pending[k] !== on) return {}; const p = { ...s.pending }; delete p[k]; return { pending: p } }) }
      })()
      marksInFlight.add(job); void job.finally(() => marksInFlight.delete(job))
      return job
    },
    flushMarks: async () => { await Promise.all(marksInFlight) },
    leave: async () => {
      const id = get().snap?.room.id; drop(); go('home')
      if (id) try { await backend.leave(id) } catch { /* máy chủ sẽ tự coi là mất kết nối */ }
    },
  }
})
export const savedRoom = saved.get
