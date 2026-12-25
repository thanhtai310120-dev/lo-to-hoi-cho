import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, Copy, Crown, LogOut, Trophy, UserX } from 'lucide-react'
import { sfx } from '../../audio/sfx'
import { celebrate } from '../../lib/celebrate'
import { MuteButton } from '../../components/ui'
import type { BaseState } from '../core/types'

/** Đồng hồ đã chỉnh theo giờ máy chủ, chạy 4 lần mỗi giây. */
export function useNow(skew = 0) {
  const [t, set] = useState(() => Date.now() + skew)
  useEffect(() => { const i = setInterval(() => set(Date.now() + skew), 250); return () => clearInterval(i) }, [skew])
  return t
}
export const fmtXu = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('vi-VN')}`

/** Thanh thời gian của lượt đang đi. */
export const TurnBar = ({ start, due, now }: { start: number; due: number | null; now: number }) => {
  if (!due) return null
  const p = Math.max(0, Math.min(1, (due - now) / Math.max(1, due - start)))
  return <span className="block h-1.5 overflow-hidden rounded-full bg-black/30"><span className="block h-full rounded-full bg-gold transition-[width] duration-200" style={{ width: `${p * 100}%` }} /></span>
}

interface ShellProps {
  title: string; sub?: string; v: BaseState; me: number | null; now: number; children: ReactNode
  onLeave: () => void; onNext?: () => void; autoNext: boolean; nextLabel?: string; extra?: ReactNode; between?: ReactNode
}
export function GameShell({ title, sub, v, me, now, children, onLeave, onNext, autoNext, nextLabel = 'Ván mới', extra, between }: ShellProps) {
  const [hide, setHide] = useState(false), seen = useRef({ log: v.log.length, over: v.over, hand: v.hand })
  useEffect(() => {
    const p = seen.current
    if (v.hand !== p.hand) setHide(false)
    if (v.log.length !== p.log || v.hand !== p.hand) sfx.tap()
    if (v.over && !p.over) { const d = me !== null ? v.delta[me] ?? 0 : 0; if (d > 0) { sfx.win(); sfx.applause(2); celebrate(false) } else sfx.reveal() }
    seen.current = { log: v.log.length, over: v.over, hand: v.hand }
  }, [v.log.length, v.over, v.hand, me, v.delta])
  const left = v.over && v.due ? Math.max(0, Math.ceil((v.due - now) / 1000)) : 0
  const rank = v.seats.map((s, i) => ({ s, i, d: v.delta[i] ?? 0, c: v.chips[i] })).sort((a, b) => b.d - a.d)
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 px-3 py-2">
        <button className="icon-btn" onClick={onLeave} aria-label="Rời bàn"><LogOut size={19} className="rotate-180" /></button>
        <div className="min-w-0 flex-1"><h1 className="truncate font-slab text-lg leading-tight">{title}</h1>{sub && <p className="truncate text-sm text-muted">{sub}</p>}</div>
        {me !== null && v.chips[me] !== undefined && <span className="rounded-full bg-gold px-2.5 py-1 text-sm font-extrabold whitespace-nowrap text-plum tabular-nums" title="Số xu của bạn">{v.chips[me].toLocaleString('vi-VN')} xu</span>}
        {extra}<MuteButton />
      </header>
      <main className="flex flex-1 flex-col px-2 pb-2 sm:px-4">{children}</main>
      {v.over && !hide && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3" role="dialog" aria-label="Kết quả ván">
          <div className="enter mx-auto max-w-md rounded-2xl bg-panel p-4 shadow-2xl ring-2 ring-gold">
            <h2 className="flex items-center gap-2 font-slab text-xl"><Trophy size={20} className="text-[var(--link)]" /> Kết quả ván {v.hand}</h2>
            <ul className="mt-2 divide-y divide-line">{rank.map(({ s, i, d, c }) => (
              <li key={s.id} className={`flex min-h-10 items-center gap-2 ${i === me ? 'font-extrabold' : ''}`}>
                {s.bot && <Bot size={15} className="text-muted" />}<span className="flex-1 truncate">{s.name}{i === me && ' (bạn)'}</span>
                <span className={`tabular-nums ${d > 0 ? 'text-[var(--link)]' : d < 0 ? 'text-fest' : 'text-muted'}`}>{fmtXu(d)}</span><span className="w-20 text-right text-sm tabular-nums text-muted">{c.toLocaleString('vi-VN')} xu</span>
              </li>))}</ul>
            {between && <div className="mt-3 border-t border-line pt-2">{between}</div>}
            <div className="mt-3 flex gap-2">
              <button className="btn btn-soft btn-sm" onClick={() => setHide(true)}>Xem bàn</button>
              {onNext ? <button className="btn btn-gold btn-sm flex-1" onClick={onNext}>{nextLabel}</button>
                : <p className="grid flex-1 place-items-center text-center text-sm font-semibold text-muted">{autoNext ? `Ván sau bắt đầu sau ${left} giây` : 'Chờ chủ bàn mở ván mới'}</p>}
            </div>
          </div>
        </div>)}
    </div>
  )
}

/** Phòng chờ của bàn online. */
export function TableLobby({ code, link, seats, maxSeats, isHost, meId, min, busy, onAddBot, onKick, onStart, onCopy, rules }: {
  code: string; link: string; seats: { id: string; name: string; bot: boolean; chips: number; isHost: boolean; online: boolean }[]; maxSeats: number; isHost: boolean; meId: string; min: number; busy: boolean
  onAddBot: () => void; onKick: (id: string) => void; onStart: () => void; onCopy: () => void; rules: ReactNode
}) {
  return (
    <div className="space-y-4">
      <section className="panel p-5"><p className="text-sm text-muted">Mã bàn</p><p className="font-slab text-4xl leading-tight text-[var(--link)]">{code}</p>
        <button className="btn btn-gold btn-sm mt-3" onClick={onCopy}><Copy size={16} /> Chép link mời</button><p className="mt-2 break-all text-xs text-muted">{link}</p></section>
      <section className="panel p-5">
        <h2 className="flex items-baseline justify-between font-slab text-lg">Người chơi <span className="font-sans text-sm font-semibold text-muted">{seats.length} trên {maxSeats}</span></h2>
        <ul className="mt-2 divide-y divide-line">{seats.map((p) => (
          <li key={p.id} className="flex min-h-12 items-center gap-2">
            {p.bot && <Bot size={16} className="text-muted" />}<span className={`flex-1 truncate font-semibold ${p.online ? '' : 'opacity-50'}`}>{p.name}{p.id === meId && <span className="text-muted"> (bạn)</span>}</span>
            <span className="text-sm tabular-nums text-muted">{p.chips.toLocaleString('vi-VN')} xu</span>
            {p.isHost && <span className="flex items-center gap-1 rounded-md bg-gold px-2 py-1 text-xs font-extrabold text-plum"><Crown size={14} /> Chủ bàn</span>}
            {isHost && p.id !== meId && <button className="icon-btn" aria-label={`Mời ${p.name} ra khỏi bàn`} onClick={() => onKick(p.id)}><UserX size={18} /></button>}
          </li>))}</ul>
        {isHost && seats.length < maxSeats && <button className="btn btn-soft btn-sm mt-3" disabled={busy} onClick={onAddBot}><Bot size={17} /> Thêm máy chơi</button>}
      </section>
      <details className="panel p-5"><summary className="cursor-pointer font-slab text-lg">Luật chơi</summary><div className="mt-2 space-y-2 text-sm leading-relaxed text-pretty">{rules}</div></details>
      <div className="sticky bottom-0 -mx-4 px-4 pb-4 pt-2">
        {isHost ? <button className="btn btn-gold min-h-14 w-full text-lg" disabled={busy || seats.length < min} onClick={onStart}>{seats.length < min ? `Cần ít nhất ${min} người hoặc máy` : 'Bắt đầu'}</button>
          : <p className="grid min-h-14 place-items-center rounded-xl bg-panel font-semibold">Chờ chủ bàn bắt đầu</p>}
      </div>
    </div>
  )
}
