/**
 * Ô Ăn Quan, 2 người. Bàn 12 ô: ô 0 và ô 6 là hai ô quan (mỗi ô có 1 quan, quan tính 10 điểm),
 * ô 1 đến 5 là dân của người thứ nhất, ô 7 đến 11 là dân của người thứ hai, mỗi ô 5 sỏi.
 * Chiều +1 là ngược chiều kim đồng hồ khi nhìn từ phía người thứ nhất.
 */
import { BOT_MS, clampInt, finish, Illegal, say, type BaseState, type Engine, type Seat } from './core/types'

export interface OQLast { seat: number; from: number; dir: 1 | -1; path: number[]; took: number[] }
export interface OQState extends BaseState {
  game: 'oanquan'
  cells: number[]
  /** Quan còn nằm ở ô 0, ô 6 không. */
  quan: [boolean, boolean]
  points: number[]
  turn: number
  turnStart: number
  last: OQLast | null
}
export type OQMove = { cell: number; dir: 1 | -1 }

export const own = (seat: number) => (seat === 0 ? [1, 2, 3, 4, 5] : [7, 8, 9, 10, 11])
const isQuan = (i: number) => i === 0 || i === 6
const wrap = (i: number) => ((i % 12) + 12) % 12
type Board = { cells: number[]; quan: [boolean, boolean] }
const empty = (b: Board, i: number) => b.cells[i] === 0 && !(isQuan(i) && b.quan[i === 0 ? 0 : 1])

/** Rải sỏi từ một ô. Trả về bàn mới, điểm ăn được và đường đi (để vẽ lại). */
export function sow(b0: Board, cell: number, dir: 1 | -1) {
  const b: Board = { cells: [...b0.cells], quan: [...b0.quan] as [boolean, boolean] }
  let pos = cell, hand = b.cells[cell], gained = 0
  const path = [cell], took: number[] = []
  b.cells[cell] = 0
  for (let guard = 0; guard < 200; guard++) {
    while (hand > 0) { pos = wrap(pos + dir); b.cells[pos]++; hand--; path.push(pos) }
    const next = wrap(pos + dir)
    if (isQuan(next) && !empty(b, next)) break
    if (!empty(b, next)) { hand = b.cells[next]; b.cells[next] = 0; pos = next; path.push(next); continue }
    // Ô kế trống: ăn ô sau đó, rồi ăn tiếp nếu cứ cách một ô trống.
    let gap = next
    for (;;) {
      const t = wrap(gap + dir)
      if (empty(b, t)) break
      gained += b.cells[t]; b.cells[t] = 0
      if (isQuan(t)) { const q = t === 0 ? 0 : 1; if (b.quan[q]) { gained += 10; b.quan[q] = false } }
      took.push(t)
      const after = wrap(t + dir)
      if (!empty(b, after)) break
      gap = after
    }
    break
  }
  return { b, gained, path, took }
}

export const legal = (s: Pick<OQState, 'cells'>, seat: number) => own(seat).filter((i) => s.cells[i] > 0)
const ended = (s: OQState) => !s.quan[0] && !s.quan[1]

function close(s: OQState, now: number): OQState {
  const pts = [...s.points]
  for (const seat of [0, 1]) for (const i of own(seat)) pts[seat] += s.cells[i]
  const cells = s.cells.map((c, i) => (isQuan(i) ? c : 0)), bet = Number(s.settings.bet)
  const d = pts[0] === pts[1] ? [0, 0] : pts[0] > pts[1] ? [bet, -bet] : [-bet, bet]
  const line = pts[0] === pts[1] ? `Hòa ${pts[0]} đều.` : `${s.seats[pts[0] > pts[1] ? 0 : 1].name} thắng ${Math.max(...pts)} – ${Math.min(...pts)}.`
  return finish({ ...s, cells, points: pts }, d, now, `Hết quan, kéo quân về. ${line}`)
}
/** Đầu lượt: hết dân thì rải 5 sỏi từ điểm đã ăn, không đủ thì ván kết thúc. */
function begin(s: OQState, seat: number, now: number): OQState {
  if (ended(s)) return close(s, now)
  let x: OQState = { ...s, turn: seat, turnStart: now }
  if (!legal(x, seat).length) {
    if (x.points[seat] < 5) return close(say(x, `${s.seats[seat].name} hết quân, không đủ sỏi để rải.`), now)
    x = say({ ...x, points: x.points.map((p, i) => (i === seat ? p - 5 : p)), cells: x.cells.map((c, i) => (own(seat).includes(i) ? 1 : c)) }, `${s.seats[seat].name} hết dân, lấy 5 sỏi rải lại.`)
  }
  return { ...x, due: now + (s.seats[seat].bot ? BOT_MS() + 600 : Number(s.settings.turnSec) * 1000) }
}
function move(s: OQState, seat: number, m: OQMove, now: number): OQState {
  const r = sow(s, m.cell, m.dir)
  const x: OQState = { ...s, cells: r.b.cells, quan: r.b.quan, points: s.points.map((p, i) => (i === seat ? p + r.gained : p)), last: { seat, from: m.cell, dir: m.dir, path: r.path, took: r.took } }
  return begin(r.gained ? say(x, `${s.seats[seat].name} ăn ${r.gained} điểm.`) : x, 1 - seat, now)
}

/** Máy: thử mọi nước, trừ nước đáp trả tốt nhất của đối thủ. */
export function botMove(s: Pick<OQState, 'cells' | 'quan'>, seat: number): OQMove {
  let best: OQMove | null = null, bestV = -Infinity
  for (const cell of legal(s, seat)) for (const dir of [1, -1] as const) {
    const r = sow(s, cell, dir)
    let reply = 0
    for (const c2 of legal(r.b, 1 - seat)) for (const d2 of [1, -1] as const) reply = Math.max(reply, sow(r.b, c2, d2).gained)
    const v = r.gained - reply * 0.9 + Math.random() * 0.3
    if (v > bestV) { bestV = v; best = { cell, dir } }
  }
  return best ?? { cell: own(seat)[0], dir: 1 }
}

export const oanquan: Engine<OQState, OQMove> = {
  id: 'oanquan', name: 'Ô Ăn Quan', min: 2, max: 2, autoNext: false, hidden: false,
  defaults: { bet: 50, turnSec: 30 },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 50), turnSec: clampInt(r.turnSec, 10, 90, 30) }),
  start(seats: Seat[], settings, prev, now) {
    const first = prev ? (prev.delta[0] < 0 ? 0 : prev.delta[1] < 0 ? 1 : prev.hand % 2) : 0
    const s: OQState = {
      game: 'oanquan', hand: (prev?.hand ?? 0) + 1, seats: seats.slice(0, 2), chips: seats.slice(0, 2).map((x) => (x.chips <= 0 ? 1000 : x.chips)), due: null, over: false,
      delta: [0, 0], log: [`${seats[first].name} đi trước.`], settings, cells: [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], quan: [true, true], points: [0, 0], turn: first, turnStart: now, last: null,
    }
    return begin(s, first, now)
  },
  act(s, seat, m, now) {
    if (s.over) throw new Illegal('OVER')
    if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
    const cell = Math.trunc(Number(m.cell)), dir = m.dir === -1 ? -1 : 1
    if (!legal(s, seat).includes(cell)) throw new Illegal('BAD_ACTION')
    return move(s, seat, { cell, dir }, now)
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    return move(s, s.turn, botMove(s, s.turn), now)
  },
  actor: (s) => (s.over ? null : s.turn),
  view: (s) => s,
}
