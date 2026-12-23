import type { GameSettings, Grid } from './types'

type RuleConfig = Pick<GameSettings, 'winRule' | 'customRows'>

/** Phải đủ bao nhiêu hàng thì thắng. */
export const rowsNeeded = (cfg: RuleConfig) => ({ one_row: 1, two_rows: 2, three_rows: 3, custom: cfg.customRows })[cfg.winRule]

/** Những hàng đã đủ cả 5 số. */
export const completedRows = (grid: Grid, hits: Iterable<number>) => {
  const hit = new Set(hits)
  return grid.flatMap((row, i) => (row.every((n) => n === null || hit.has(n)) ? [i] : []))
}

export const isWin = (grid: Grid, hits: Iterable<number>, cfg: RuleConfig) => completedRows(grid, hits).length >= rowsNeeded(cfg)

/** Còn thiếu ít nhất mấy số, và nếu chỉ thiếu một thì đang chờ những số nào. */
export function progress(grid: Grid, hits: Iterable<number>, cfg: RuleConfig): { need: number; waiting: number[] } {
  const hit = new Set(hits), k = rowsNeeded(cfg)
  const missing = grid.map((r) => r.filter((n): n is number => n !== null && !hit.has(n)))
  const need = missing.map((m) => m.length).sort((a, b) => a - b).slice(0, k).reduce((a, b) => a + b, 0)
  return { need, waiting: need === 1 ? missing.filter((m) => m.length === 1).flat().sort((a, b) => a - b) : [] }
}

/** Lượt gọi (tính từ 1) mà vé đủ điều kiện thắng, hoặc null nếu chưa. */
export function winIndex(grid: Grid, called: number[], cfg: RuleConfig): number | null {
  for (let k = 1; k <= called.length; k++) if (isWin(grid, called.slice(0, k), cfg)) return k
  return null
}

/** Vì sao chưa kinh được, nói bằng số hàng cho dễ hiểu. Trả null nếu đã đủ hàng theo các số đã gọi. */
export function whyNot(grids: Grid[], called: number[], cfg: RuleConfig): string | null {
  const k = rowsNeeded(cfg), best = Math.max(0, ...grids.map((g) => completedRows(g, called).length))
  return best >= k ? null : `Ván này phải đủ ${k} hàng mới kinh được. Vé của bạn ${best ? `mới đủ ${best} hàng` : 'chưa đủ hàng nào'}.`
}

export const ruleLabel = (cfg: RuleConfig) => `Đủ ${['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mười một'][rowsNeeded(cfg)]} hàng`
