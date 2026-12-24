import { describe, expect, it } from 'vitest'
import { allCombos, beats, botMove, comboOf, tienlen, type TLState } from '../src/games/tienlen'
import { seeded } from '../src/games/core/rng'
import type { Seat } from '../src/games/core/types'

const C = (s: string) => s.split(' ').map((x) => { const r = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'].indexOf(x.slice(0, -1)); return r * 4 + '♠♣♦♥'.indexOf(x.slice(-1)) })
const seats = (n: number, bot = true): Seat[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `P${i}`, bot, chips: 1000 }))
const k = (s: string) => comboOf(C(s))!

describe('bộ bài Tiến Lên', () => {
  it('nhận đúng loại bộ', () => {
    expect(k('5♠').kind).toBe('single'); expect(k('5♠ 5♥').kind).toBe('pair'); expect(k('9♠ 9♦ 9♥').kind).toBe('triple'); expect(k('Q♠ Q♣ Q♦ Q♥').kind).toBe('quad')
    expect(k('3♠ 4♦ 5♥')).toMatchObject({ kind: 'straight', len: 3 }); expect(k('10♠ J♣ Q♦ K♥ A♠')).toMatchObject({ kind: 'straight', len: 5 })
    expect(comboOf(C('K♠ A♣ 2♦'))).toBeNull(); expect(comboOf(C('3♠ 5♦ 6♥'))).toBeNull(); expect(comboOf(C('3♠ 4♠'))).toBeNull()
    expect(k('5♠ 5♥ 6♣ 6♦ 7♠ 7♥')).toMatchObject({ kind: 'pairs', len: 3 }); expect(comboOf(C('5♠ 5♥ 6♣ 6♦ 8♠ 8♥'))).toBeNull()
  })
  it('so bộ và chặt heo', () => {
    expect(beats(k('7♥'), k('7♦'))).toBe(true); expect(beats(k('7♦'), k('7♥'))).toBe(false); expect(beats(k('8♠'), k('7♥'))).toBe(true)
    expect(beats(k('4♠ 5♠ 6♥'), k('3♥ 4♥ 5♥'))).toBe(true); expect(beats(k('4♠ 5♠ 6♥ 7♠'), k('3♥ 4♥ 5♥'))).toBe(false)
    expect(beats(k('3♠ 3♣ 3♦ 3♥'), k('2♥'))).toBe(true); expect(beats(k('5♠ 5♥ 6♣ 6♦ 7♠ 7♥'), k('2♥'))).toBe(true)
    expect(beats(k('5♠ 5♥ 6♣ 6♦ 7♠ 7♥'), k('2♠ 2♥'))).toBe(false); expect(beats(k('5♠ 5♥ 6♣ 6♦ 7♠ 7♥ 8♠ 8♥'), k('2♠ 2♥'))).toBe(true)
    expect(beats(k('3♠ 3♣ 3♦ 3♥'), k('A♥'))).toBe(false)
  })
  it('liệt kê bộ: mọi bộ đều hợp lệ', () => {
    const h = C('3♠ 3♥ 4♠ 4♦ 5♣ 5♥ 6♠ 7♠ 8♠ 9♠ 2♦ 2♥ K♠')
    expect(allCombos(h).every((c) => comboOf(c))).toBe(true)
    expect(allCombos(h).some((c) => comboOf(c)!.kind === 'pairs')).toBe(true)
  })
})

describe('ván Tiến Lên', () => {
  it('ván đầu: người có lá nhỏ nhất đi trước và phải đánh lá đó', () => {
    const s = tienlen.start(seats(4, false), tienlen.defaults, null, 0, seeded(1))
    expect(s.hands[s.turn]).toContain(0)
    const other = s.hands[s.turn].find((c) => c !== 0)!
    expect(() => tienlen.act(s, s.turn, { play: [other] }, 1, seeded(1))).toThrow('MUST_LEAD_LOWEST')
    expect(() => tienlen.act(s, (s.turn + 1) % 4, { play: [s.hands[(s.turn + 1) % 4][0]] }, 1, seeded(1))).toThrow('NOT_YOUR_TURN')
    expect(() => tienlen.act(s, s.turn, { pass: true }, 1, seeded(1))).toThrow('MUST_LEAD')
  })
  it('2000 ván toàn máy: luôn kết thúc, đủ 52 lá, xu không tự sinh ra', () => {
    for (let g = 0; g < 2000; g++) {
      const rng = seeded(g + 7), n = 2 + (g % 3)
      let s: TLState = tienlen.start(seats(n), tienlen.defaults, null, 0, rng), t = 0, played: number[] = []
      while (!s.over) {
        t += 2000; const before = s.hands.flat().length
        s = tienlen.tick(s, t, rng)
        expect(s.hands.flat().length).toBeLessThanOrEqual(before)
        if (s.last?.cards && before !== s.hands.flat().length) played = [...played, ...s.last.cards]
        expect(t).toBeLessThan(2000 * 400)
      }
      expect(new Set([...played, ...s.hands.flat()]).size).toBe(13 * n)
      expect(s.delta.reduce((a, b) => a + b, 0)).toBe(0)
      expect(new Set(s.done).size).toBe(n)
    }
  })
  it('người hết giờ: đang dẫn thì tự đánh, không thì tự bỏ lượt', () => {
    const rng = seeded(3); let s = tienlen.start(seats(3, false), tienlen.defaults, null, 0, rng)
    const lead = s.turn; s = tienlen.tick(s, 31_000, rng); expect(s.trick?.by).toBe(lead)
    const next = s.turn; s = tienlen.tick(s, 62_000, rng); expect(s.passed[next]).toBe(true)
  })
  it('máy không đánh bộ sai luật', () => {
    for (let g = 0; g < 300; g++) {
      const rng = seeded(g); let s = tienlen.start(seats(4), tienlen.defaults, null, 0, rng), t = 0
      while (!s.over) { const m = botMove(s, s.turn); t += 2000; expect(() => (s = tienlen.act(s, s.turn, m, t, rng))).not.toThrow() }
    }
  })
  it('ván sau người về nhất đi trước, không bắt buộc lá nhỏ nhất', () => {
    const rng = seeded(9); let s = tienlen.start(seats(4), tienlen.defaults, null, 0, rng), t = 0
    while (!s.over) s = tienlen.tick(s, (t += 2000), rng)
    const n = tienlen.start(s.seats.map((x, i) => ({ ...x, chips: s.chips[i] })), s.settings, s, t, rng)
    expect(n.turn).toBe(s.done[0]); expect(n.mustHave).toBeNull(); expect(n.hand).toBe(2)
  })
  it('người khác không thấy bài của mình', () => {
    const s = tienlen.start(seats(4), tienlen.defaults, null, 0, seeded(2)), v = tienlen.view(s, 1) as Record<string, unknown>
    expect(v.mine).toEqual(s.hands[1]); expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.hands[0]))
  })
})
