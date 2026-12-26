/**
 * Xì Dzách: mỗi nhà con đấu riêng với nhà cái. Rút bài cho gần 21 nút, tối đa 5 lá.
 * Nhà cái có thể là máy (nhà cái riêng) hoặc một người ngồi trong bàn. Đầu ván mỗi nhà con tự chọn tiền cược.
 */
import { isAce, label, pip, shuffled } from './core/cards'
import { BOT_MS, botBet, CAI_MODES, clampBet, clampInt, finish, Illegal, oneOf, pickCai, say, type BaseState, type Engine, type Seat } from './core/types'

export type XDKind = 'xiban' | 'xidach' | 'ngulinh' | 'diem' | 'quac'
export interface XDState extends BaseState {
  game: 'xidach'
  phase: 'bet' | 'play'
  deck: number[]
  hands: number[][]
  dealer: number[]
  /** Ghế làm cái, -1 là máy. */
  cai: number
  bets: number[]
  ready: boolean[]
  /** Ghế đang rút, -1 là tới lượt nhà cái. */
  turn: number
  stood: boolean[]
  turnStart: number
  result: string[]
  /** Nhà cái đã xét bài nhà con nào: kết quả (số lần tiền cược, dương là nhà con thắng), chưa xét là null. */
  checked: (number | null)[]
}
export type XDMove = { hit: true } | { stand: true } | { bet: number } | { ready: true } | { check: number }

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
/** Nhà con phải đủ 16 nút mới được dằn, nhà cái đủ 15. */
export const STAND_MIN = { con: 16, cai: 15 }

/** Kết quả của nhà con so với nhà cái: số lần tiền cược thắng (dương) hoặc thua (âm). */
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
const caiName = (s: XDState) => (s.cai < 0 ? 'Nhà cái' : `Nhà cái ${s.seats[s.cai].name}`)
const turnMs = (s: XDState, seat: number) => (s.seats[seat]?.bot ? BOT_MS() : Number(s.settings.turnSec) * 1000)
const caiHuman = (s: XDState) => s.cai >= 0 && !s.seats[s.cai].bot

function deal(s: XDState, now: number): XDState {
  const deck = s.deck, n = s.seats.length
  const hands = s.seats.map((_, i) => (i === s.cai ? [] : [deck[i * 2], deck[i * 2 + 1]])), dealer = [deck[n * 2], deck[n * 2 + 1]]
  const x: XDState = say({ ...s, phase: 'play', deck: deck.slice(n * 2 + 2), hands, dealer, stood: hands.map((h, i) => i === s.cai || special(h)), checked: s.seats.map(() => null), turnStart: now }, 'Chia bài, mỗi người 2 lá.')
  if (special(dealer)) return settle(say(x, `${caiName(x)} có ${handName(dealer)}!`), now)
  return nextTurn(x, 0, now)
}
function nextTurn(s: XDState, from: number, now: number): XDState {
  for (let i = from; i < s.seats.length; i++) if (!s.stood[i]) return { ...s, turn: i, turnStart: now, due: now + turnMs(s, i) }
  return say({ ...s, turn: -1, turnStart: now, due: now + (caiHuman(s) ? Number(s.settings.turnSec) * 1000 : 900) }, `Tới lượt ${caiName(s).toLowerCase()}.`)
}
function settle(s: XDState, now: number): XDState {
  const r = s.hands.map((h, i) => (i === s.cai ? 0 : s.checked?.[i] ?? versus(h, s.dealer)))
  const delta = r.map((x, i) => x * s.bets[i])
  if (s.cai >= 0) delta[s.cai] = -delta.reduce((a, b) => a + b, 0)
  return {
    ...finish(s, delta, now, `${caiName(s)}: ${handName(s.dealer)}.`), turn: -1,
    result: s.hands.map((h, i) => (i === s.cai ? `Làm cái: ${handName(s.dealer)}` : `${handName(h)}: ${r[i] > 0 ? 'thắng' : r[i] < 0 ? 'thua' : 'hòa'}`)),
  }
}
function hit(s: XDState, seat: number, now: number): XDState {
  const card = s.deck[0], hands = s.hands.map((h, i) => (i === seat ? [...h, card] : h)), h = hands[seat]
  const x: XDState = { ...s, deck: s.deck.slice(1), hands }
  // Đủ 5 lá, đủ 21 hay quá 21 thì tự qua lượt, không rút tiếp và không phải chờ hết giờ. Người khác chỉ thấy là đã dằn.
  if (h.length >= 5 || total(h) >= 21) return stand(x, seat, now)
  return { ...x, turnStart: now, due: now + turnMs(s, seat) }
}
function stand(s: XDState, seat: number, now: number): XDState {
  return nextTurn(say({ ...s, stood: s.stood.map((v, i) => v || i === seat) }, `${s.seats[seat].name} dằn ${s.hands[seat].length} lá.`), seat + 1, now)
}
function caiHit(s: XDState, now: number): XDState {
  const x: XDState = { ...s, dealer: [...s.dealer, s.deck[0]], deck: s.deck.slice(1) }
  const line = s.cai < 0 ? `Nhà cái rút ${label(s.deck[0])}.` : `${caiName(s)} rút thêm.`
  return { ...say(x, line), turnStart: now, due: now + (caiHuman(s) ? Number(s.settings.turnSec) * 1000 : 900) }
}
export const botWantsHit = (h: number[], r = Math.random()) => total(h) < 16 || (total(h) === 16 && r < 0.5)
const caiWantsHit = (h: number[]) => h.length < 5 && total(h) < 17 && !(total(h) >= 16 && h.length >= 4)
const startPlay = (s: XDState, now: number): XDState => (s.ready.every(Boolean) ? deal(s, now) : s)

