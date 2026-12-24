/** Bầu Cua Tôm Cá: đặt xu lên 6 linh vật, lắc 3 hột. Ra bao nhiêu mặt thì ăn bấy nhiêu lần tiền cược, không ra thì mất cược. */
import { clampInt, finish, Illegal, say, type BaseState, type Engine, type Seat } from './core/types'

export const SYMBOLS = ['Nai', 'Bầu', 'Gà', 'Cá', 'Cua', 'Tôm'] as const
export const CHIPS = [10, 20, 50, 100]
export interface BCuaState extends BaseState {
  game: 'baucua'
  phase: 'bet' | 'roll'
  /** Cược của từng ghế trên 6 ô. */
  bets: number[][]
  ready: boolean[]
  dice: number[]
  phaseStart: number
}
export type BCuaMove = { bet: number; amt: number } | { clear: true } | { ready: true }

export const staked = (b: number[]) => b.reduce((a, x) => a + x, 0)
export const payout = (b: number[], dice: number[]) => b.reduce((a, x, k) => { const n = dice.filter((d) => d === k).length; return a + (x ? (n ? x * n : -x) : 0) }, 0)

const roll = (s: BCuaState, now: number): BCuaState => say({ ...s, phase: 'roll', phaseStart: now, due: now + 2600, ready: s.ready.map(() => true) }, 'Lắc!')
function botBets(chips: number, rng: (n: number) => number): number[] {
  const b = [0, 0, 0, 0, 0, 0], picks = 1 + rng(3), budget = Math.max(0, Math.min(chips, 300))
  for (let i = 0; i < picks; i++) { const amt = CHIPS[rng(3)]; if (staked(b) + amt <= budget) b[rng(6)] += amt }
  return b
}

export const baucua: Engine<BCuaState, BCuaMove> = {
  id: 'baucua', name: 'Bầu Cua', min: 1, max: 10, autoNext: true, hidden: false,
  defaults: { betSec: 15 },
  clean: (r) => ({ betSec: clampInt(r.betSec, 5, 60, 15) }),
  start(seats: Seat[], settings, prev, now, rng) {
    const chips = seats.map((x) => (x.chips <= 0 ? 1000 : x.chips))
    let s: BCuaState = {
      game: 'baucua', hand: (prev?.hand ?? 0) + 1, seats, chips, due: now + Number(settings.betSec) * 1000, over: false, delta: seats.map(() => 0),
      log: ['Đặt cược đi bà con ơi!'], settings, phase: 'bet', bets: seats.map((x, i) => (x.bot ? botBets(chips[i], rng) : [0, 0, 0, 0, 0, 0])),
      ready: seats.map((x) => x.bot), dice: [rng(6), rng(6), rng(6)], phaseStart: now,
    }
    seats.forEach((x) => { if (x.chips <= 0) s = say(s, `${x.name} hết xu, được lì xì 1.000 xu.`) })
    return s.ready.every(Boolean) ? roll(s, now) : s
  },
  act(s, seat, move, now) {
    if (s.over) throw new Illegal('OVER')
    if (s.phase !== 'bet' || s.ready[seat]) throw new Illegal('BAD_STATUS')
    if ('clear' in move) return { ...s, bets: s.bets.map((b, i) => (i === seat ? [0, 0, 0, 0, 0, 0] : b)) }
    if ('ready' in move) {
      const x = { ...s, ready: s.ready.map((v, i) => v || i === seat) }
      return x.ready.every(Boolean) ? roll(x, now) : x
    }
    const k = Math.trunc(Number(move.bet)), amt = Number(move.amt)
    if (!(k >= 0 && k < 6) || !CHIPS.includes(amt)) throw new Illegal('BAD_ACTION')
    if (staked(s.bets[seat]) + amt > s.chips[seat]) throw new Illegal('NOT_ENOUGH_XU')
    return { ...s, bets: s.bets.map((b, i) => (i === seat ? b.map((x, j) => (j === k ? x + amt : x)) : b)) }
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    if (s.phase === 'bet') return roll(s, now)
    const names = s.dice.map((d) => SYMBOLS[d]).join(', ')
    return finish(s, s.bets.map((b) => payout(b, s.dice)), now, `Ra ${names}.`)
  },
  actor: () => null,
  view: (s) => ({ ...s, dice: s.over ? s.dice : null }),
}
export type BCuaView = Omit<BCuaState, 'dice'> & { dice: number[] | null }
