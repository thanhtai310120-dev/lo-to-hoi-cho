import { describe, expect, it } from 'vitest'
import { seeded } from '../src/games/core/rng'
import { advance } from '../src/games/core/run'
import type { BaseState, Engine, Seat } from '../src/games/core/types'
import { ENGINES } from '../src/games/registry'
import { kindOf, total, versus as xdVs } from '../src/games/xidach'
import { baTien, points, versus as bcVs } from '../src/games/baicao'
import { payout } from '../src/games/baucua'
import { own, sow, type OQState } from '../src/games/oanquan'
import { absOf, target, TRACK, type CNState } from '../src/games/cangua'

const C = (s: string) => s.split(' ').map((x) => { const r = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'].indexOf(x.slice(0, -1)); return r * 4 + '♠♣♦♥'.indexOf(x.slice(-1)) })
const seats = (n: number): Seat[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `P${i}`, bot: true, chips: 1000 }))

/** Cho máy chơi hết một ván bằng cách tua đồng hồ. */
function playOut(E: Engine<BaseState, unknown>, n: number, seed: number) {
  const rng = seeded(seed), ss = seats(n), settings = E.clean(E.defaults)
  let now = 1_000_000, s = E.start(ss, settings, null, now, rng), steps = 0
  while (!s.over && steps < 5000) { now = Math.max(now + 1, s.due ?? now + 1); s = advance({ ...E, autoNext: false }, s, () => ss, settings, now, rng); steps++ }
  return { s, steps }
}

describe('mọi trò: máy chơi hết ván', () => {
  for (const [id, E] of Object.entries(ENGINES)) {
    it(`${id}: 200 ván không lỗi, xu cộng trừ khớp`, () => {
      for (let g = 0; g < 200; g++) {
        const n = E.min + (g % (E.max - E.min + 1))
        const { s } = playOut(E, n, g + 1)
        expect(s.over).toBe(true)
        s.chips.forEach((c, i) => expect(c).toBe(1000 + s.delta[i]))
        if (id === 'tienlen' || id === 'oanquan' || id === 'cangua') expect(s.delta.reduce((a, b) => a + b, 0)).toBe(0)
        if (id === 'xidach' || id === 'baicao' || id === 'baucua') {
          // Một người làm cái: tổng ăn thua cả bàn bằng 0.
          const E2 = { ...E, autoNext: false }, rng = seeded(g + 99), ss = seats(Math.max(2, n)), st = E.clean({ ...E.defaults, cai: g % 2 ? 'toi' : 'xoay' })
          let x = E.start(ss, st, null, 0, rng), t = 0
          for (let k = 0; k < 3000 && !x.over; k++) { t = Math.max(t + 1, x.due ?? t + 1); x = advance(E2, x, () => ss, st, t, rng) }
          expect(x.over).toBe(true); expect((x as unknown as { cai: number }).cai).toBe(0); expect(x.delta.reduce((a, b) => a + b, 0)).toBe(0)
        }
        expect(JSON.parse(JSON.stringify(E.view(s, 0)))).toBeTruthy()
      }
    })
  }
})

describe('Xì Dzách', () => {
  it('tính nút và loại bài', () => {
    expect(kindOf(C('A♠ A♥'))).toBe('xiban'); expect(kindOf(C('A♠ K♥'))).toBe('xidach'); expect(kindOf(C('A♠ 9♥'))).toBe('diem')
    expect(total(C('A♠ 9♥'))).toBe(20); expect(total(C('A♠ 5♥ 5♦'))).toBe(20); expect(total(C('A♠ 9♥ 5♦'))).toBe(15)
    expect(kindOf(C('2♠ 3♥ 4♦ 5♣ 6♠'))).toBe('ngulinh'); expect(kindOf(C('K♠ Q♥ 5♦'))).toBe('quac')
  })
  it('so với nhà cái', () => {
    expect(xdVs(C('A♠ A♥'), C('A♣ K♥'))).toBe(3); expect(xdVs(C('10♠ 9♥'), C('10♣ 8♥'))).toBe(1); expect(xdVs(C('10♠ 8♥'), C('10♣ 8♦'))).toBe(0)
    expect(xdVs(C('K♠ Q♥ 5♦'), C('K♣ Q♦ 5♣'))).toBe(0); expect(xdVs(C('K♠ Q♥ 5♦'), C('10♣ 7♦'))).toBe(-1); expect(xdVs(C('10♣ 7♦'), C('A♣ K♥'))).toBe(-2)
  })
  it('chưa đủ 16 nút không được dằn', () => {
    const E = ENGINES.xidach, rng = seeded(3)
    let s = E.start([{ id: 'a', name: 'A', bot: false, chips: 1000 }], E.defaults, null, 0, rng)
    s = { ...s, phase: 'play', hands: [C('5♠ 6♥')], stood: [false], dealer: C('10♠ 7♥'), turn: 0, over: false }
    expect(() => E.act(s, 0, { stand: true }, 1, rng)).toThrow('NEED_16')
  })
})