export const xidach: Engine<XDState, XDMove> = {
  id: 'xidach', name: 'Xì Dzách', min: 1, max: 7, autoNext: true, hidden: true,
  defaults: { bet: 20, turnSec: 25, betSec: 12, cai: 'may' },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 20), turnSec: clampInt(r.turnSec, 10, 90, 25), betSec: clampInt(r.betSec, 5, 60, 12), cai: oneOf(r.cai, CAI_MODES, 'may') }),
  start(seats: Seat[], settings, prev, now, rng) {
    const n = seats.length, cai = pickCai(settings, prev?.cai, n), chips = seats.map((x) => (x.chips <= 0 ? 1000 : x.chips)), base = Number(settings.bet)
    let s: XDState = {
      game: 'xidach', hand: (prev?.hand ?? 0) + 1, seats, chips, due: now + Number(settings.betSec) * 1000, over: false, delta: seats.map(() => 0),
      log: [cai < 0 ? 'Máy làm cái. Đặt cược đi nào!' : `${seats[cai].name} làm cái. Nhà con đặt cược đi!`], settings,
      phase: 'bet', deck: shuffled(rng), hands: seats.map(() => []), dealer: [], cai,
      bets: seats.map((x, i) => (i === cai ? 0 : x.bot ? botBet(base, chips[i], rng) : clampBet(base, chips[i]))),
      ready: seats.map((x, i) => i === cai || x.bot), turn: 0, stood: seats.map(() => false), turnStart: now, result: [], checked: seats.map(() => null),
    }
    seats.forEach((x) => { if (x.chips <= 0) s = say(s, `${x.name} hết xu, được lì xì 1.000 xu.`) })
    return startPlay(s, now)
  },
  act(s, seat, move, now) {
    if (s.over) throw new Illegal('OVER')
    if ('bet' in move || 'ready' in move) {
      if (s.phase !== 'bet' || s.ready[seat] || seat === s.cai) throw new Illegal('BAD_STATUS')
      if ('bet' in move) return { ...s, bets: s.bets.map((b, i) => (i === seat ? clampBet(move.bet, s.chips[seat]) : b)) }
      return startPlay(say({ ...s, ready: s.ready.map((v, i) => v || i === seat) }, `${s.seats[seat].name} cược ${s.bets[seat].toLocaleString('vi-VN')} xu.`), now)
    }
    if (s.phase !== 'play') throw new Illegal('BAD_STATUS')
    if (s.turn < 0) {
      if (seat !== s.cai) throw new Illegal('NOT_YOUR_TURN')
      if ('check' in move) {
        // Nhà cái xét bài từng nhà con: đủ 15 nút mới được xét, xét nhà nào thì lật và tính tiền nhà đó ngay.
        const i = Math.trunc(Number(move.check))
        if (i === s.cai || !(i >= 0 && i < s.seats.length) || s.checked[i] !== null) throw new Illegal('BAD_ACTION')
        if (total(s.dealer) < STAND_MIN.cai && kindOf(s.dealer) !== 'ngulinh') throw new Illegal('NEED_15')
        const r = versus(s.hands[i], s.dealer), checked = s.checked.map((v, k) => (k === i ? r : v))
        const x = say({ ...s, checked, turnStart: now, due: now + Number(s.settings.turnSec) * 1000 }, `${caiName(s)} xét bài ${s.seats[i].name}: ${handName(s.hands[i])}, ${r > 0 ? 'nhà con thắng' : r < 0 ? 'nhà cái ăn' : 'hòa'}.`)
        return checked.every((v, k) => k === s.cai || v !== null) ? settle(x, now) : x
      }
      if ('hit' in move) {
        if (s.dealer.length >= 5) throw new Illegal('MAX_5')
        if (total(s.dealer) >= 21) throw new Illegal('QUAC')
        return caiHit(s, now)
      }
      if (total(s.dealer) < STAND_MIN.cai && s.dealer.length < 5 && total(s.dealer) <= 21) throw new Illegal('NEED_15')
      return settle(s, now)
    }
    if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
    if ('hit' in move) {
      if (s.hands[seat].length >= 5) throw new Illegal('MAX_5')
      if (total(s.hands[seat]) > 21) throw new Illegal('QUAC')
      return hit(s, seat, now)
    }
    if (total(s.hands[seat]) < STAND_MIN.con) throw new Illegal('NEED_16')
    return stand(s, seat, now)
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    if (s.phase === 'bet') return deal({ ...s, ready: s.ready.map(() => true) }, now)
    if (s.turn < 0) return caiWantsHit(s.dealer) ? caiHit(s, now) : settle(s, now)
    const h = s.hands[s.turn]
    return h.length < 5 && botWantsHit(h) ? hit(s, s.turn, now) : stand(s, s.turn, now)
  },
  actor: (s) => (s.over || s.phase === 'bet' ? null : s.turn < 0 ? (caiHuman(s) ? s.cai : null) : s.turn),
  view(s, seat) {
    const iAmCai = seat !== null && seat === s.cai
    return {
      ...s, deck: undefined, hands: undefined,
      mine: seat === null ? [] : iAmCai ? s.dealer : s.hands[seat] ?? [], counts: s.hands.map((h) => h.length),
      reveal: s.over ? s.hands : null, shown: s.hands.map((h, i) => (s.over || s.checked?.[i] !== null && s.checked?.[i] !== undefined ? h : null)),
      dealer: s.over || iAmCai || (s.turn < 0 && s.cai < 0) ? s.dealer : null, dealerCount: s.dealer.length,
    }
  },
}
export type XDView = Omit<XDState, 'hands' | 'deck' | 'dealer'> & { mine: number[]; counts: number[]; reveal: number[][] | null; shown: (number[] | null)[]; dealer: number[] | null; dealerCount: number }
