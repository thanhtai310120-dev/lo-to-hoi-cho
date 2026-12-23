import type { Card, Grid } from './types'
import { cryptoRng, shuffle, uid, type Rng } from './rng'

/**
 * Vé in đủ 60 số theo kiểu vé lô tô giấy: 6 cột theo chục, 12 hàng, mỗi hàng 5 số và 1 ô trống, 3 hàng một khối.
 * Mỗi cột có 10 số và 2 ô trống; vị trí ô trống và thứ tự số trong cột xáo riêng cho từng vé.
 */
export const ROWS = 12
export const COLS = 6
export const PER_ROW = 5
export const MAX_NUMBER = 60
/** Tổng số vé tối đa trong một ván, tính cả vé của máy. */
export const MAX_CARDS = 50
export const MAX_CARDS_EACH = 10

export const columnOf = (n: number) => Math.floor((n - 1) / 10)
export const columnRange = (col: number): [number, number] => [col * 10 + 1, col * 10 + 10]

export function createGrid(rng: Rng = cryptoRng): Grid {
  const blank = shuffle(Array.from({ length: ROWS }, (_, i) => Math.floor(i / 2)), rng) // cột trống của từng hàng
  const cols = Array.from({ length: COLS }, (_, c) => shuffle(Array.from({ length: 10 }, (_, i) => c * 10 + i + 1), rng))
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
    && Array.from({ length: COLS }, (_, c) => grid.filter((r) => r[c] === null).length).every((k) => k === 2)
    && grid.every((r) => r.every((n, c) => n === null || (n >= columnRange(c)[0] && n <= columnRange(c)[1])))
}
