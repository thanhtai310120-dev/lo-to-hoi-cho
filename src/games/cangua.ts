/**
 * Cờ Cá Ngựa, 2 đến 4 người. Đường đua 56 ô (mỗi cạnh 14 ô), mỗi màu xuất phát ở ô 14 × màu + 8.
 * Vị trí ngựa: -1 trong chuồng chờ, 0 đến 55 là số bước đã đi trên đường đua, 56 đến 61 là bậc 1 đến 6 trong chuồng đích.
 */
import { BOT_MS, clampInt, finish, Illegal, say, type BaseState, type Engine, type Seat } from './core/types'

export const TRACK = 56
export const LAST = TRACK + 5
export const COLOR_NAMES = ['Đỏ', 'Xanh dương', 'Xanh lá', 'Vàng']
export interface CNState extends BaseState {
  game: 'cangua'
  colors: number[]
  horses: number[][]
  turn: number
  turnStart: number
  die: number | null
  /** Lần gieo gần nhất, để hiện trên mặt xúc xắc. */
  rolled: number | null
  last: { seat: number; horse: number; from: number; to: number; kicked: string | null } | null
}
export type CNMove = { roll: true } | { horse: number }

export const absOf = (color: number, rel: number) => (color * 14 + 8 + rel) % TRACK
const occupant = (s: Pick<CNState, 'colors' | 'horses'>, abs: number) => {
  for (let p = 0; p < s.horses.length; p++) for (let h = 0; h < s.horses[p].length; h++) { const r = s.horses[p][h]; if (r >= 0 && r < TRACK && absOf(s.colors[p], r) === abs) return { p, h } }
  return null
}
/** Ô đích của một nước đi, hoặc null nếu không đi được. Không được nhảy qua ngựa khác. */
export function target(s: Pick<CNState, 'colors' | 'horses'>, seat: number, horse: number, die: number): number | null {
  const from = s.horses[seat][horse], c = s.colors[seat]
  if (from < 0) {
    if (die !== 6 && die !== 1) return null
    const o = occupant(s, absOf(c, 0))
    return o && o.p === seat ? null : 0
  }
  const to = from + die
  if (to > LAST) return null
  for (let r = from + 1; r < to; r++) {
    if (r < TRACK ? occupant(s, absOf(c, r)) : s.horses[seat].includes(r)) return null
  }
  if (to < TRACK) { const o = occupant(s, absOf(c, to)); return o && o.p === seat ? null : to }
  return s.horses[seat].includes(to) ? null : to
}
export const legalHorses = (s: Pick<CNState, 'colors' | 'horses'>, seat: number, die: number) => s.horses[seat].map((_, h) => h).filter((h) => target(s, seat, h, die) !== null)
const won = (s: CNState, seat: number) => s.horses[seat].every((r) => r >= TRACK)

function due(s: CNState, seat: number, now: number, wait?: number) {
  return now + (wait ?? (s.seats[seat].bot ? BOT_MS() - 200 : Number(s.settings.turnSec) * 1000))
}
function nextTurn(s: CNState, now: number, again: boolean): CNState {
  const seat = again ? s.turn : (s.turn + 1) % s.seats.length
  return { ...s, turn: seat, die: null, turnStart: now, due: due(s, seat, now) }
}
function roll(s: CNState, now: number, rng: (n: number) => number): CNState {
  const die = 1 + rng(6), seat = s.turn
  const x = say({ ...s, die, rolled: die, turnStart: now }, `${s.seats[seat].name} gieo được ${die}.`)
  if (!legalHorses(x, seat, die).length) return { ...x, due: now + 1300 }
  return { ...x, due: due(x, seat, now) }
}
function move(s: CNState, horse: number, now: number): CNState {
  const seat = s.turn, die = s.die!, to = target(s, seat, horse, die)
  if (to === null) throw new Illegal('BAD_ACTION')
  const from = s.horses[seat][horse]
  let kicked: string | null = null
  const horses = s.horses.map((hs) => [...hs])
  if (to < TRACK) { const o = occupant(s, absOf(s.colors[seat], to)); if (o && o.p !== seat) { horses[o.p][o.h] = -1; kicked = s.seats[o.p].name } }
  horses[seat][horse] = to
  let x: CNState = { ...s, horses, last: { seat, horse, from, to, kicked } }
  if (kicked) x = say(x, `${s.seats[seat].name} đá ngựa của ${kicked} về chuồng!`)
  else if (from < 0) x = say(x, `${s.seats[seat].name} xuất ngựa.`)
  else if (to >= TRACK && from < TRACK) x = say(x, `${s.seats[seat].name} đưa ngựa lên chuồng.`)
  if (won(x, seat)) {
    const bet = Number(s.settings.bet), n = s.seats.length
    return { ...finish(x, s.seats.map((_, i) => (i === seat ? bet * (n - 1) : -bet)), now, `${s.seats[seat].name} về đích trước, thắng ván!`), die: null }
  }
  return nextTurn(x, now, die === 6)
}

