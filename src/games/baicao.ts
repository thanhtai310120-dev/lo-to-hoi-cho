/**
 * Bài Cào (ba cây): nhà con tự chọn tiền cược, chia 3 lá, lật bài so nút với nhà cái. Ba tiên (3 lá J, Q, K) lớn nhất.
 * Nhà cái là máy hoặc một người trong bàn.
 */
import { isFace, pip, shuffled } from './core/cards'
import { botBet, CAI_MODES, clampBet, clampInt, finish, Illegal, oneOf, pickCai, say, type BaseState, type Engine, type Seat } from './core/types'

export interface BCState extends BaseState {
  game: 'baicao'
  phase: 'bet' | 'show'
  /** Tiền cược của từng ghế (nhà cái là 0). */
  bets: number[]
  ready: boolean[]
  hands: number[][]
  dealer: number[]
  /** Ghế làm cái, -1 là máy. */
  cai: number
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
const caiName = (s: BCState) => (s.cai < 0 ? 'Nhà cái' : `Nhà cái ${s.seats[s.cai].name}`)

const showPhase = (s: BCState, now: number): BCState =>
  say({ ...s, phase: 'show', phaseStart: now, due: now + Number(s.settings.flipSec) * 1000, flipped: s.seats.map((x) => x.bot) }, 'Chia bài xong, lật bài đi!')
function settle(s: BCState, now: number): BCState {
  const delta = s.hands.map((h, i) => (i === s.cai ? 0 : versus(h, s.dealer) * s.bets[i]))
  if (s.cai >= 0) delta[s.cai] = -delta.reduce((a, b) => a + b, 0)
  return { ...finish(s, delta, now, `${caiName(s)}: ${scoreName(s.dealer)}.`), flipped: s.seats.map(() => true) }
}

export const baicao: Engine<BCState, BCMove> = {
  id: 'baicao', name: 'Bài Cào', min: 1, max: 8, autoNext: true, hidden: true,
  defaults: { bet: 20, betSec: 12, flipSec: 10, cai: 'may' },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 20), betSec: clampInt(r.betSec, 5, 60, 12), flipSec: clampInt(r.flipSec, 5, 60, 10), cai: oneOf(r.cai, CAI_MODES, 'may') }),
  start(seats: Seat[], settings, prev, now, rng) {
    const deck = shuffled(rng), n = seats.length, cai = pickCai(settings, prev?.cai, n), chips = seats.map((x) => (x.chips <= 0 ? 1000 : x.chips)), base = Number(settings.bet)
    const hands = seats.map((_, i) => deck.slice(i * 3, i * 3 + 3)), extra = deck.slice(n * 3, n * 3 + 3)
    let s: BCState = {
      game: 'baicao', hand: (prev?.hand ?? 0) + 1, seats, chips, due: now + Number(settings.betSec) * 1000, over: false,
      delta: seats.map(() => 0), log: [cai < 0 ? 'Máy làm cái. Đặt cược đi nào!' : `${seats[cai].name} làm cái. Nhà con đặt cược đi!`], settings, phase: 'bet', cai,
      bets: seats.map((x, i) => (i === cai ? 0 : x.bot ? botBet(base, chips[i], rng) : clampBet(base, chips[i]))), ready: seats.map((x, i) => x.bot || i === cai),
      // Người làm cái cầm bộ bài của ghế mình.
      hands: cai >= 0 ? hands.map((h, i) => (i === cai ? [] : h)) : hands, dealer: cai >= 0 ? hands[cai] : extra, flipped: seats.map(() => false), phaseStart: now,
    }
    seats.forEach((x) => { if (x.chips <= 0) s = say(s, `${x.name} hết xu, được lì xì 1.000 xu.`) })
    return s.ready.every(Boolean) ? showPhase(s, now) : s
  },
  act(s, seat, move, now) {
    if (s.over) throw new Illegal('OVER')
    if ('bet' in move) {
      if (s.phase !== 'bet' || s.ready[seat] || seat === s.cai) throw new Illegal('BAD_STATUS')
      return { ...s, bets: s.bets.map((x, i) => (i === seat ? clampBet(move.bet, s.chips[seat]) : x)) }
    }
    if ('ready' in move) {
      if (s.phase !== 'bet' || seat === s.cai) throw new Illegal('BAD_STATUS')
      const x = say({ ...s, ready: s.ready.map((v, i) => v || i === seat) }, `${s.seats[seat].name} cược ${s.bets[seat].toLocaleString('vi-VN')} xu.`)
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
    const show = s.phase === 'show', iAmCai = seat !== null && seat === s.cai
    return {
      ...s, hands: undefined, dealer: s.over || (iAmCai && show && s.flipped[seat]) ? s.dealer : null,
      mine: seat === null || !show ? [] : iAmCai ? s.dealer : s.hands[seat] ?? [],
      open: s.hands.map((h, i) => (i !== s.cai && show && (s.over || s.flipped[i]) ? h : null)),
    }
  },
}
export type BCView = Omit<BCState, 'hands' | 'dealer'> & { mine: number[]; open: (number[] | null)[]; dealer: number[] | null }
