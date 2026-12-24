/** Bộ bài 52 lá. Mã lá = hạng * 4 + chất. Hạng theo thứ tự Tiến Lên: 0 là 3, 11 là A, 12 là 2. Chất: 0 bích, 1 chuồn (tép), 2 rô, 3 cơ. */
import type { Rng } from './types'
export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2']
export const SUITS = ['♠', '♣', '♦', '♥']
export const rank = (c: number) => c >> 2
export const suit = (c: number) => c & 3
export const label = (c: number) => RANKS[rank(c)] + SUITS[suit(c)]
export const red = (c: number) => suit(c) >= 2
export function shuffled(rng: Rng): number[] {
  const a = Array.from({ length: 52 }, (_, i) => i)
  for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
/** Điểm theo kiểu bài cào, xì dách: A là 1, 2 đến 10 theo số, J Q K là 10. */
export const pip = (c: number) => { const r = rank(c); return r === 11 ? 1 : r === 12 ? 2 : r <= 7 ? r + 3 : 10 }
export const isFace = (c: number) => rank(c) >= 8 && rank(c) <= 10
export const isAce = (c: number) => rank(c) === 11