describe('Xì Dzách: tự qua lượt và xét bài', () => {
  it('quắc, đủ 21 hay đủ 5 lá thì tự qua lượt, người khác không biết quắc', () => {
    const E = ENGINES.xidach, rng = seeded(4)
    let s = E.start([{ id: 'a', name: 'A', bot: false, chips: 1000 }, { id: 'b', name: 'B', bot: false, chips: 1000 }], E.defaults, null, 0, rng)
    s = { ...s, phase: 'play', hands: [C('K♠ 9♥'), C('2♠ 3♥')], stood: [false, false], checked: [null, null], dealer: C('10♦ 7♣'), turn: 0, over: false, deck: [C('5♦')[0], C('4♦')[0], C('A♣')[0], C('2♣')[0], ...s.deck] }
    s = E.act(s, 0, { hit: true }, 1, rng)
    expect(s.turn).toBe(1); expect(s.stood[0]).toBe(true)
    expect(JSON.stringify(E.view(s, 1))).not.toContain('Quắc')
    s = E.act(s, 1, { hit: true }, 2, rng); s = E.act(s, 1, { hit: true }, 3, rng); expect(s.turn).toBe(1)
    s = E.act(s, 1, { hit: true }, 4, rng); expect(s.hands[1]).toHaveLength(5); expect(s.turn).toBe(-1)
  })
  it('bạn làm cái xét bài từng nhà con', () => {
    const E = ENGINES.xidach, rng = seeded(8), ss: Seat[] = ['Tôi', 'B', 'C', 'D'].map((n, i) => ({ id: 's' + i, name: n, bot: false, chips: 1000 }))
    let s = E.start(ss, E.clean({ ...E.defaults, cai: 'toi', bet: 10 }), null, 0, rng)
    s = { ...s, phase: 'play', hands: [[], C('10♠ 9♥'), C('10♣ 6♥'), C('K♦ 8♥')], dealer: C('10♦ 4♣'), stood: [true, true, true, true], checked: [null, null, null, null], turn: -1, bets: [0, 10, 20, 30], over: false, deck: [C('3♦')[0], ...s.deck] }
    expect(() => E.act(s, 0, { check: 1 }, 1, rng)).toThrow('NEED_15')
    s = E.act(s, 0, { hit: true }, 1, rng)
    s = E.act(s, 0, { check: 2 }, 2, rng); expect(s.over).toBe(false); expect(s.checked[2]).toBe(-1)
    expect((E.view(s, 1) as { shown: unknown[] }).shown[2]).toEqual(C('10♣ 6♥')); expect((E.view(s, 1) as { shown: unknown[] }).shown[3]).toBeNull()
    s = E.act(s, 0, { check: 3 }, 3, rng); expect(s.checked[3]).toBe(1)
    s = E.act(s, 0, { check: 1 }, 4, rng); expect(s.over).toBe(true)
    expect(s.delta).toEqual([-30 - 10 + 20, 10, -20, 30])
  })
})

