/** Hò "Đợi!": khi vé chỉ còn thiếu một số là kinh, người chơi bấm để cả phòng cùng biết. */
import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { AnimatePresence, motion } from 'motion/react'
import { Megaphone } from 'lucide-react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { mc, useMc } from '../audio/mc'
import { sfx } from '../audio/sfx'
import { progress } from '../engine/rules'
import { connect } from '../online/backend'
import type { View } from './view'

export interface DoiCall { key: string; name: string; nums: number[]; at: number; mine?: boolean; bot?: boolean }
interface DoiStore { calls: DoiCall[]; sent: Record<string, string>; push(c: DoiCall): boolean; markSent(deck: string, sig: string): void; reset(): void }
export const useDoi = create<DoiStore>((set, get) => ({
  calls: [], sent: {},
  push: (c) => { if (get().calls.some((x) => x.key === c.key)) return false; set({ calls: [...get().calls, c].slice(-8) }); return true },
  markSent: (deck, sig) => set({ sent: { ...get().sent, [deck]: sig } }),
  reset: () => set({ calls: [], sent: {} }),
}))

let channel: RealtimeChannel | null = null, channelCode = ''
function cheer(persona: View['settings']['persona']) {
  sfx.join(); sfx.cheer()
  if (!useMc.getState().speaking) void mc.say('doi', persona)
}
/** Nhận tiếng hò của người khác trong phòng online (qua kênh realtime, không cần đổi máy chủ). */
export function useDoiChannel(v: View) {
  const code = v.mode === 'online' ? v.code ?? '' : '', persona = v.settings.persona
  useEffect(() => { useDoi.getState().reset() }, [v.id])
  useEffect(() => {
    if (!code) return
    let dead = false
    void connect().then((c) => {
      if (dead) return
      const ch = c.channel(`loto-doi-${code}`, { config: { broadcast: { self: false, ack: false } } })
      ch.on('broadcast', { event: 'doi' }, ({ payload }) => {
        const p = payload as { key: string; name: string; nums: number[] }
        if (typeof p?.name !== 'string' || !Array.isArray(p.nums)) return
        if (useDoi.getState().push({ key: String(p.key), name: p.name.slice(0, 30), nums: p.nums.map(Number).filter((n) => n >= 1 && n <= 60).slice(0, 6), at: Date.now() })) cheer(persona)
      }).subscribe()
      channel = ch; channelCode = code
    }).catch(() => { /* không có mạng: vẫn hò được trên máy mình */ })
    return () => { dead = true; if (channelCode === code) { void channel?.unsubscribe(); channel = null; channelCode = '' } }
  }, [code, persona])
}

export function announce(v: View, name: string, nums: number[], opts: { mine?: boolean; bot?: boolean } = {}) {
  const key = `${v.id}:${name}:${nums.join(',')}`
  if (!useDoi.getState().push({ key, name, nums, at: Date.now(), ...opts })) return
  cheer(v.settings.persona)
  if (opts.mine && channel) void channel.send({ type: 'broadcast', event: 'doi', payload: { key, name, nums } })
}

/** Các vé của một người đang chờ đúng một số: trả về những số đang chờ. */
export function waitingOf(cards: View['decks'][0]['cards'], called: number[], v: View) {
  const set = new Set<number>()
  for (const c of cards) {
    const hits = v.settings.markMode === 'auto' ? called : c.marks.filter((n) => called.includes(n))
    const p = progress(c.grid, hits, v.settings)
    if (p.need === 1) p.waiting.forEach((n) => set.add(n))
  }
  return [...set].sort((a, b) => a - b)
}

/** Nút "Đợi!" cho từng người đang cầm vé trên máy này. */
export function DoiButtons({ v, called }: { v: View; called: number[] }) {
  const sent = useDoi((s) => s.sent), playing = v.status === 'playing' || v.status === 'paused'
  const ready = useMemo(() => v.decks.map((d) => ({ d, nums: waitingOf(d.cards, called, v) })).filter((x) => x.nums.length), [v, called])
  if (!playing || v.claimUntil !== null || !ready.length) return null
  return (
    <div className="space-y-1.5">
      {ready.map(({ d, nums }) => {
        const sig = nums.join(','), done = sent[d.playerId] === sig
        return (
          <button key={d.playerId} disabled={done} onClick={() => { useDoi.getState().markSent(d.playerId, sig); announce(v, d.name, nums, { mine: true }) }}
            className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-4 text-lg font-extrabold shadow-lg transition ${done ? 'bg-panel2 text-muted' : 'animate-pulse bg-gold text-plum ring-4 ring-gold/40 hover:animate-none'}`}>
            <Megaphone size={22} />
            {done ? <span className="text-base">{v.decks.length > 1 ? `${d.name} đã hò đợi` : 'Đã hò đợi'}, chờ số {nums.join(', ')}</span>
              : <span>Hò: Đợi!{v.decks.length > 1 && ` (${d.name})`} <span className="block text-sm font-semibold">Còn một số nữa: {nums.join(', ')}</span></span>}
          </button>)
      })}
    </div>
  )
}

/** Băng rôn hiện giữa màn hình khi có người hò đợi. */
export function DoiBanner() {
  const calls = useDoi((s) => s.calls), last = calls.at(-1), [, force] = useState(0), now = Date.now()
  const fresh = last && now - last.at < 4500 ? last : null
  const others = calls.filter((c) => c !== last && now - c.at < 60_000).slice(-3)
  useEffect(() => { if (!fresh) return; const t = setTimeout(() => force((x) => x + 1), 4600); return () => clearTimeout(t) }, [fresh])
  return (
    <AnimatePresence>
      {fresh && (
        <motion.div key={fresh.key} role="status" aria-live="assertive" initial={{ y: -80, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0 }}
          className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3">
          <div className="max-w-md rounded-2xl bg-fest px-5 py-3 text-center text-white shadow-2xl ring-4 ring-gold">
            <p className="flex items-center justify-center gap-2 font-slab text-2xl"><Megaphone size={24} /> {fresh.name} hò: ĐỢI!</p>
            <p className="text-sm font-semibold">Chờ số {fresh.nums.join(', ')}{others.length > 0 && `. Cũng đang đợi: ${others.map((c) => c.name).join(', ')}`}</p>
          </div>
        </motion.div>)}
    </AnimatePresence>
  )
}
