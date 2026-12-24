import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createCards, createGrid, isValidGrid, MAX_CARDS, sharesRow } from '../src/engine/cards'
import { announceDoi, botEntries, claim, createGame, draw, end, mark, pause, remaining, reroll, resume, settleClaims, start, startClaimCountdown } from '../src/engine/game'
import { isWin, progress, whyNot, winIndex } from '../src/engine/rules'
import { DEFAULT_SETTINGS, type GameSettings, type GameState } from '../src/engine/types'
import { readNumber } from '../src/data/numbers'
import calls from '../src/data/calls.json'
import lines from '../src/data/lines.json'

const S = (p: Partial<GameSettings> = {}): GameSettings => ({ ...DEFAULT_SETTINGS, ...p })
const row = (g: GameState, r: number, p = 0, c = 0) => g.players[p].cards[c].grid[r].filter((n): n is number => n !== null)
const rowsOf = (g: (number | null)[][]) => g.map((r) => r.filter((n): n is number => n !== null))
/** Ép thứ tự gọi số để dựng tình huống. */
const callAll = (g: GameState, nums: number[]) => nums.reduce((s, n) => draw(s, 1000, () => remaining(s.called).indexOf(n)), g)
const one = (s: Partial<GameSettings> = {}) => createGame([{ name: 'A', cards: 1 }], S(s))
const markAll = (g: GameState, p: number, nums: number[]) => nums.reduce((s, n) => mark(s, s.players[p].cards[0].id, n), g)

describe('vé', () => {
  it('3000 vé: đủ 60 số, mỗi hàng 5 số và 1 ô trống, mỗi cột đúng một chục', () => { for (let i = 0; i < 3000; i++) expect(isValidGrid(createGrid())).toBe(true) })
  it('300 bộ 50 vé: không vé nào giống nhau, không trùng dù chỉ một hàng', () => {
    let bad = 0; for (let i = 0; i < 300; i++) { const c = createCards(MAX_CARDS); c.forEach((a, x) => c.slice(x + 1).forEach((b) => { if (sharesRow(a.grid, b.grid)) bad++ })) }
    expect(bad).toBe(0)
  })
  it('thứ tự trong cột được xáo đều', () => {
    const at = Array(12).fill(0); for (let i = 0; i < 12000; i++) at[createGrid().findIndex((r) => r[2] === 25)]++
    expect(at.reduce((s, o) => s + (o - 1000) ** 2 / 1000, 0)).toBeLessThan(40)
  })
  it('tối đa 50 vé một ván, tính cả máy', () => {
    const many = [{ name: 'A', cards: 10 }, { name: 'B', cards: 10 }, { name: 'C', cards: 10 }, { name: 'D', cards: 10 }]
    expect(createGame([...many, ...botEntries(9), { name: 'Máy', cards: 1, bot: true }], S()).players.flatMap((p) => p.cards)).toHaveLength(50)
    expect(() => createGame([...many, { name: 'E', cards: 10 }, { name: 'F', cards: 1 }], S())).toThrow('TOO_MANY_CARDS')
  })
  it('đổi vé chỉ được trước khi bắt đầu, không đụng vé của máy, không trùng hàng', () => {
    const g = createGame([{ name: 'A', cards: 2 }, ...botEntries(3)], S()), h = reroll(g)
    expect(h.players[0].cards[0].grid).not.toEqual(g.players[0].cards[0].grid); expect(h.players.slice(1)).toEqual(g.players.slice(1))
    const c = h.players.flatMap((p) => p.cards); c.forEach((a, x) => c.slice(x + 1).forEach((b) => expect(sharesRow(a.grid, b.grid)).toBe(false)))
    expect(() => reroll(start(g))).toThrow('BAD_STATUS')
  })
})

describe('gọi số', () => {
  it('gọi đủ 60 số, không trùng, hết thì báo lỗi', () => {
    let g = start(one()); for (let i = 0; i < 60; i++) g = draw(g)
    expect([...g.called].sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1))
    expect(() => draw(g)).toThrow('CLAIM_OPEN'); expect(settleClaims(g, g.claimUntil!).status).toBe('finished')
  })
  it('phân bố số đầu tiên đồng đều', () => {
    const n = Array(61).fill(0), g = start(one()); for (let i = 0; i < 12000; i++) n[draw(g).called[0]]++
    expect(n.slice(1).reduce((s, o) => s + (o - 200) ** 2 / 200, 0)).toBeLessThan(110)
  })
  it('không gọi khi chưa bắt đầu, tạm dừng, kết thúc', () => {
    const g = one(), p = pause(start(g)); expect(() => draw(g)).toThrow('BAD_STATUS'); expect(() => draw(p)).toThrow('BAD_STATUS')
    expect(draw(resume(p)).called).toHaveLength(1); expect(() => draw(end(p))).toThrow('BAD_STATUS'); expect(end(p).status).toBe('cancelled')
  })
})

