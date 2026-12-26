import { memo } from 'react'
import { Maximize2 } from 'lucide-react'
import { COLS, columnOf, columnRange } from '../engine/cards'
import { completedRows, progress, rowsNeeded } from '../engine/rules'
import type { Card, GameSettings } from '../engine/types'
import { BALL_COLORS } from './art'

export const TICKET_HUES = ['#C8102E', '#0F7A5A', '#6B2FA0', '#B9500A', '#1D4E9E', '#A3195B']

interface Props {
  card: Card; index: number; settings: GameSettings; called: number[]
  onMark?: (c: Card, n: number) => void; onZoom?: () => void; won?: boolean; label?: string; showStatus?: boolean
}
/** Vé đủ 60 số: cột theo chục, nên nghe số là biết dò cột nào; cột của số vừa gọi sáng lên. */
export const Ticket = memo(({ card, index, settings, called, onMark, onZoom, won, label, showStatus = true }: Props) => {
  // Chỉ tính những số đã lật trên sân khấu, để vé không "biết trước" khi lồng còn đang quay.
  const hit = new Set(card.marks.filter((n) => called.includes(n))), last = called.at(-1)
  const { need, waiting } = progress(card.grid, hit, settings), rows = completedRows(card.grid, hit), missed = onMark ? called.length - hit.size : 0
  const status = won ? 'Vé thắng' : need === 0 ? 'Đủ rồi, kinh đi!' : need === 1 ? (waiting.length > 3 ? 'Chờ 1 số nữa' : `Chờ số ${waiting.join(', ')}`) : rowsNeeded(settings) > 1 ? `Được ${rows.length}/${rowsNeeded(settings)} hàng, thiếu ${need} số` : `Còn thiếu ${need} số`
  return (
    <section className="ticket" style={{ '--h': TICKET_HUES[index % TICKET_HUES.length] } as React.CSSProperties} aria-label={label ?? `Vé ${card.no}`}>
      <header className="flex min-h-9 items-center justify-between gap-2 pl-2 text-[#3a0610]">
        <span className="truncate font-slab text-base font-black text-[#a00d24]">{label ?? `Vé ${card.no}`}{showStatus && missed > 0 && !won && <span className="font-semibold"> (sót {missed} số)</span>}</span>
        <span className="flex shrink-0 items-center gap-1">
          {showStatus && <span className={`text-sm font-semibold ${need <= 1 ? 'rounded-md bg-[#c8102e] px-2 py-0.5 text-white' : 'pr-1 text-[#7a4a2a]'}`}>{status}</span>}
          {onZoom && <button className="grid size-9 place-items-center" onClick={onZoom} aria-label={`Phóng to vé ${card.no}`}><Maximize2 size={17} /></button>}
        </span>
      </header>
      <div className="cells">
        {Array.from({ length: COLS }, (_, c) => <span key={`h${c}`} className={`col-head ${last && columnOf(last) === c ? 'hot' : ''}`} style={{ '--c': BALL_COLORS[c] } as React.CSSProperties}>{columnRange(c).join('–')}</span>)}
        {card.grid.map((row, r) => row.map((n, c) => {
          if (n === null) return <span key={`${r}-${c}`} className={`cell gap ${r > 0 && r % 3 === 0 ? 'split' : ''}`} />
          const m = hit.has(n), cls = `cell ${r > 0 && r % 3 === 0 ? 'split' : ''} ${rows.includes(r) ? 'row-done' : ''} ${!m && need === 1 && waiting.includes(n) ? 'wait' : ''}`, style = { '--c': BALL_COLORS[c] } as React.CSSProperties
          const inner = <>{m && <span className={`chip ${n === last ? 'fresh' : ''}`} />}<span className="n">{n}</span></>
          return onMark ? <button key={n} className={cls} style={style} aria-pressed={m} aria-label={`Số ${n}${m ? ', đã đánh dấu' : ''}`} onClick={() => onMark(card, n)}>{inner}</button>
            : <span key={n} className={cls} style={style}>{inner}</span>
        }))}
      </div>
    </section>
  )
})
