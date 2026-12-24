import type { GameId } from '../core/types'
/** Biểu tượng tự vẽ cho từng trò. */
export function GameIcon({ id, className = '' }: { id: GameId; className?: string }) {
  const card = (x: number, r: number, t: string, red = false) => <g transform={`rotate(${r} 32 56) translate(${x} 0)`}><rect x="18" y="12" width="26" height="36" rx="4" fill="#fffdf6" stroke="#0003" /><text x="22" y="26" fontSize="11" fontWeight="800" fill={red ? '#c8102e' : '#1d1330'}>{t}</text></g>
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {id === 'tienlen' && <>{card(-8, -16, '3♠')}{card(0, 0, '2♥', true)}{card(8, 16, 'A♦', true)}</>}
      {id === 'xidach' && <>{card(-5, -10, 'A♠')}{card(6, 10, 'K♥', true)}<circle cx="48" cy="48" r="10" fill="#ffc629" /><text x="48" y="52" fontSize="11" fontWeight="800" textAnchor="middle" fill="#35104a">21</text></>}
      {id === 'baicao' && <>{card(-9, -14, 'J♣')}{card(0, 0, 'Q♦', true)}{card(9, 14, 'K♠')}</>}
      {id === 'baucua' && <><rect x="6" y="20" width="24" height="24" rx="5" fill="#fffdf6" /><circle cx="18" cy="32" r="7" fill="#c8102e" /><rect x="32" y="12" width="24" height="24" rx="5" fill="#fffdf6" /><path d="M38 28q6-12 12 0z" fill="#1b8a5a" /><rect x="30" y="36" width="24" height="24" rx="5" fill="#fffdf6" /><path d="M36 50q6-8 12 0q-6 6-12 0z" fill="#2160c4" /></>}
      {id === 'oanquan' && <><rect x="4" y="20" width="56" height="26" rx="13" fill="#b57a45" />{[0, 1, 2].map((i) => <circle key={i} cx={22 + i * 10} cy="27" r="3.5" fill="#fffdf6" />)}{[0, 1, 2].map((i) => <circle key={i} cx={22 + i * 10} cy="39" r="3.5" fill="#fffdf6" />)}<circle cx="11" cy="33" r="5" fill="#ffc629" /><circle cx="53" cy="33" r="5" fill="#ffc629" /></>}
      {id === 'cangua' && <><rect x="6" y="6" width="52" height="52" rx="8" fill="#fffdf6" /><rect x="6" y="6" width="22" height="22" rx="6" fill="#c8102e" /><rect x="36" y="6" width="22" height="22" rx="6" fill="#2160c4" /><rect x="6" y="36" width="22" height="22" rx="6" fill="#1b8a5a" /><rect x="36" y="36" width="22" height="22" rx="6" fill="#ffc629" /><circle cx="32" cy="32" r="6" fill="#35104a" /></>}
    </svg>
  )
}