describe('đánh dấu và luật thắng', () => {
  it('chặn số chưa gọi, số ngoài vé; cho bỏ đánh dấu', () => {
    let g = start(one()); const c = g.players[0].cards[0], n = row(g, 0)[0]
    expect(() => mark(g, c.id, n)).toThrow('NOT_CALLED'); expect(() => mark(g, c.id, 61)).toThrow('NOT_ON_CARD'); g = callAll(g, [n])
    g = mark(g, c.id, n); expect(g.players[0].cards[0].marks).toEqual([n]); g = mark(g, c.id, n); expect(g.players[0].cards[0].marks).toEqual([])
  })
  it('một, hai, ba hàng và tùy chỉnh', () => {
    const g = createGrid(), R = rowsOf(g); expect(isWin(g, R[4].slice(1), S())).toBe(false); expect(isWin(g, R[4], S())).toBe(true)
    ;([['two_rows', 2], ['three_rows', 3], ['custom', 7]] as const).forEach(([winRule, k]) => {
      const s = S({ winRule, customRows: 7 }); expect(isWin(g, [...R.slice(0, k - 1).flat(), ...R[9].slice(1)], s)).toBe(false); expect(isWin(g, [...R.slice(0, k - 1), R[9]].flat(), s)).toBe(true)
    })
  })
  it('giải thích vì sao chưa kinh được', () => {
    const g = createGrid(), R = rowsOf(g), s = S({ winRule: 'custom', customRows: 5 })
    expect(whyNot([g], [...R[2], ...R[8]], s)).toBe('Ván này phải đủ 5 hàng mới kinh được. Vé của bạn mới đủ 2 hàng.'); expect(whyNot([g], R[2], S())).toBeNull()
  })
  it('số đang chờ và lượt thắng', () => {
    const g = createGrid(), R = rowsOf(g)
    expect(progress(g, [...R[0].slice(1), ...R[3].slice(1)], S())).toEqual({ need: 1, waiting: [R[0][0], R[3][0]].sort((a, b) => a - b) })
    expect(progress(g, [...R[0], ...R[3].slice(1)], S({ winRule: 'two_rows' }))).toEqual({ need: 1, waiting: [R[3][0]] }); expect(progress(g, [], S({ winRule: 'two_rows' })).need).toBe(10)
    expect(winIndex(g, [R[1][0], ...R[0], R[1][1]], S())).toBe(6); expect(winIndex(g, R[1].slice(1), S())).toBeNull()
  })
})

