/** Bài Cào (ba cây): đặt cược, chia 3 lá, lật bài so nút với nhà cái. Ba tiên (3 lá J, Q, K) lớn nhất. */
import { isFace, pip, shuffled } from './core/cards'
import { clampInt, finish, Illegal, say, type BaseState, type Engine, type Seat } from './core/types'

export const BET_STEPS = [1, 2, 3, 5]
export interface BCState extends BaseState {
  game: 'baicao'
  phase: 'bet' | 'show'
  /** Số bậc cược của từng ghế (nhân với mức cược của bàn). */
  bets: number[]
  ready: boolean[]
  hands: number[][]
  dealer: number[]
  flipped: boolean[]
  phaseStart: number
}
export type BCMove = { bet: number } | { ready: true } | { flip: true }

export const baTien = (h: number[]) => h.length === 3 && h.every(isFace)
export const points = (h: number[]) => h.reduce((a, c) => a + pip(c), 0) % 10
/** 10 là ba tiên, còn lại 0 đến 9 nút. */
export const score = (h: number[]) => (baTien(h) ? 10 : points(h))
export const scoreName = (h: number[]) => (baTien(h) ? 'Ba tiên' : `${points(h)} nút`)
export function versus(p: number[], d: number[]): number {
  const a = score(p), b = score(d)
  return a === b ? 0 : a > b ? (a === 10 ? 3 : 1) : b === 10 ? -3 : -1
}

const showPhase = (s: BCState, now: number): BCState => {
  return say({ ...s, phase: 'show', phaseStart: now, due: now + Number(s.settings.flipSec) * 1000, flipped: s.seats.map((x) => x.bot) }, 'Chia bài xong, lật bài đi!')
}
function settle(s: BCState, now: number): BCState {
  const bet = Number(s.settings.bet), r = s.hands.map((h) => versus(h, s.dealer))
  return { ...finish(s, r.map((x, i) => x * bet * s.bets[i]), now, `Nhà cái: ${scoreName(s.dealer)}.`), flipped: s.seats.map(() => true) }
}

export const baicao: Engine<BCState, BCMove> = {
  id: 'baicao', name: 'Bài Cào', min: 1, max: 8, autoNext: true, hidden: true,
  defaults: { bet: 20, betSec: 12, flipSec: 10 },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 20), betSec: clampInt(r.betSec, 5, 60, 12), flipSec: clampInt(r.flipSec, 5, 60, 10) }),
  start(seats: Seat[], settings, prev, now, rng) {
    const deck = shuffled(rng), n = seats.length
    let s: BCState = {
      game: 'baicao', hand: (prev?.hand ?? 0) + 1, seats, chips: seats.map((x) => (x.chips <= 0 ? 1000 : x.chips)), due: now + Number(settings.betSec) * 1000, over: false,
      delta: seats.map(() => 0), log: ['Đặt cược đi nào!'], settings, phase: 'bet',
      bets: seats.map((x) => (x.bot ? BET_STEPS[rng(3)] : 1)), ready: seats.map((x) => x.bot),
      hands: seats.map((_, i) => deck.slice(i * 3, i * 3 + 3)), dealer: deck.slice(n * 3, n * 3 + 3), flipped: seats.map(() => false), phaseStart: now,
    }
    seats.forEach((x) => { if (x.chips <= 0) s = say(s, `${x.name} hết xu, được lì xì 1.000 xu.`) })
    return s.ready.every(Boolean) ? showPhase(s, now) : s
  },
  act(s, seat, move, now) {
    if (s.over) throw new Illegal('OVER')
    if ('bet' in move) {
      if (s.phase !== 'bet' || s.ready[seat]) throw new Illegal('BAD_STATUS')
      const b = Number(move.bet)
      if (!BET_STEPS.includes(b)) throw new Illegal('BAD_ACTION')
      if (b * Number(s.settings.bet) * 3 > Math.max(s.chips[seat], 0) && b > 1) throw new Illegal('NOT_ENOUGH_XU')
      return { ...s, bets: s.bets.map((x, i) => (i === seat ? b : x)) }
    }
    if ('ready' in move) {
      if (s.phase !== 'bet') throw new Illegal('BAD_STATUS')
      const x = say({ ...s, ready: s.ready.map((v, i) => v || i === seat) }, `${s.seats[seat].name} cược ${s.bets[seat] * Number(s.settings.bet)} xu.`)
      return x.ready.every(Boolean) ? showPhase(x, now) : x
    }
    if (s.phase !== 'show') throw new Illegal('BAD_STATUS')
    const x = { ...s, flipped: s.flipped.map((v, i) => v || i === seat) }
    return x.flipped.every(Boolean) ? settle(x, now) : x
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    return s.phase === 'bet' ? showPhase({ ...s, ready: s.ready.map(() => true) }, now) : settle(s, now)
  },
  actor: () => null,
  view(s, seat) {
    const show = s.phase === 'show'
    return {
      ...s, hands: undefined, dealer: s.over ? s.dealer : null,
      mine: seat === null || !show ? [] : s.hands[seat] ?? [],
      open: s.hands.map((h, i) => (show && (s.over || s.flipped[i]) ? h : null)),
    }
  },
}
export type BCView = Omit<BCState, 'hands' | 'dealer'> & { mine: number[]; open: (number[] | null)[]; dealer: number[] | null }
