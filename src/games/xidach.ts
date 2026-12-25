/** Xì Dzách: mỗi người đấu riêng với nhà cái (máy giữ cái). Rút bài cho gần 21 nút, tối đa 5 lá. */
import { isAce, label, pip, shuffled } from './core/cards'
import { BOT_MS, clampInt, finish, Illegal, say, type BaseState, type Engine, type Seat } from './core/types'

export type XDKind = 'xiban' | 'xidach' | 'ngulinh' | 'diem' | 'quac'
export interface XDState extends BaseState {
  game: 'xidach'
  deck: number[]
  hands: number[][]
  dealer: number[]
  /** Ghế đang rút, -1 là tới lượt nhà cái. */
  turn: number
  stood: boolean[]
  turnStart: number
  result: string[]
}
export type XDMove = { hit: true } | { stand: true }

/** Tổng nút đẹp nhất: 2 lá thì A là 10 hoặc 11, từ 3 lá thì A là 1 hoặc 10. */
export function total(h: number[]): number {
  const base = h.filter((c) => !isAce(c)).reduce((a, c) => a + pip(c), 0), aces = h.filter(isAce).length
  const opts = h.length <= 2 ? [10, 11] : [1, 10]
  let best = -1, min = Infinity
  const rec = (i: number, sum: number) => { if (i === aces) { if (sum <= 21) best = Math.max(best, sum); min = Math.min(min, sum); return } for (const v of opts) rec(i + 1, sum + v) }
  rec(0, base)
  return best >= 0 ? best : min
}
export function kindOf(h: number[]): XDKind {
  if (h.length === 2 && h.every(isAce)) return 'xiban'
  if (h.length === 2 && h.some(isAce) && h.some((c) => !isAce(c) && pip(c) === 10)) return 'xidach'
  const t = total(h)
  if (t > 21) return 'quac'
  return h.length === 5 ? 'ngulinh' : 'diem'
}
const STRENGTH: Record<XDKind, number> = { xiban: 4, xidach: 3, ngulinh: 2, diem: 1, quac: 0 }
const MULT: Record<XDKind, number> = { xiban: 3, xidach: 2, ngulinh: 2, diem: 1, quac: 1 }
export const KIND_NAME: Record<XDKind, string> = { xiban: 'Xì bàn', xidach: 'Xì dách', ngulinh: 'Ngũ linh', diem: 'nút', quac: 'Quắc' }
export const handName = (h: number[]) => { const k = kindOf(h); return k === 'diem' ? `${total(h)} nút` : k === 'quac' ? `Quắc (${total(h)})` : KIND_NAME[k] }

/** Kết quả của người chơi so với nhà cái: số bậc thắng (dương) hoặc thua (âm). */
export function versus(p: number[], d: number[]): number {
  const a = kindOf(p), b = kindOf(d), sa = STRENGTH[a], sb = STRENGTH[b]
  if (a === 'quac' && b === 'quac') return 0
  if (a === 'quac') return -MULT[b]
  if (b === 'quac') return MULT[a]
  if (sa >= 2 || sb >= 2) return sa === sb ? 0 : sa > sb ? MULT[a] : -MULT[b]
  const ta = total(p), tb = total(d)
  return ta === tb ? 0 : ta > tb ? 1 : -1
}
const special = (h: number[]) => STRENGTH[kindOf(h)] >= 3

