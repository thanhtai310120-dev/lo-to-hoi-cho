import type { CSSProperties, ReactNode } from 'react'
import { Bot } from 'lucide-react'
import { PlayingCard } from './Card'
import { TurnBar, fmtXu } from './Shell'

/** Ô tên một người chơi trên bàn. */
export function SeatTag({ name, bot, chips, active, me, delta, children, turn }: {
  name: string; bot: boolean; chips?: number; active?: boolean; me?: boolean; delta?: number | null; children?: ReactNode; turn?: { start: number; due: number | null; now: number }
}) {
  return (
    <div className={`min-w-0 rounded-xl px-2 py-1.5 ${active ? 'bg-gold/90 text-plum' : 'bg-black/25'} ${me ? 'ring-2 ring-gold/70' : ''}`}>
      <p className="flex items-center gap-1 truncate text-sm font-extrabold">{bot && <Bot size={14} className="shrink-0" />}<span className="truncate">{name}{me && ' (bạn)'}</span></p>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold">
        {chips !== undefined && <span className="tabular-nums opacity-85">{chips.toLocaleString('vi-VN')} xu</span>}
        {delta ? <span className={`rounded px-1 tabular-nums ${delta > 0 ? 'bg-gold text-plum' : 'bg-fest text-white'}`}>{fmtXu(delta)}</span> : null}
        {children}
      </div>
      {active && turn && <TurnBar {...turn} />}
    </div>
  )
}

/** Một dãy lá bài, lá ngửa hoặc úp. */
export function CardRow({ cards, count = 0, size = 'clamp(40px, 10vw, 64px)', overlap = 0.4 }: { cards: number[] | null; count?: number; size?: string; overlap?: number }) {
  const list = cards ?? Array.from({ length: count }, () => undefined)
  return (
    <div className="flex justify-center" style={{ '--cw': size } as CSSProperties}>
      {list.map((c, k) => <PlayingCard key={k} c={c} back={c === undefined} style={{ marginLeft: k ? `calc(var(--cw) * -${overlap})` : 0 }} />)}
    </div>
  )
}

export const Pill = ({ children, tone = 'dark' }: { children: ReactNode; tone?: 'dark' | 'gold' | 'red' }) =>
  <span className={`rounded px-1.5 py-0.5 ${tone === 'gold' ? 'bg-gold text-plum' : tone === 'red' ? 'bg-fest text-white' : 'bg-black/40 text-paper'}`}>{children}</span>

/** Chơi chung một máy với trò đi cùng lúc: chọn đang thao tác cho ai. */
export function SeatSwitch({ humans, me, names, setMe, done }: { humans?: number[]; me: number; names: string[]; setMe?: (i: number) => void; done?: (i: number) => boolean }) {
  if (!humans || humans.length < 2 || !setMe) return null
  return (
    <div className="flex gap-1 overflow-x-auto text-sm" role="tablist" aria-label="Đang chơi cho">
      {humans.map((h) => <button key={h} role="tab" aria-selected={h === me} onClick={() => setMe(h)} className={`shrink-0 rounded-lg px-3 py-1.5 font-bold ${h === me ? 'bg-gold text-plum' : 'bg-black/30'}`}>{names[h]}{done?.(h) ? ' ✓' : ''}</button>)}
    </div>
  )
}
