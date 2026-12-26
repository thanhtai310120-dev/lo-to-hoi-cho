import { label, rank, red, SUITS, suit } from '../core/cards'
export function PlayingCard({ c, sel, onClick, back, className = '', style }: { c?: number; sel?: boolean; onClick?: () => void; back?: boolean; className?: string; style?: React.CSSProperties }) {
  if (back || c === undefined) return <span className={`pcard back ${className}`} style={style} aria-label="Lá bài úp" />
  const r = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'][rank(c)], face = rank(c) >= 8 && rank(c) <= 10, s = SUITS[suit(c)]
  const inner = <>
    <span className="r">{r}<i>{s}</i></span>
    <span className="big" aria-hidden>{face ? <span className="text-center">{r}<small>{s}</small></span> : s}</span>
    <span className="r2" aria-hidden>{r}<i>{s}</i></span>
  </>
  const cls = `pcard ${red(c) ? 'red' : ''} ${face ? 'face' : ''} ${sel ? 'sel' : ''} ${className}`
  return onClick ? <button type="button" className={cls} style={style} onClick={onClick} aria-pressed={sel} aria-label={`Lá ${label(c)}`}>{inner}</button>
    : <span className={cls} style={style} aria-label={`Lá ${label(c)}`}>{inner}</span>
}
