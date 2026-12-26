/** Tiến Lên miền Nam, 2 đến 4 người, mỗi người 13 lá. */
import { label, rank, shuffled } from './core/cards'
import { BOT_MS, clampInt, finish, Illegal, say, type BaseState, type Engine, type Rng, type Seat, type Settings } from './core/types'

export type Kind = 'single' | 'pair' | 'triple' | 'quad' | 'straight' | 'pairs'
export interface Combo { kind: Kind; len: number; top: number }
export interface Trick { cards: number[]; combo: Combo; by: number }
export interface TLState extends BaseState {
  game: 'tienlen'
  hands: number[][]
  turn: number
  trick: Trick | null
  passed: boolean[]
  done: number[]
  /** Người bị cóng (úng bài): còn nguyên 13 lá khi đã có người về nhất. Không đánh tiếp, bị phạt gấp đôi. */
  cong: number[]
  /** Ván đầu: phải đánh lá nhỏ nhất (thường là 3 bích). */
  mustHave: number | null
  turnStart: number
  last: { seat: number; cards: number[] | null } | null
}
export type TLMove = { play: number[] } | { pass: true }

export function comboOf(cards: number[]): Combo | null {
  const c = [...cards].sort((a, b) => a - b), n = c.length, r = c.map(rank), top = c[n - 1]
  if (!n || new Set(c).size !== n) return null
  if (r.every((x) => x === r[0])) return n <= 4 ? { kind: (['single', 'pair', 'triple', 'quad'] as const)[n - 1], len: 1, top } : null
  if (n >= 3 && r[n - 1] < 12 && r.every((x, i) => i === 0 || x === r[i - 1] + 1)) return { kind: 'straight', len: n, top }
  if (n >= 6 && n % 2 === 0 && r[n - 1] < 12) {
    for (let i = 0; i < n; i += 2) if (r[i] !== r[i + 1] || (i && r[i] !== r[i - 2] + 1)) return null
    return { kind: 'pairs', len: n / 2, top }
  }
  return null
}

/** a có chặt được b không. */
export function beats(a: Combo, b: Combo): boolean {
  if (a.kind === b.kind && a.len === b.len) return a.top > b.top
  const heo = rank(b.top) === 12
  if (b.kind === 'single' && heo) return a.kind === 'quad' || (a.kind === 'pairs' && a.len >= 3)
  if (b.kind === 'pair' && heo) return a.kind === 'quad' || (a.kind === 'pairs' && a.len >= 4)
  if (b.kind === 'pairs' && b.len === 3) return a.kind === 'quad' || (a.kind === 'pairs' && a.len >= 4)
  if (b.kind === 'quad') return a.kind === 'pairs' && a.len >= 4
  return false
}

const KIND_NAME: Record<Kind, string> = { single: 'lá', pair: 'đôi', triple: 'sám', quad: 'tứ quý', straight: 'sảnh', pairs: 'đôi thông' }
export const describe = (cards: number[]) => { const k = comboOf(cards); return k ? `${KIND_NAME[k.kind]} ${[...cards].sort((a, b) => a - b).map(label).join(' ')}` : '' }

/** Mọi bộ đánh được từ một tay bài (đủ để máy chọn và để kiểm thử). */
export function allCombos(hand: number[]): number[][] {
  const h = [...hand].sort((a, b) => a - b), by: number[][] = Array.from({ length: 13 }, () => [])
  for (const c of h) by[rank(c)].push(c)
  const out: number[][] = h.map((c) => [c])
  for (const g of by) {
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      out.push([g[i], g[j]])
      for (let k = j + 1; k < g.length; k++) out.push([g[i], g[j], g[k]])
    }
    if (g.length === 4) out.push([...g])
  }
  // Sảnh: lá đầu và giữa lấy lá nhỏ nhất, lá cuối thử mọi chất.
  for (let s = 0; s < 12; s++) for (let e = s + 2; e < 12; e++) {
    if (!by.slice(s, e + 1).every((g) => g.length)) break
    const mid = by.slice(s, e).map((g) => g[0]); for (const t of by[e]) out.push([...mid, t])
  }
  // Đôi thông: các đôi đầu lấy hai lá nhỏ nhất, đôi cuối thử mọi cặp.
  for (let s = 0; s < 12; s++) for (let e = s + 2; e < 12; e++) {
    if (!by.slice(s, e + 1).every((g) => g.length >= 2)) break
    const base = by.slice(s, e).flatMap((g) => g.slice(0, 2)), g = by[e]
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) out.push([...base, g[i], g[j]])
  }
  return out
}

