/** Bàn chơi online: vào bàn, nghe thay đổi, gọi máy chủ khi tới hạn, gửi nước đi. */
import { create } from 'zustand'
import { callGames, OnlineError, rpc, watchTable } from '../online/backend'
import { sfx } from '../audio/sfx'
import { go, toast } from '../store/ui'
import type { GameId, Settings } from './core/types'

export interface TableSeatInfo { id: string; name: string; bot: boolean; chips: number; seatNo: number; isHost: boolean; online: boolean }
export interface TableSnap {
  serverNow: number
  table: { id: string; code: string; game: GameId; name: string; status: 'lobby' | 'playing' | 'closed'; settings: Settings; version: number; dueAt: number | null; maxSeats: number }
  me: { seatId: string; isHost: boolean }
  seats: TableSeatInfo[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  view: any
}
const KEY = 'loto-table'
const saved = { get: () => { try { return localStorage.getItem(KEY) } catch { return null } }, set: (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY) } catch { /* */ } } }

interface Store {
  snap: TableSnap | null; skew: number; link: 'connecting' | 'live' | 'polling' | 'offline'; busy: boolean
  create(game: GameId, name: string, me: string, settings: Settings): Promise<boolean>
  join(code: string, me: string): Promise<boolean>
  restore(): Promise<void>
  act(move: unknown): Promise<boolean>
  start(): Promise<boolean>
  addBot(): Promise<boolean>
  kick(seat: string): Promise<boolean>
  update(name: string, settings: Settings): Promise<boolean>
  leave(): Promise<void>
}
let unwatch: (() => void) | null = null, timer: number | null = null, inflight = false, lastPing = 0, dueWait = 0

export const useTable = create<Store>((set, get) => {
  const apply = (s: TableSnap | null) => {
    if (!s) return
    const cur = get().snap
    if (cur && cur.table.id === s.table.id && s.table.version < cur.table.version) return
    if (cur && cur.table.id === s.table.id && s.seats.length > cur.seats.length) sfx.join()
    if (cur && s.me.isHost && !cur.me.isHost) toast('Chủ bàn đã rời đi. Giờ bạn là chủ bàn.', 'good')
    set({ snap: s, skew: s.serverNow - Date.now() })
  }
  const drop = (code?: string) => {
    unwatch?.(); unwatch = null; if (timer !== null) clearInterval(timer); timer = null
    saved.set(null); set({ snap: null, link: 'connecting' })
    if (code) { toast(new OnlineError(code).message, 'error'); go('home') }
  }
  const fatal = (e: unknown) => e instanceof OnlineError && ['NOT_MEMBER', 'KICKED', 'TABLE_NOT_FOUND', 'TABLE_CLOSED'].includes(e.code)
  const ping = async () => {
    const id = get().snap?.table.id; if (!id || inflight) return
    inflight = true
    try { apply(await rpc<TableSnap>('table_snapshot', { p_table: id })); lastPing = Date.now(); if (get().link === 'offline') set({ link: 'polling' }) }
    catch (e) { if (fatal(e)) drop((e as OnlineError).code); else { lastPing = Date.now() - 7000; set({ link: 'offline' }) } }
    finally { inflight = false }
  }
  const tick = async () => {
    const id = get().snap?.table.id; if (!id || inflight) return
    inflight = true
    try { apply(await callGames<TableSnap>({ action: 'tick', tableId: id })) } catch (e) { if (fatal(e)) drop((e as OnlineError).code) }
    finally { inflight = false }
  }
  const enter = (s: TableSnap) => {
    unwatch?.(); if (timer !== null) clearInterval(timer)
    set({ snap: null, link: 'connecting' }); apply(s); saved.set(s.table.id); lastPing = Date.now()
    unwatch = watchTable(s.table.id, (v) => { if (v > (get().snap?.table.version ?? 0)) { if (inflight) setTimeout(() => void ping(), 250); else void ping() } },
      (live) => { if (get().link !== 'offline' || live) set({ link: live ? 'live' : 'polling' }) })
    timer = window.setInterval(() => {
      const { snap, skew, link } = get(); if (!snap) return
      const now = Date.now(), due = snap.table.dueAt
      if (due !== null && now + skew >= due) {
        // Chủ bàn hỏi trước, máy khác hỏi trễ hơn một chút để không dồn cùng lúc.
        if (!dueWait) dueWait = now + (snap.me.isHost ? 0 : 500 + Math.random() * 900)
        if (now >= dueWait) { dueWait = now + 1500; void tick() }
        return
      }
      dueWait = 0
      if (now - lastPing > (link === 'live' ? 10_000 : 2_500)) void ping()
    }, 200)
    go('table')
  }
  const guard = async (f: () => Promise<void>) => {
    set({ busy: true })
    try { await f(); return true } catch (e) {
      if (fatal(e) && get().snap) drop((e as OnlineError).code)
      else { toast(e instanceof Error ? e.message : String(e), 'error'); sfx.error() }
      return false
    } finally { set({ busy: false }) }
  }
  const id = () => get().snap!.table.id
  addEventListener('online', () => void ping())
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void ping() })
  return {
    snap: null, skew: 0, link: 'connecting', busy: false,
    create: (game, name, me, settings) => guard(async () => enter(await rpc<TableSnap>('create_table', { p_game: game, p_name: name, p_display_name: me, p_settings: settings }))),
    join: (code, me) => guard(async () => enter(await rpc<TableSnap>('join_table', { p_code: code, p_display_name: me }))),
    restore: async () => {
      const t = saved.get(); if (!t || get().snap) return
      try { enter(await rpc<TableSnap>('table_snapshot', { p_table: t })) } catch (e) { if (fatal(e)) saved.set(null); go('home') }
    },
    act: (move) => guard(async () => apply(await callGames<TableSnap>({ action: 'act', tableId: id(), move }))),
    start: () => guard(async () => apply(await callGames<TableSnap>({ action: 'start', tableId: id() }))),
    addBot: () => guard(async () => apply(await rpc<TableSnap>('add_table_bot', { p_table: id() }))),
    kick: (seat) => guard(async () => apply(await rpc<TableSnap>('kick_seat', { p_table: id(), p_seat: seat }))),
    update: (name, settings) => guard(async () => apply(await rpc<TableSnap>('update_table', { p_table: id(), p_name: name, p_settings: settings }))),
    leave: async () => { const t = get().snap?.table.id; drop(); go('home'); if (t) try { await rpc('leave_table', { p_table: t }) } catch { /* máy chủ tự coi là mất kết nối */ } },
  }
})
export const savedTable = saved.get
/** Mã bàn chơi Tết dùng những từ khác với phòng lô tô. */
export const isTableCode = (code: string) => /^(TET|PHAO|QUAT|DEN|BANH|MUT|LIXI|CHUC|PHUC|LOC|THO|XUAN|HOI|DINH|KEO|TAO|NEP|GIO|VUI|HEN)\b/.test(code.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(\d{4})$/, ' $1'))