describe('báo thắng', () => {
  it('tự đánh dấu: phải đủ và phải đánh dấu mới thắng', () => {
    let g = start(one()); const id = g.players[0].id, nums = row(g, 0); g = callAll(g, nums.slice(0, 4)); expect(() => claim(g, id)).toThrow('NOT_YET')
    g = callAll(g, nums.slice(4)); expect(g.winners).toHaveLength(0); expect(() => claim(g, id)).toThrow('NOT_MARKED')
    expect(() => claim(markAll(g, 0, nums), id)).toThrow('NEED_DOI')
    let d = start(one()); const did = d.players[0].id, dn = row(d, 0); d = announceDoi(callAll(d, dn.slice(0, 4)), did); d = callAll(d, dn.slice(4))
    g = claim(markAll(d, 0, dn), did); expect(g.status).toBe('finished'); expect(g.winners[0]).toMatchObject({ index: 5, number: dn[4], name: 'A' })
  })
  it('máy tự báo; người chơi có 5 giây để cùng báo', () => {
    let g = createGame([{ name: 'A', cards: 1 }, ...botEntries(2)], S()); g.players[1].cards[0].grid = g.players[0].cards[0].grid
    const nums = row(g, 4); g = callAll(announceDoi(start(g), g.players[0].id), nums); expect(g.winners.map((w) => w.name)).toEqual(['Máy Tí']); expect(g.status).toBe('playing'); expect(g.claimUntil).toBe(31000); expect(() => draw(g)).toThrow('CLAIM_OPEN')
    const h = claim(markAll(g, 0, nums), g.players[0].id, 5000); expect(h.status).toBe('finished'); expect(h.winners.map((w) => w.name)).toEqual(['Máy Tí', 'A'])
    expect(settleClaims(startClaimCountdown(g, 8000), 12_999).status).toBe('playing'); expect(settleClaims(startClaimCountdown(g, 8000), 13_000).status).toBe('finished')
  })
  it('hết khoảng chờ thì kết thúc; chọn chơi tiếp thì không dừng', () => {
    const setup = (afterWin: 'stop' | 'continue') => { let g = createGame([{ name: 'A', cards: 1 }, { name: 'B', cards: 1 }], S({ afterWin })); const nums = row(g, 1); g = markAll(callAll(announceDoi(start(g), g.players[0].id), nums), 0, nums); return claim(g, g.players[0].id, 5000) }
    const a = setup('stop'); expect(settleClaims(a, 5001).status).toBe('playing'); expect(settleClaims(a, 10_000).status).toBe('finished'); expect(draw(setup('continue')).called).toHaveLength(6)
  })
  it('máy dò hộ: chưa hò đợi thì không được tính thắng', () => {
    const mk = () => start(createGame([{ name: 'A', cards: 1 }], S({ markMode: 'auto' })))
    let g = mk(); const nums = row(g, 0); g = callAll(g, nums); expect(g.winners).toHaveLength(0)
    let h = mk(); const hn = row(h, 0); h = callAll(announceDoi(callAll(h, hn.slice(0, 4)), h.players[0].id), hn.slice(4)); expect(h.winners.map((w) => w.name)).toEqual(['A'])
  })
  it('800 ván 10 vé: luôn có người thắng hợp lệ, đủ đúng ở lượt cuối', () => {
    const len: number[] = []
    for (const winRule of ['one_row', 'two_rows', 'three_rows', 'custom'] as const) for (let i = 0; i < 200; i++) {
      let g = start(createGame([{ name: 'A', cards: 3 }, ...botEntries(7)], S({ markMode: 'auto', winRule }))); while (g.status === 'playing') g = draw(g)
      expect(g.winners.length).toBeGreaterThan(0); if (winRule === 'one_row') len.push(g.called.length)
      for (const w of g.winners) { expect(isWin(w.grid, g.called, g.settings)).toBe(true); expect(isWin(w.grid, g.called.slice(0, -1), g.settings)).toBe(false) }
    }
    console.log(`một hàng, 10 vé: trung bình ${(len.reduce((a, b) => a + b) / len.length).toFixed(1)} số, từ ${Math.min(...len)} đến ${Math.max(...len)}`)
  })
})

describe('lời MC', () => {
  it('đọc số đúng', () => {
    expect([1, 10, 11, 14, 15, 20, 21, 24, 25, 55, 60].map(readNumber)).toEqual(
      ['một', 'mười', 'mười một', 'mười bốn', 'mười lăm', 'hai mươi', 'hai mươi mốt', 'hai mươi tư', 'hai mươi lăm', 'năm mươi lăm', 'sáu mươi'])
  })
  it('60 câu hô, câu nào cũng kết thúc bằng đúng con số của nó', () => {
    expect(calls).toHaveLength(60); expect(new Set(calls).size).toBe(60)
    calls.forEach((t, i) => expect(t).toMatch(new RegExp(`số ${readNumber(i + 1)}\\.$`)))
  })
  it('gói giọng đủ mọi câu và không hụt dữ liệu', () => {
    const idx = JSON.parse(readFileSync('public/voice/mc.json', 'utf8')) as Record<string, number[]>
    const ids = [...calls.flatMap((_, i) => [`call-${i + 1}`, `num-${i + 1}`]), ...Object.entries(lines).flatMap(([k, a]) => a.map((_, i) => `${k}-${i}`))]
    expect(Object.keys(idx).sort()).toEqual(ids.sort())
    const size = readFileSync('public/voice/mc.mp3').length
    expect(Object.values(idx).every(([o, l, d]) => o + l <= size && l > 1000 && d > 0.3)).toBe(true)
  })
})