const nextFrom = (s: TLState, from: number, ok: (i: number) => boolean) => {
  const n = s.seats.length
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (ok(i)) return i }
  return null
}
const alive = (s: TLState, i: number) => !s.done.includes(i) && !(s.cong ?? []).includes(i)

function newTrick(s: TLState, leader: number, now: number): TLState {
  return { ...s, trick: null, passed: s.seats.map(() => false), turn: leader, turnStart: now, due: dueFor(s, leader, now) }
}
const dueFor = (s: TLState, seat: number, now: number) => now + (s.seats[seat].bot ? BOT_MS() : (s.settings.turnSec as number) * 1000)

const LADDER: Record<number, number[]> = { 4: [3, 1, -1, -3], 3: [2, 0, -2], 2: [2, -2], 1: [0] }
/** Tính xu cuối ván. Người bị cóng đền người về nhất gấp đôi mức bét; những người còn lại tính theo thứ hạng của họ. */
export function payout(n: number, done: number[], cong: number[], u: number): { order: number[]; delta: number[] } {
  const rest = Array.from({ length: n }, (_, i) => i).filter((i) => !done.includes(i) && !cong.includes(i))
  const ranked = [...done, ...rest], order = [...ranked, ...cong], delta = Array(n).fill(0)
  const ladder = LADDER[ranked.length] ?? LADDER[2]
  ranked.forEach((seat, place) => { delta[seat] = ladder[place] * u })
  const fine = 2 * LADDER[n][0] * u
  for (const c of cong) { delta[c] -= fine; delta[ranked[0]] += fine }
  return { order, delta }
}
function settle(s: TLState, now: number): TLState {
  const { order, delta } = payout(s.seats.length, s.done, s.cong ?? [], s.settings.bet as number)
  return finish({ ...s, done: order, trick: null }, delta, now, `${s.seats[order[0]].name} về nhất!`)
}

function play(s: TLState, seat: number, cards: number[], now: number): TLState {
  if (s.over) throw new Illegal('OVER')
  if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
  const hand = s.hands[seat]
  if (!cards.every((c) => hand.includes(c))) throw new Illegal('NOT_IN_HAND')
  const combo = comboOf(cards)
  if (!combo) throw new Illegal('BAD_COMBO')
  if (s.mustHave !== null && !cards.includes(s.mustHave)) throw new Illegal('MUST_LEAD_LOWEST')
  if (s.trick && !beats(combo, s.trick.combo)) throw new Illegal('TOO_LOW')
  const chop = s.trick && (combo.kind !== s.trick.combo.kind || combo.len !== s.trick.combo.len)
  let x: TLState = { ...s, hands: s.hands.map((h, i) => (i === seat ? h.filter((c) => !cards.includes(c)) : h)), trick: { cards, combo, by: seat }, mustHave: null, last: { seat, cards } }
  x = say(x, `${s.seats[seat].name}${chop ? ' chặt bằng' : ' đánh'} ${describe(cards)}`)
  if (!x.hands[seat].length) {
    x = { ...x, done: [...x.done, seat] }; x = say(x, `${s.seats[seat].name} hết bài, về thứ ${x.done.length}!`)
    if (x.done.length === 1) {
      // Đã có người về nhất: ai còn nguyên 13 lá là cóng, không được đánh tiếp.
      const cong = x.seats.map((_, i) => i).filter((i) => i !== seat && x.hands[i].length === 13)
      if (cong.length) { x = { ...x, cong }; x = say(x, `${cong.map((i) => x.seats[i].name).join(', ')} bị cóng (còn nguyên 13 lá), phạt gấp đôi!`) }
    }
  }
  if (x.seats.filter((_, i) => alive(x, i)).length <= 1) return settle(x, now)
  const next = nextFrom(x, seat, (i) => alive(x, i) && !x.passed[i])
  if (next === null || next === seat) return newTrick(x, alive(x, seat) ? seat : nextFrom(x, seat, (i) => alive(x, i))!, now)
  return { ...x, turn: next, turnStart: now, due: dueFor(x, next, now) }
}
function pass(s: TLState, seat: number, now: number): TLState {
  if (s.over) throw new Illegal('OVER')
  if (seat !== s.turn) throw new Illegal('NOT_YOUR_TURN')
  if (!s.trick) throw new Illegal('MUST_LEAD')
  const x: TLState = say({ ...s, passed: s.passed.map((p, i) => p || i === seat), last: { seat, cards: null } }, `${s.seats[seat].name} bỏ lượt`)
  const owner = s.trick.by, next = nextFrom(x, seat, (i) => alive(x, i) && !x.passed[i])
  if (next === null || next === owner) return newTrick(x, alive(x, owner) ? owner : nextFrom(x, owner, (i) => alive(x, i))!, now)
  return { ...x, turn: next, turnStart: now, due: dueFor(x, next, now) }
}