describe('Làm cái và tự chọn cược', () => {
  it('Xì Dzách: bạn làm cái, nhà con cược tùy ý, bạn rút và dằn', () => {
    const E = ENGINES.xidach, rng = seeded(7), ss: Seat[] = [{ id: 'me', name: 'Tôi', bot: false, chips: 1000 }, { id: 'b', name: 'B', bot: false, chips: 300 }]
    let s = E.start(ss, E.clean({ ...E.defaults, cai: 'toi' }), null, 0, rng)
    expect(s.cai).toBe(0); expect(() => E.act(s, 0, { bet: 50 }, 1, rng)).toThrow('BAD_STATUS')
    s = E.act(s, 1, { bet: 999 }, 1, rng); expect(s.bets[1]).toBe(300)
    s = E.act(s, 1, { bet: 120 }, 1, rng); s = E.act(s, 1, { ready: true }, 2, rng)
    if (s.over) return
    expect(s.phase).toBe('play')
    s = { ...s, hands: [[], C('10♠ 9♥')], dealer: C('10♦ 6♣'), stood: [true, false], turn: 1, deck: [C('2♦')[0], ...s.deck] }
    s = E.act(s, 1, { stand: true }, 3, rng); expect(s.turn).toBe(-1); expect(E.actor(s)).toBe(0)
    expect((E.view(s, 0) as { mine: number[] }).mine).toEqual(C('10♦ 6♣')); expect((E.view(s, 1) as { dealer: unknown }).dealer).toBeNull()
    s = E.act(s, 0, { hit: true }, 4, rng); expect(total(s.dealer)).toBe(18)
    s = E.act(s, 0, { stand: true }, 5, rng); expect(s.over).toBe(true); expect(s.delta).toEqual([-120, 120])
  })
  it('Bài Cào: cược tùy ý, ba tiên ăn gấp 3', () => {
    const E = ENGINES.baicao, rng = seeded(2)
    let s = E.start([{ id: 'a', name: 'A', bot: false, chips: 1000 }], E.defaults, null, 0, rng)
    s = E.act(s, 0, { bet: 77 }, 1, rng); s = E.act(s, 0, { ready: true }, 2, rng)
    s = { ...s, hands: [C('J♠ Q♥ K♦')], dealer: C('9♠ 9♥ A♦') }; s = E.act(s, 0, { flip: true }, 3, rng)
    expect(s.delta).toEqual([231])
  })
  it('Bầu Cua: bạn làm cái thì ăn đền cho cả bàn', () => {
    const E = ENGINES.baucua, rng = seeded(5)
    let s = E.start([{ id: 'a', name: 'A', bot: false, chips: 1000 }, { id: 'b', name: 'B', bot: false, chips: 1000 }], E.clean({ cai: 'toi' }), null, 0, rng)
    expect(() => E.act(s, 0, { bet: 1, amt: 10 }, 1, rng)).toThrow('BAD_STATUS')
    s = E.act(s, 1, { bet: 2, amt: 137 }, 1, rng); s = E.act(s, 1, { ready: true }, 2, rng)
    s = E.tick({ ...s, dice: [2, 2, 0] }, s.due!, rng); expect(s.delta).toEqual([-274, 274])
  })
})

describe('Tiến Lên: cóng bài', () => {
  it('người còn nguyên 13 lá khi có người về nhất bị cóng, phạt gấp đôi', async () => {
    const { payout } = await import('../src/games/tienlen')
    expect(payout(4, [2], [0, 3], 10)).toEqual({ order: [2, 1, 0, 3], delta: [-60, -20, 140, -60] })
    expect(payout(4, [0], [1, 2, 3], 10).delta).toEqual([180, -60, -60, -60])
    expect(payout(4, [0, 1, 2], [], 10).delta).toEqual([30, 10, -10, -30])
  })
})

describe('Bài Cào', () => {
  it('nút và ba tiên', () => {
    expect(baTien(C('J♠ Q♥ K♦'))).toBe(true); expect(points(C('9♠ 9♥ A♦'))).toBe(9); expect(points(C('10♠ J♥ K♦'))).toBe(0)
    expect(bcVs(C('J♠ Q♥ K♦'), C('9♠ 9♥ A♦'))).toBe(3); expect(bcVs(C('4♠ 3♥ A♦'), C('9♠ 9♥ A♦'))).toBe(-1); expect(bcVs(C('4♠ 3♥ 2♦'), C('5♠ 4♥ 10♦'))).toBe(0)
  })
})

