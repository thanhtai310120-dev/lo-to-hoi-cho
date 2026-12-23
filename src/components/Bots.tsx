/** Máy chơi cùng: mỗi máy có mặt mũi, vé thu nhỏ dò theo từng số, và lên tiếng khi sắp thắng. */
import { useEffect, useRef, useState } from 'react'
import { progress } from '../engine/rules'
import { TICKET_HUES } from './Ticket'
import type { Card, GameSettings } from '../engine/types'

export interface BotSeat { id: string; name: string; cards: Card[]; won: boolean }
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const hue = (i: number) => TICKET_HUES[(i + 1) % TICKET_HUES.length]

/** Máy dò chậm hơn MC một nhịp, mỗi máy một tốc độ, cho giống người ngồi cùng chiếu. */
export function useBotActs(bots: BotSeat[], called: number[], settings: GameSettings, gameId: string) {
  const [seen, setSeen] = useState<Record<string, number>>({}), [talk, setTalk] = useState<Record<string, string>>({})
  const len = called.length, before = useRef({ id: gameId, len })
  useEffect(() => {
    const was = before.current; before.current = { id: gameId, len }
    if (was.id !== gameId || len !== was.len + 1) { setTalk({}); setSeen(Object.fromEntries(bots.map((b) => [b.id, len]))); return }
    const chatty = pick(bots)?.id, n = called[len - 1]
    const timers = bots.map((b) => setTimeout(() => {
      setSeen((s) => ({ ...s, [b.id]: len }))
      const p = progress(b.cards[0].grid, called, settings), old = progress(b.cards[0].grid, called.slice(0, -1), settings)
      const say = !b.cards[0] ? '' : p.need === 0 ? 'Lô tô! Lô tô!' : p.need === 1 && (old.need > 1 || b.id === chatty) ? pick([`Chờ số ${p.waiting[0]} thôi!`, 'Một số nữa là tui thắng!', `${p.waiting[0]} ơi, ra đi!`])
        : b.id !== chatty ? '' : p.need < old.need ? pick([`Có ${n}! Còn ${p.need} số nữa.`, 'Trúng rồi, ngon!', `Số ${n} đẹp quá!`]) : pick(['Từ từ, chưa vội.', 'Số này chưa giúp được tui.', 'Quay tiếp đi nào!', 'Dò xong rồi nha!'])
      if (say) setTalk((t) => ({ ...t, [b.id]: say })) // im lặng thì giữ câu vừa nói
    }, 500 + Math.random() * 1500))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, len])
  return bots.map((b, i) => {
    const marks = called.slice(0, Math.min(len, seen[b.id] ?? len)), { need } = progress(b.cards[0].grid, marks, settings)
    return { ...b, hue: hue(i), marks, need, line: b.won ? 'Lô tô! Tui thắng rồi!' : talk[b.id] ?? pick0(i) }
  })
}
const pick0 = (i: number) => ['Tui sẵn sàng rồi!', 'Chơi thôi!', 'Ván này tui thắng nha!', 'Vé tui đẹp lắm!'][i % 4]
export type LiveBot = ReturnType<typeof useBotActs>[0]

/** Mặt rô-bốt vẽ riêng cho game; mắt sáng và ăng-ten nháy khi chỉ còn chờ một số. */
export const BotFace = ({ color, hot, className = '' }: { color: string; hot: boolean; className?: string }) => (
  <svg viewBox="0 0 60 60" className={className} aria-hidden>
    <path d="M30 14V6" stroke="#ffc629" strokeWidth="3" /><circle cx="30" cy="6" r="4" fill={hot ? '#ff5a4e' : '#ffc629'} />
    <rect x="3" y="28" width="7" height="14" rx="3" fill="#ffc629" /><rect x="50" y="28" width="7" height="14" rx="3" fill="#ffc629" />
    <rect x="8" y="13" width="44" height="42" rx="13" fill={color} /><rect x="14" y="21" width="32" height="20" rx="9" fill="#1b0b33" />
    {hot ? <path d="M19 33q4-7 8 0M33 33q4-7 8 0" stroke="#7dffc8" strokeWidth="3" fill="none" strokeLinecap="round" /> : <><circle cx="23" cy="31" r="3.500" fill="#7dffc8" /><circle cx="37" cy="31" r="3.500" fill="#7dffc8" /></>}
    <path d={hot ? 'M22 46q8 7 16 0' : 'M24 47h12'} stroke="#fff4dc" strokeWidth="3" fill="none" strokeLinecap="round" />
  </svg>
)
const MiniTicket = ({ b }: { b: LiveBot }) => {
  const hit = new Set(b.marks)
  return <span className="grid w-[54px] shrink-0 grid-cols-6 gap-px rounded bg-paper p-1" aria-hidden>{b.cards[0].grid.map((row) => { const full = row.every((n) => n === null || hit.has(n)); return row.map((n, c) => <i key={n ?? `g${c}`} className="aspect-square rounded-full" style={{ background: n === null ? 'transparent' : full ? '#d7182a' : hit.has(n) ? '#f5a800' : '#dccfe6' }} />) })}</span>
}
const status = (b: LiveBot) => (b.won ? 'Thắng rồi' : b.need <= 0 ? 'Đủ rồi' : `Thiếu ${b.need} số`)
const badge = (b: LiveBot, idle: string) => (b.won || b.need <= 1 ? 'rounded-md bg-gold px-1.5 font-extrabold text-plum' : idle)

/** Cột bên phải trên máy tính. */
export const BotPanel = ({ bots, started, onOpen }: { bots: LiveBot[]; started: boolean; onOpen: (id: string) => void }) => (
  <section className="panel p-3" aria-label="Máy chơi cùng"><h2 className="px-1 font-slab">Máy chơi cùng bạn</h2>
    <ul className="mt-2 space-y-2">{bots.map((b) => (
      <li key={b.id}><button onClick={() => onOpen(b.id)} aria-label={`Xem vé của ${b.name}`} className="flex w-full items-center gap-2 rounded-xl bg-panel2 p-2 text-left hover:brightness-110">
        <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><BotFace color={b.hue} hot={started && b.need <= 1} className="w-11 shrink-0" /><span className="min-w-0"><b className="block truncate">{b.name}</b>{started && <span className={`text-sm ${badge(b, 'text-muted')}`}>{status(b)}</span>}</span></span>
          <span className="mt-1.5 block min-h-[2lh] rounded-lg rounded-tl-none bg-paper px-2 py-1 text-[13px] font-semibold leading-snug text-plum">{b.line}</span></span>
        <MiniTicket b={b} /></button></li>))}</ul>
  </section>
)
/** Hàng ngang trên điện thoại. */
export const BotStrip = ({ bots, started, onOpen }: { bots: LiveBot[]; started: boolean; onOpen: (id: string) => void }) => (
  <ul className="flex gap-1.5 overflow-x-auto" aria-label="Máy chơi cùng">{bots.map((b) => (
    <li key={b.id} className="min-w-[106px] grow"><button onClick={() => onOpen(b.id)} aria-label={`Xem vé của ${b.name}`} className="flex min-h-12 w-full items-center gap-1.5 rounded-lg bg-panel2 px-1.5 text-left">
      <BotFace color={b.hue} hot={started && b.need <= 1} className="w-9 shrink-0" /><span className="min-w-0 text-[13px] leading-tight"><b className="block truncate">{b.name}</b><span className={`whitespace-nowrap ${badge(b, 'text-muted')}`}>{started ? status(b).replace(' số', '') : 'Sẵn sàng'}</span></span></button></li>))}</ul>
)