/** Máy: đánh bộ nhỏ nhất hợp lệ, giữ heo và bom trừ khi đối thủ sắp hết bài. */
export function botMove(s: TLState, seat: number): TLMove {
  const hand = s.hands[seat], all = allCombos(hand).map((c) => ({ c, k: comboOf(c)! }))
  const danger = s.seats.some((_, i) => i !== seat && alive(s, i) && s.hands[i].length <= 2)
  const cost = (x: { c: number[]; k: Combo }) => {
    const heo = x.c.filter((c) => rank(c) === 12).length, bomb = x.k.kind === 'quad' || x.k.kind === 'pairs'
    return x.k.top + heo * 60 + (bomb ? 80 : 0)
  }
  if (!s.trick) {
    let opts = all.filter((x) => s.mustHave === null || x.c.includes(s.mustHave))
    const low = Math.min(...hand)
    // Dẫn bài: ưu tiên bộ dài chứa lá nhỏ nhất để xả bài nhanh.
    const withLow = opts.filter((x) => x.c.includes(low) && x.k.kind !== 'quad')
    if (withLow.length) opts = withLow
    opts.sort((a, b) => b.c.length - a.c.length || cost(a) - cost(b))
    if (hand.length === opts[0].c.length) return { play: opts[0].c }
    return { play: opts[0].c }
  }
  const ok = all.filter((x) => beats(x.k, s.trick!.combo)).sort((a, b) => cost(a) - cost(b))
  if (!ok.length) return { pass: true }
  const best = ok[0], pricey = best.c.some((c) => rank(c) === 12) || best.k.kind === 'quad' || best.k.kind === 'pairs'
  if (pricey && !danger && hand.length > best.c.length + 2 && rank(s.trick.combo.top) !== 12) return { pass: true }
  return { play: best.c }
}

export const tienlen: Engine<TLState, TLMove> = {
  id: 'tienlen', name: 'Tiến Lên', min: 2, max: 4, autoNext: false, hidden: true,
  defaults: { bet: 10, turnSec: 30 },
  clean: (r) => ({ bet: clampInt(r.bet, 1, 100000, 10), turnSec: clampInt(r.turnSec, 10, 90, 30) }),
  start(seats: Seat[], settings: Settings, prev, now, rng: Rng) {
    const deck = shuffled(rng), n = seats.length
    const hands = seats.map((_, i) => deck.slice(i * 13, i * 13 + 13).sort((a, b) => a - b))
    const lowest = Math.min(...hands.flat())
    const first = prev ? Math.max(0, Math.min(n - 1, prev.done[0] ?? 0)) : hands.findIndex((h) => h.includes(lowest))
    const s: TLState = {
      game: 'tienlen', hand: (prev?.hand ?? 0) + 1, seats, chips: seats.map((x) => x.chips), due: null, over: false, delta: seats.map(() => 0),
      log: [prev ? `Ván mới, ${seats[first].name} đi trước.` : `${seats[first].name} có ${label(lowest)}, đi trước.`], settings,
      hands, turn: first, trick: null, passed: seats.map(() => false), done: [], cong: [], mustHave: prev ? null : lowest, turnStart: now, last: null,
    }
    return { ...s, due: dueFor(s, first, now) }
  },
  act(s, seat, move, now) {
    return 'pass' in move ? pass(s, seat, now) : play(s, seat, Array.isArray(move.play) ? move.play.map(Number) : [], now)
  },
  tick(s, now) {
    if (s.over || s.due === null || now < s.due) return s
    const seat = s.turn
    if (s.seats[seat].bot) { const m = botMove(s, seat); return 'pass' in m ? pass(s, seat, now) : play(s, seat, m.play, now) }
    // Hết giờ: đang dẫn thì đánh lá nhỏ nhất (hoặc bộ bắt buộc), không thì bỏ lượt.
    if (!s.trick) { const m = botMove(s, seat); return play(s, seat, 'play' in m ? m.play : [Math.min(...s.hands[seat])], now) }
    return pass(s, seat, now)
  },
  actor: (s) => (s.over ? null : s.turn),
  view(s, seat) {
    return {
      ...s, hands: undefined, mine: seat === null ? [] : s.hands[seat] ?? [], counts: s.hands.map((h) => h.length),
      reveal: s.over ? s.hands : null,
    }
  },
}
export type TLView = Omit<TLState, 'hands'> & { mine: number[]; counts: number[]; reveal: number[][] | null }