describe('Bầu Cua', () => {
  it('tiền ăn thua', () => {
    expect(payout([10, 0, 0, 0, 0, 20], [0, 0, 3])).toBe(20 - 20)
    expect(payout([0, 50, 0, 0, 0, 0], [1, 1, 1])).toBe(150)
    expect(payout([10, 10, 10, 10, 10, 10], [0, 1, 2])).toBe(0)
  })
  it('không cược quá số xu', () => {
    const E = ENGINES.baucua, rng = seeded(1)
    let s = E.start([{ id: 'a', name: 'A', bot: false, chips: 30 }], E.defaults, null, 0, rng)
    s = E.act(s, 0, { bet: 2, amt: 20 }, 1, rng)
    expect(() => E.act(s, 0, { bet: 2, amt: 20 }, 2, rng)).toThrow('NOT_ENOUGH_XU')
  })
})

describe('Ô Ăn Quan', () => {
  it('rải, ăn ô cách và ăn quan', () => {
    // Ô 5 có 1 sỏi, đi chiều +1: rải vào ô 6 (quan). Ô 7 có sỏi nên bốc tiếp... dựng tay một thế đơn giản.
    const b = { cells: [0, 0, 0, 0, 1, 0, 3, 0, 0, 0, 0, 0], quan: [false, true] as [boolean, boolean] }
    const r = sow(b, 4, 1) // sỏi rơi vào ô 5, ô 6 là quan còn quan: dừng
    expect(r.gained).toBe(0)
    const b2 = { cells: [0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 0], quan: [false, true] as [boolean, boolean] }
    const r2 = sow(b2, 3, 1) // rơi vào ô 4, ô 5 trống, ăn ô 6: 3 sỏi + quan
    expect(r2.gained).toBe(13); expect(r2.b.quan[1]).toBe(false)
  })
  it('tổng sỏi luôn giữ nguyên', () => {
    const E = ENGINES.oanquan, rng = seeded(9), ss = seats(2)
    let s = E.start(ss, E.defaults, null, 0, rng) as OQState, now = 0
    const sum = (x: OQState) => x.cells.reduce((a, c) => a + c, 0) + x.points.reduce((a, c) => a + c, 0) + (x.quan[0] ? 10 : 0) + (x.quan[1] ? 10 : 0)
    for (let i = 0; i < 300 && !s.over; i++) { now = s.due!; s = E.tick(s, now, rng) as OQState; expect(sum(s)).toBe(70) }
    expect(own(1)).toEqual([7, 8, 9, 10, 11])
  })
})

describe('Cờ Cá Ngựa', () => {
  const base = (horses: number[][]): Pick<CNState, 'colors' | 'horses'> => ({ colors: [0, 2], horses })
  it('xuất ngựa cần 6 hoặc 1', () => {
    expect(target(base([[-1], [-1]]), 0, 0, 3)).toBeNull(); expect(target(base([[-1], [-1]]), 0, 0, 6)).toBe(0); expect(target(base([[-1], [-1]]), 0, 0, 1)).toBe(0)
  })
  it('không nhảy qua ngựa, đá ngựa khi đáp trúng', () => {
    // Ngựa đỏ ở bước 10, ngựa xanh lá đứng ngay ô bước 12 của đỏ.
    const relOfGreen = (absOf(0, 12) - absOf(2, 0) + TRACK) % TRACK
    expect(target(base([[10], [relOfGreen]]), 0, 0, 4)).toBeNull()
    expect(target(base([[10], [relOfGreen]]), 0, 0, 2)).toBe(12)
  })
  it('lên chuồng đúng số bước', () => {
    expect(target(base([[54], [-1]]), 0, 0, 2)).toBe(56); expect(target(base([[59], [-1]]), 0, 0, 3)).toBeNull(); expect(target(base([[59], [-1]]), 0, 0, 2)).toBe(61)
  })
})
