import type { Card, Grid } from './types'
import { cryptoRng, shuffle, uid, type Rng } from './rng'

/**
 * Vé in đủ 60 số theo kiểu vé lô tô giấy: 6 cột theo chục (1–9, 10–19, 20–29, 30–39, 40–49, 50–60), 12 hàng, mỗi hàng 5 số và 1 ô trống.
 * Cột 1–9 có 3 ô trống, cột 50–60 có 1 ô trống, các cột khác 2 ô trống; vị trí ô trống và thứ tự số trong cột xáo riêng cho từng vé.
 */
export const ROWS = 12
export const COLS = 6
export const PER_ROW = 5
export const MAX_NUMBER = 60
/** Tổng số vé tối đa trong một ván, tính cả vé của máy. */
export const MAX_CARDS = 50
export const MAX_CARDS_EACH = 10

export const columnOf = (n: number) => Math.min(COLS - 1, Math.floor(n / 10))
export const columnRange = (col: number): [number, number] => [col === 0 ? 1 : col * 10, col === COLS - 1 ? MAX_NUMBER : col * 10 + 9]
const span = (c: number) => { const [a, b] = columnRange(c); return Array.from({ length: b - a + 1 }, (_, i) => a + i) }
/** Số ô trống của từng cột: 12 hàng trừ số lượng số của cột (3, 2, 2, 2, 2, 1). */
export const BLANKS = Array.from({ length: COLS }, (_, c) => ROWS - span(c).length)

export function createGrid(rng: Rng = cryptoRng): Grid {
  const blank = shuffle(BLANKS.flatMap((k, c) => Array(k).fill(c) as number[]), rng) // cột trống của từng hàng
  const cols = Array.from({ length: COLS }, (_, c) => shuffle(span(c), rng))
  const at = Array(COLS).fill(0)
  return Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => (blank[r] === c ? null : cols[c][at[c]++])))
}

const rowKeys = (g: Grid) => g.map((r) => r.join())
/** Hai vé có hàng nào trùng hệt nhau không. Trùng hàng thì hai vé luôn cùng thắng, nên khi chia phải tránh. */
export const sharesRow = (a: Grid, b: Grid) => { const s = new Set(rowKeys(a)); return rowKeys(b).some((k) => s.has(k)) }

export function createCards(count: number, others: Grid[] = [], rng: Rng = cryptoRng): Card[] {
  const taken = [...others]
  return Array.from({ length: count }, (_, i) => {
    let grid: Grid
    do grid = createGrid(rng); while (taken.some((t) => sharesRow(t, grid)))
    taken.push(grid)
    return { id: uid(), no: i + 1, grid, marks: [] }
  })
}

export const numbersOf = (grid: Grid) => grid.flat().filter((n): n is number => n !== null)

export function isValidGrid(grid: Grid): boolean {
  return grid.length === ROWS && new Set(numbersOf(grid)).size === MAX_NUMBER
    && grid.every((r) => r.length === COLS && r.filter((n) => n !== null).length === PER_ROW)
    && Array.from({ length: COLS }, (_, c) => grid.filter((r) => r[c] === null).length).every((k, c) => k === BLANKS[c])
    && grid.every((r) => r.every((n, c) => n === null || (n >= columnRange(c)[0] && n <= columnRange(c)[1])))
}