function nextTurn(s: XDState, from: number, now: number): XDState {
  for (let i = from; i < s.seats.length; i++) if (!s.stood[i]) return { ...s, turn: i, turnStart: now, due: now + (s.seats[i].bot ? BOT_MS() : Number(s.settings.turnSec) * 1000) }
  return say({ ...s, turn: -1, turnStart: now, due: now + 900 }, 'Tới lượt nhà cái.')
}
function settle(s: XDState, now: number): XDState {
  const bet = Number(s.settings.bet), result = s.hands.map((h) => versus(h, s.dealer))
  return { ...finish(s, result.map((r) => r * bet), now, `Nhà cái: ${handName(s.dealer)}.`), turn: -1, result: s.hands.map((h, i) => `${handName(h)}: ${result[i] > 0 ? 'thắng' : result[i] < 0 ? 'thua' : 'hòa'}`) }
}
function hit(s: XDState, seat: number, now: number): XDState {
  const card = s.deck[0], hands = s.hands.map((h, i) => (i === seat ? [...h, card] : h)), h = hands[seat]
  const x: XDState = { ...s, deck: s.deck.slice(1), hands }
  // Máy rút đủ 5 lá thì tự dằn. Người thật luôn tự bấm Dằn, kể cả khi đã quắc (không ai dằn hộ, người khác cũng không biết).
  if (s.seats[seat].bot && (h.length >= 5 || total(h) >= 21)) return stand(x, seat, now)
  return { ...x, turnStart: now, due: now + (s.seats[seat].bot ? BOT_MS() : Number(s.settings.turnSec) * 1000) }
}
function stand(s: XDState, seat: number, now: number): XDState {
  return nextTurn(say({ ...s, stood: s.stood.map((v, i) => v || i === seat) }, `${s.seats[seat].name} dằn ${s.hands[seat].length} lá.`), seat + 1, now)
}
export const botWantsHit = (h: number[], r = Math.random()) => total(h) < 16 || (total(h) === 16 && r < 0.5)

export const xidach: Engine<XDState, XDMove> = {
  id: 'xidach', name: 'Xì Dzách', min: 1, max: 7, autoNext: true, hidden: true,
  defaults: { bet: 20, turnSec: 25 },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 20), turnSec: clampInt(r.turnSec, 10, 90, 25) }),
  start(seats: Seat[], settings, prev, now, rng) {
    const deck = shuffled(rng), n = seats.length
    const hands = seats.map((_, i) => [deck[i * 2], deck[i * 2 + 1]]), dealer = [deck[n * 2], deck[n * 2 + 1]]
    const chips = seats.map((x) => (x.chips <= 0 ? 1000 : x.chips))
    let s: XDState = {
      game: 'xidach', hand: (prev?.hand ?? 0) + 1, seats, chips, due: null, over: false, delta: seats.map(() => 0), log: ['Chia bài, mỗi người 2 lá.'], settings,
      deck: deck.slice(n * 2 + 2), hands, dealer, turn: 0, stood: hands.map(special), turnStart: now, result: [],
    }
    seats.forEach((x) => { if (x.chips <= 0) s = say(s, `${x.name} hết xu, được lì xì 1.000 xu.`) })
    if (special(dealer)) return settle(say(s, `Nhà cái có ${handName(dealer)}!`), now)
    return nextTurn(s, 0, now)
  },
  act(s, seat, move, now) {
    if (s.over) throw new Illegal('OVER')
    if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
    if ('hit' in move) {
      if (s.hands[seat].length >= 5) throw new Illegal('MAX_5')
      if (total(s.hands[seat]) > 21) throw new Illegal('QUAC')
      return hit(s, seat, now)
    }
    if (total(s.hands[seat]) < 16) throw new Illegal('NEED_16')
    return stand(s, seat, now)
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    if (s.turn < 0) {
      const t = total(s.dealer)
      if (t < 17 && s.dealer.length < 5 && !(t >= 16 && s.dealer.length >= 4)) return { ...s, dealer: [...s.dealer, s.deck[0]], deck: s.deck.slice(1), due: now + 900, log: [...s.log, `Nhà cái rút ${label(s.deck[0])}.`].slice(-12) }
      return settle(s, now)
    }
    const h = s.hands[s.turn]
    return h.length < 5 && botWantsHit(h) ? hit(s, s.turn, now) : stand(s, s.turn, now)
  },
  actor: (s) => (s.over || s.turn < 0 ? null : s.turn),
  view(s, seat) {
    return {
      ...s, deck: undefined, hands: undefined, mine: seat === null ? [] : s.hands[seat] ?? [], counts: s.hands.map((h) => h.length),
      reveal: s.over ? s.hands : null, dealer: s.over || s.turn < 0 ? s.dealer : null, dealerCount: s.dealer.length,
    }
  },
}
export type XDView = Omit<XDState, 'hands' | 'deck' | 'dealer'> & { mine: number[]; counts: number[]; reveal: number[][] | null; dealer: number[] | null; dealerCount: number }
