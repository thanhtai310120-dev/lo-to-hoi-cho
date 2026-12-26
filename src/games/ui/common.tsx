import { Stepper } from '../../components/ui'
import type { CSSProperties, ReactNode } from 'react'
import { Bot } from 'lucide-react'
import { PlayingCard } from './Card'
import { fmtXu } from './Shell'

const AVA = ['#b8322f', '#1f6f8b', '#2e7d4f', '#b0761c', '#7b3fa0', '#c2185b', '#00897b', '#6d4c41', '#455a64', '#e65100']
/** Màu ảnh đại diện theo tên, để mỗi người một màu cố định. */
export const avaColor = (name: string) => AVA[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVA.length]
export const initial = (name: string) => (name.replace(/^Máy\s+/, '').trim()[0] ?? '?').toUpperCase()

/** Ghế ngồi trên bàn: ảnh đại diện tròn (có vòng vàng đếm giờ khi tới lượt), tên, xu và các nhãn trạng thái. */
export function SeatTag({ name, bot, chips, active, me, delta, children, turn }: {
  name: string; bot: boolean; chips?: number; active?: boolean; me?: boolean; delta?: number | null; children?: ReactNode; turn?: { start: number; due: number | null; now: number }
}) {
  const p = active && turn?.due ? Math.max(0, Math.min(1, (turn.due - turn.now) / Math.max(1, turn.due - turn.start))) : 1
  return (
    <div className={`seat ${active ? 'active' : ''} ${me ? 'me' : ''}`}>
      <span className="ava" style={{ '--c': avaColor(name), '--p': p } as CSSProperties} aria-hidden>{initial(name)}{bot && <span className="badge"><Bot size={11} /></span>}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm leading-tight font-extrabold">{name}{me && ' (bạn)'}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs font-semibold">
          {chips !== undefined && <span className="flex items-center gap-1 tabular-nums text-muted"><i className="coin" />{chips.toLocaleString('vi-VN')}</span>}
          {delta ? <span className={`tet-chip ${delta > 0 ? 'gold' : 'red'} tabular-nums`}>{fmtXu(delta)}</span> : null}
          {children}
        </div>
      </div>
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
  <span className={`tet-chip ${tone === 'gold' ? 'gold' : tone === 'red' ? 'red' : ''}`}>{children}</span>

/** Chơi chung một máy với trò đi cùng lúc: chọn đang thao tác cho ai. */
export function SeatSwitch({ humans, me, names, setMe, done }: { humans?: number[]; me: number; names: string[]; setMe?: (i: number) => void; done?: (i: number) => boolean }) {
  if (!humans || humans.length < 2 || !setMe) return null
  return (
    <div className="flex gap-1 overflow-x-auto text-sm" role="tablist" aria-label="Đang chơi cho">
      {humans.map((h) => <button key={h} role="tab" aria-selected={h === me} onClick={() => setMe(h)} className={`shrink-0 rounded-lg px-3 py-1.5 font-bold ${h === me ? 'btn-gold text-[#5a0a12]' : 'bg-[#2a0308] text-[#fff2b8] shadow-[inset_0_0_0_1px_#b8862f,0_2px_6px_#7a3b1a1f]'}`}>{names[h]}{done?.(h) ? ' ✓' : ''}</button>)}
    </div>
  )
}

/** Chọn tiền cược ván này: gõ số tùy ý hoặc bấm nhanh. Không quá số xu đang có. */
export function BetPicker({ chips, value, base, onBet, onReady, ready, busy }: { chips: number; value: number; base: number; onBet: (n: number) => void; onReady: () => void; ready: boolean; busy?: boolean }) {
  const max = Math.max(1, chips), quick = [...new Set([base, base * 2, base * 5, base * 10].filter((x) => x <= max))].slice(0, 4)
  if (ready) return <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-sm font-semibold">Đã chốt cược {value.toLocaleString('vi-VN')} xu, chờ người khác</p>
  return (
    <div className="space-y-2 rounded-2xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">Cược ván này <span className="font-normal opacity-80">(có {chips.toLocaleString('vi-VN')} xu)</span></span>
        <Stepper label="Tiền cược ván này" value={Math.min(value, max)} min={1} max={max} step={Math.max(1, base)} unit="xu" onChange={onBet} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {quick.map((q) => <button key={q} onClick={() => onBet(q)} className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-extrabold ${value === q ? 'btn-gold text-[#5a0a12]' : 'bg-[#2a0308] text-[#fff2b8] shadow-[inset_0_0_0_1px_#b8862f,0_2px_6px_#7a3b1a1f]'}`}>{q.toLocaleString('vi-VN')}</button>)}
        <button onClick={() => onBet(max)} className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-extrabold ${value === max ? 'bg-fest text-white' : 'bg-[#2a0308] text-[#fff2b8] shadow-[inset_0_0_0_1px_#b8862f,0_2px_6px_#7a3b1a1f]'}`}>Tất tay</button>
      </div>
      <button className="btn btn-gold w-full" disabled={busy} onClick={onReady}>Chốt cược {Math.min(value, max).toLocaleString('vi-VN')} xu</button>
    </div>
  )
}