/** Máy: đá ngựa > lên chuồng > xuất ngựa > đi ngựa xa nhất. */
export function botHorse(s: Pick<CNState, 'colors' | 'horses'>, seat: number, die: number): number {
  let best = -1, bestV = -Infinity
  for (const h of legalHorses(s, seat, die)) {
    const from = s.horses[seat][h], to = target(s, seat, h, die)!
    const o = to < TRACK ? occupant(s, absOf(s.colors[seat], to)) : null
    const v = (o && o.p !== seat ? 100 : 0) + (to >= TRACK ? 60 + to : 0) + (from < 0 ? 50 : 0) + from * 0.5 + Math.random()
    if (v > bestV) { bestV = v; best = h }
  }
  return best
}

export const cangua: Engine<CNState, CNMove> = {
  id: 'cangua', name: 'Cờ Cá Ngựa', min: 2, max: 4, autoNext: false, hidden: false,
  defaults: { bet: 50, horses: 2, turnSec: 20 },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 50), horses: clampInt(r.horses, 1, 4, 2), turnSec: clampInt(r.turnSec, 5, 60, 20) }),
  start(seats: Seat[], settings, prev, now) {
    const n = seats.length, colors = n === 2 ? [0, 2] : seats.map((_, i) => i)
    const first = prev ? (prev.delta.findIndex((d) => d > 0) + 1) % n : 0
    const s: CNState = {
      game: 'cangua', hand: (prev?.hand ?? 0) + 1, seats, chips: seats.map((x) => (x.chips <= 0 ? 1000 : x.chips)), due: null, over: false, delta: seats.map(() => 0),
      log: [`${seats[first].name} gieo trước. Ra 6 hoặc 1 mới được xuất ngựa.`], settings, colors, horses: seats.map(() => Array(Number(settings.horses)).fill(-1)),
      turn: first, turnStart: now, die: null, rolled: null, last: null,
    }
    return { ...s, due: due(s, first, now) }
  },
  act(s, seat, m, now, rng) {
    if (s.over) throw new Illegal('OVER')
    if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
    if ('roll' in m) { if (s.die !== null) throw new Illegal('BAD_STATUS'); return roll(s, now, rng) }
    if (s.die === null) throw new Illegal('ROLL_FIRST')
    return move(s, Math.trunc(Number(m.horse)), now)
  },
  tick(s, now, rng) {
    if (s.over || s.due === null || now < s.due) return s
    if (s.die === null) return roll(s, now, rng)
    const opts = legalHorses(s, s.turn, s.die)
    if (!opts.length) return nextTurn(say(s, `${s.seats[s.turn].name} không đi được.`), now, s.die === 6)
    return move(s, botHorse(s, s.turn, s.die), now)
  },
  actor: (s) => (s.over ? null : s.turn),
  view: (s) => s,
}
