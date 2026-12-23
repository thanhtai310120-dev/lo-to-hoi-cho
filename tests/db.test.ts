/** Kiểm thử backend trên Postgres thật. Chạy scripts/testdb.sh trước. Mỗi người chơi là một kết nối riêng với vai trò `authenticated`. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import pg from 'pg'
import { isValidGrid, sharesRow } from '../src/engine/cards'
import { isWin, winIndex } from '../src/engine/rules'
import { DEFAULT_SETTINGS } from '../src/engine/types'
import type { Snapshot } from '../src/online/types'

const url = process.env.TEST_DB ?? 'postgres://postgres@127.0.0.1:54329/loto'
const admin = new pg.Client(url), all: pg.Client[] = []
type Args = Record<string, unknown>
class User {
  db!: pg.Client; id = ''
  static async make(role = 'authenticated') {
    const u = new User(); u.db = new pg.Client(url); await u.db.connect(); all.push(u.db)
    u.id = (await admin.query('insert into auth.users default values returning id')).rows[0].id
    await u.db.query(`set role ${role}`)
    await u.db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: u.id, role })])
    return u
  }
  async rpc(fn: string, a: Args = {}): Promise<Snapshot> {
    const k = Object.keys(a)
    const r = await this.db.query(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (a[x] !== null && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x])))
    return r.rows[0].v
  }
}
const users = (n: number) => Promise.all(Array.from({ length: n }, () => User.make()))
const room = async (h: User, s: Args = {}) => h.rpc('create_room', { p_name: 'Phòng thử', p_display_name: 'Chủ phòng', p_settings: { ...DEFAULT_SETTINGS, cardsPerPlayer: 2, ...s } })
const setup = async (n: number, s: Args = {}) => {
  const us = await users(n), r = await room(us[0], s), p = { p_room: r.room.id }
  for (let i = 1; i < n; i++) { await us[i].rpc('join_room', { p_code: r.room.code, p_display_name: `Khách ${i}` }); await us[i].rpc('set_ready', { ...p, p_ready: true }) }
  return { us, r, p, id: r.room.id }
}
/** Đặt sẵn các số đã gọi để dựng tình huống (chỉ quản trị cơ sở dữ liệu làm được). */
const force = (room: string, nums: number[]) => admin.query(`update public.game_sessions set called_numbers = $2, current_number = $3 where room_id = $1 and status = 'playing'`, [room, nums, nums.at(-1)])
const row = (s: Snapshot, r: number, c = 0) => s.cards[c].grid[r].filter((n): n is number => n !== null)

beforeAll(() => admin.connect())
afterAll(async () => { await Promise.all(all.map((c) => c.end())); await admin.end() })

describe('thẻ và luật trong SQL khớp với lõi TypeScript', () => {
  it('500 thẻ đúng cấu trúc', async () => {
    const { rows } = await admin.query('select loto.new_grid() g from generate_series(1, 500)')
    expect(rows.every((r) => isValidGrid(r.g))).toBe(true)
  })
  it('is_win và win_index cho cùng kết quả trên 600 trường hợp ngẫu nhiên', async () => {
    const rules = [{ winRule: 'one_row' }, { winRule: 'two_rows' }, { winRule: 'three_rows' }, { winRule: 'custom', customRows: 5 }, { winRule: 'custom', customRows: 1 }]
    let wins = 0
    for (let i = 0; i < 600; i++) {
      const s = { ...DEFAULT_SETTINGS, ...rules[i % 5] } as typeof DEFAULT_SETTINGS
      const { rows: [x] } = await admin.query(`with q as materialized (select loto.new_grid() g, array(select n::smallint from generate_series(1,60) n order by random() limit $2) c)
        select g, c, loto.is_win(g, c, $1) w, loto.win_index(g, c, $1) k from q`, [JSON.stringify(s), 25 + (i % 34)])
      expect(x.w).toBe(isWin(x.g, x.c, s)); expect(x.k).toBe(winIndex(x.g, x.c, s)); if (x.w) wins++
    }
    expect(wins).toBeGreaterThan(50); expect(wins).toBeLessThan(550)
  })
})

describe('phòng chơi', () => {
  it('tạo, vào bằng mã viết kiểu nào cũng được, sẵn sàng, bắt đầu', async () => {
    const [a, b] = await users(2), r = await room(a), p = { p_room: r.room.id }
    expect(r.room.code).toMatch(/^[A-Z]+-\d{4}$/); expect(r.session.status).toBe('waiting')
    await expect(a.rpc('start_game', p)).rejects.toThrow('NEED_TWO_PLAYERS')
    const j = await b.rpc('join_room', { p_code: ` ${r.room.code.toLowerCase().replace('-', ' ')} `, p_display_name: 'Chủ phòng', p_cards: 1 })
    expect(j.players.map((x) => x.name)).toEqual(['Chủ phòng', 'Chủ phòng 2']); expect(j.cards).toHaveLength(1)
    await expect(a.rpc('start_game', p)).rejects.toThrow('NOT_READY')
    expect((await b.rpc('set_ready', { ...p, p_ready: true })).session.status).toBe('ready')
    expect((await a.rpc('start_game', p)).session.status).toBe('playing')
    await expect(b.rpc('reroll_cards', p)).rejects.toThrow('BAD_STATUS')
  })
  it('mã sai, phòng đầy, bị loại, phòng đóng', async () => {
    const [a, b, c] = await users(3), r = await room(a, { maxPlayers: 2 }), p = { p_room: r.room.id }, j = { p_code: r.room.code, p_display_name: 'X' }
    await expect(b.rpc('join_room', { ...j, p_code: 'SAI-0000' })).rejects.toThrow('ROOM_NOT_FOUND')
    await expect(b.rpc('join_room', { ...j, p_display_name: '  ' })).rejects.toThrow('NAME_REQUIRED')
    const s = await b.rpc('join_room', j)
    await expect(c.rpc('join_room', j)).rejects.toThrow('ROOM_FULL')
    await expect(b.rpc('kick_player', { ...p, p_player: s.players[0].id })).rejects.toThrow('NOT_HOST')
    expect((await a.rpc('kick_player', { ...p, p_player: s.me.playerId })).players).toHaveLength(1)
    await expect(b.rpc('join_room', j)).rejects.toThrow('KICKED'); await expect(b.rpc('tick', p)).rejects.toThrow('KICKED')
    await a.rpc('leave_room', p)
    await expect(c.rpc('join_room', j)).rejects.toThrow('ROOM_CLOSED')
  })
  it('cài đặt bẩn bị ép về khoảng hợp lệ', async () => {
    const [a] = await users(1), r = await room(a, { maxPlayers: 9999, cardsPerPlayer: -3, winRule: 'drop table', customRows: 'x', restSeconds: 'a', hack: 1 })
    expect(r.room.settings).toMatchObject({ maxPlayers: 50, cardsPerPlayer: 1, winRule: 'one_row', customRows: 4, restSeconds: 3 }); expect(r.room.settings).not.toHaveProperty('hack')
  })
})

describe('gọi số', () => {
  it('20 yêu cầu gọi đồng thời chỉ ra một số', async () => {
    const { us, p, id } = await setup(4, { mcMode: 'host' }); await us[0].rpc('start_game', p)
    const same = new pg.Pool({ connectionString: url, max: 20 })
    const tries = await Promise.allSettled(Array.from({ length: 20 }, async () => {
      const c = await same.connect()
      try { await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: us[0].id })])
        await c.query('select public.draw_next($1, 0)', [id]); await c.query('commit') } catch (e) { await c.query('rollback'); throw e } finally { c.release() }
    }))
    await same.end()
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1)
    const seen = await Promise.all(us.map((u) => u.rpc('get_room_state', p)))
    expect(new Set(seen.map((s) => JSON.stringify(s.session.called))).size).toBe(1); expect(seen[0].session.called).toHaveLength(1)
  })
  it('gọi tự động: chưa tới giờ không ra số, tới giờ 25 lượt cùng hỏi cũng chỉ ra một số', async () => {
    const { us, p, id } = await setup(5); await us[0].rpc('start_game', p)
    expect((await us[1].rpc('tick', p)).session.called).toHaveLength(0)
    for (let k = 1; k <= 5; k++) {
      await admin.query(`update public.game_sessions set next_draw_at = now() - interval '1 second' where room_id = $1`, [id])
      await Promise.all(Array.from({ length: 5 }, () => us.map((u) => u.rpc('tick', p))).flat())
      const c = (await us[0].rpc('get_room_state', p)).session.called
      expect(c).toHaveLength(k); expect(new Set(c).size).toBe(k)
    }
    await expect(us[0].rpc('draw_next', { ...p, p_after: 5 })).rejects.toThrow('AUTO_DRAW')
  })
  it('tạm dừng, tiếp tục, kết thúc; người không phải chủ phòng không điều khiển được', async () => {
    const { us: [a, b], p } = await setup(2, { mcMode: 'host' }); await a.rpc('start_game', p)
    for (const f of ['pause_game', 'end_game', 'new_round']) await expect(b.rpc(f, p)).rejects.toThrow('NOT_HOST')
    await expect(b.rpc('draw_next', { ...p, p_after: 0 })).rejects.toThrow('NOT_HOST')
    await a.rpc('pause_game', p); await expect(a.rpc('draw_next', { ...p, p_after: 0 })).rejects.toThrow('BAD_STATUS')
    await a.rpc('resume_game', p); await a.rpc('draw_next', { ...p, p_after: 0 })
    expect((await a.rpc('end_game', p)).session.status).toBe('cancelled')
    await expect(a.rpc('draw_next', { ...p, p_after: 1 })).rejects.toThrow('BAD_STATUS')
    const n = await a.rpc('new_round', p)
    expect(n.session).toMatchObject({ status: 'waiting', round: 2, called: [] }); expect(n.winners).toEqual([])
  })
  it('gọi nhiều số, không trùng, đánh dấu tự động có người thắng hợp lệ', async () => {
    const { us: [a], p } = await setup(3, { mcMode: 'host', markMode: 'auto', winRule: 'custom', customRows: 8 }); let s = await a.rpc('start_game', p)
    while (s.session.status === 'playing') s = await a.rpc('draw_next', { ...p, p_after: s.session.called.length })
    expect(s.session.status).toBe('finished'); expect(new Set(s.session.called).size).toBe(s.session.called.length); expect(s.winners.length).toBeGreaterThan(0)
    for (const w of s.winners) expect(winIndex(w.grid, s.session.called, s.session.settings)).toBe(s.session.called.length)
    expect((await a.rpc('room_history', p)) as unknown as unknown[]).toHaveLength(1)
  })
})

describe('báo lô tô', () => {
  it('chưa đủ, chưa đánh dấu, đủ; hai người cùng thắng; không gọi thêm số lúc chờ', async () => {
    const { us: [a, b, c], p, id } = await setup(3, { mcMode: 'host', cardsPerPlayer: 1 }); const sa = await a.rpc('start_game', p), sb = await b.rpc('get_room_state', p)
    const na = row(sa, 0), nb = row(sb, 1), union = [...new Set([...na, ...nb])]
    await expect(a.rpc('claim_loto', p)).rejects.toThrow('NOT_YET')
    await expect(a.rpc('set_mark', { p_card: sa.cards[0].id, p_number: na[0], p_on: true })).rejects.toThrow('NOT_CALLED')
    await force(id, union)
    await expect(a.rpc('claim_loto', p)).rejects.toThrow('NOT_MARKED')
    await expect(b.rpc('set_mark', { p_card: sa.cards[0].id, p_number: na[0], p_on: true })).rejects.toThrow('CARD_NOT_FOUND')
    await expect(a.rpc('set_mark', { p_card: sa.cards[0].id, p_number: 61, p_on: true })).rejects.toThrow('NOT_ON_CARD')
    for (const n of na) await a.rpc('set_mark', { p_card: sa.cards[0].id, p_number: n, p_on: true })
    for (const n of nb) await b.rpc('set_mark', { p_card: sb.cards[0].id, p_number: n, p_on: true })
    const w = await a.rpc('claim_loto', p)
    expect(w.session.status).toBe('playing'); expect(w.session.claimUntil).toBeTruthy()
    await expect(a.rpc('draw_next', { ...p, p_after: union.length })).rejects.toThrow('CLAIM_OPEN')
    await expect(c.rpc('claim_loto', p)).rejects.toThrow(/NOT_/)
    expect((await b.rpc('claim_loto', p)).winners.map((x) => x.name)).toEqual(expect.arrayContaining(['Chủ phòng', 'Khách 1']))
    await admin.query(`update public.game_sessions set claim_until = now() - interval '1 second' where room_id = $1`, [id])
    const end = await c.rpc('tick', p); expect(end.session.status).toBe('finished'); expect(end.winners).toHaveLength(2)
    await expect(a.rpc('set_mark', { p_card: sa.cards[0].id, p_number: na[0], p_on: false })).rejects.toThrow('BAD_STATUS')
  })
})

describe('vé và máy chơi', () => {
  const grids = async (id: string) => (await admin.query('select card_data g from public.player_cards c join public.game_sessions s on s.id = c.session_id where s.room_id = $1', [id])).rows.map((r) => r.g)
  it('không quá 50 vé, mỗi người tự chọn số vé, 50 vé không trùng hàng nào', async () => {
    const { us: [a, b], p, r, id } = await setup(2, { cardsPerPlayer: 10 }), more = await users(4), j = { p_code: r.room.code }
    await a.rpc('reroll_cards', { ...p, p_cards: 10 }); await b.rpc('reroll_cards', { ...p, p_cards: 10 })
    for (const [i, u] of more.slice(0, 3).entries()) expect((await u.rpc('join_room', { ...j, p_display_name: `K${i}`, p_cards: i === 2 ? 99 : 10 })).cards).toHaveLength(10)
    await expect(more[3].rpc('join_room', { ...j, p_display_name: 'Thừa' })).rejects.toThrow('NO_CARDS_LEFT'); await expect(a.rpc('add_bot', p)).rejects.toThrow('NO_CARDS_LEFT')
    await b.rpc('reroll_cards', { ...p, p_cards: 1 }); expect((await more[3].rpc('join_room', { ...j, p_display_name: 'Thừa', p_cards: 10 })).cards).toHaveLength(9)
    const g = await grids(id); expect(g).toHaveLength(50); g.forEach((x, i) => g.slice(i + 1).forEach((y) => expect(sharesRow(x, y)).toBe(false)))
    await expect(a.rpc('update_room', { ...p, p_name: 'x', p_settings: { ...r.room.settings, allowChoose: false } })).rejects.toThrow('TOO_MANY_CARDS')
  })
  it('thêm và bớt máy; một người với một máy chơi được; máy tự báo, người cùng báo được', async () => {
    const [a, b] = await users(2), r = await room(a, { mcMode: 'host', cardsPerPlayer: 1 }), p = { p_room: r.room.id }
    let s = await a.rpc('add_bot', p); s = await a.rpc('add_bot', p); expect(s.players.filter((x) => x.bot).map((x) => x.name)).toEqual(['Máy Tí', 'Máy Sửu']); expect(s.players.map((x) => x.cards?.length ?? 0)).toEqual([0, 1, 1])
    s = await a.rpc('kick_player', { ...p, p_player: s.players[1].id }); expect(s.players).toHaveLength(2); expect(s.session.status).toBe('ready'); s = await a.rpc('add_bot', p); expect(s.players.at(-1)!.name).toBe('Máy Tí')
    await b.rpc('join_room', { p_code: r.room.code, p_display_name: 'B' }); await expect(b.rpc('add_bot', p)).rejects.toThrow('NOT_HOST'); await b.rpc('leave_room', p)
    s = await a.rpc('start_game', p); const bot = (await admin.query('select c.card_data g from player_cards c join room_players x on x.id = c.player_id where x.room_id = $1 and x.is_bot and x.left_at is null limit 1', [r.room.id])).rows[0].g as (number | null)[][]
    // Vé người chơi giống vé máy, đã gọi mọi số trừ một số: số cuối cùng làm cả hai cùng đủ
    await admin.query('update player_cards set card_data = $1 where id = $2', [JSON.stringify(bot), s.cards[0].id]); const rows = bot.map((x) => x.filter((n): n is number => n !== null)), keep = rows.map((x) => x[0]), called = rows.flat().filter((n) => !keep.includes(n)); await force(r.room.id, called)
    s = await a.rpc('draw_next', { ...p, p_after: called.length }); expect(s.winners.length).toBeGreaterThan(0); expect(s.session.status).toBe('playing'); expect(s.session.claimUntil).toBeTruthy(); expect(s.winners.every((w) => w.name.startsWith('Máy'))).toBe(true)
    const done = rows.find((x) => x[0] === s.session.called.at(-1))!; for (const n of done) await a.rpc('set_mark', { p_card: s.cards[0].id, p_number: n, p_on: true })
    s = await a.rpc('claim_loto', p); expect(s.session.status).toBe('finished'); expect(s.winners.map((w) => w.name)).toContain('Chủ phòng')
    s = await a.rpc('new_round', p); expect(s.session.status).toBe('waiting'); expect(s.players.filter((x) => x.bot && x.ready)).toHaveLength(2)
    await a.rpc('leave_room', p); expect((await admin.query('select status from rooms where id = $1', [r.room.id])).rows[0].status).toBe('closed')
  })
})

describe('mất kết nối, thoát, vào muộn', () => {
  it('vào muộn thấy trạng thái hiện tại, ván sau mới có thẻ; thoát rồi vào lại giữ nguyên thẻ và dấu', async () => {
    const { us: [a, b], p, r, id } = await setup(2, { mcMode: 'host' }); const s = await a.rpc('start_game', p), sb = await b.rpc('get_room_state', p)
    await force(id, row(sb, 0)); await b.rpc('set_mark', { p_card: sb.cards[0].id, p_number: row(sb, 0)[0], p_on: true })
    const [late] = await users(1), l = await late.rpc('join_room', { p_code: r.room.code, p_display_name: 'Muộn' })
    expect(l.session.called).toEqual(row(sb, 0)); expect(l.cards).toEqual([])
    await b.rpc('leave_room', p); await expect(b.rpc('tick', p)).rejects.toThrow('NOT_MEMBER')
    const back = await b.rpc('join_room', { p_code: r.room.code, p_display_name: 'Khách 1' })
    expect(back.cards.map((c) => c.grid)).toEqual(sb.cards.map((c) => c.grid)); expect(back.cards[0].marks).toEqual([row(sb, 0)[0]])
    expect(s.session.id).toBe(back.session.id)
    await a.rpc('end_game', p); await a.rpc('new_round', p); expect((await late.rpc('get_room_state', p)).cards).toHaveLength(2)
  })
  it('chủ phòng thoát hoặc mất mạng: quyền chuyển cho người khác', async () => {
    const { us: [a, b, c], p, id } = await setup(3, { mcMode: 'host' }); await a.rpc('start_game', p)
    await a.rpc('leave_room', p); const s = await b.rpc('tick', p); expect(s.me.isHost).toBe(true)
    await b.rpc('draw_next', { ...p, p_after: 0 })
    expect((await c.rpc('tick', p)).me.isHost).toBe(false)
    await admin.query(`update public.room_players set last_seen_at = now() - interval '60 seconds' where room_id = $1 and user_id = $2`, [id, b.id])
    expect((await c.rpc('tick', p)).me.isHost).toBe(true); expect((await b.rpc('tick', p)).me.isHost).toBe(false)
  })
  it('ván tự động vẫn chạy khi chủ phòng tắt máy', async () => {
    const { us: [a, , c], p, id } = await setup(3); await a.rpc('start_game', p); await a.db.end(); all.splice(all.indexOf(a.db), 1)
    await admin.query(`update public.game_sessions set next_draw_at = now() where room_id = $1`, [id])
    expect((await c.rpc('tick', p)).session.called).toHaveLength(1)
  })
})

describe('bảo mật', () => {
  it('không ghi thẳng được vào bảng nào, không gọi được hàm nội bộ', async () => {
    const { us: [a, b], p, id } = await setup(2, { mcMode: 'host' }), s = await a.rpc('start_game', p)
    for (const q of [`update public.game_sessions set called_numbers = '{1}'`, `insert into public.winners select * from public.winners`, `update public.rooms set host_id = '${b.id}'`,
      `delete from public.room_players`, `update public.player_cards set card_data = '[]'`, `insert into public.player_marks (card_id, number) values ('${s.cards[0].id}', 1)`,
      `select loto.do_draw(g) from public.game_sessions g`, `select loto.finish('${s.session.id}')`, `select loto.snapshot('${id}')`]) await expect(b.db.query(q), q).rejects.toThrow(/permission denied/)
  })
  it('RLS: chỉ thấy thẻ của mình, người ngoài không thấy gì; anon bị chặn', async () => {
    const { us: [, b], p } = await setup(2), [x] = await users(1), anon = await User.make('anon')
    expect((await b.db.query('select * from public.player_cards')).rowCount).toBe(2); expect((await b.db.query('select * from public.room_players')).rowCount).toBe(2)
    for (const t of ['rooms', 'room_players', 'game_sessions', 'player_cards', 'player_marks', 'winners']) {
      expect((await x.db.query(`select * from public.${t}`)).rowCount).toBe(0); await expect(anon.db.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/)
    }
    await expect(x.rpc('get_room_state', p)).rejects.toThrow('NOT_MEMBER'); await expect(anon.rpc('tick', p)).rejects.toThrow(/permission denied/)
  })
  it('ảnh chụp trạng thái không lộ thẻ người khác', async () => {
    const { us: [a, b], p } = await setup(2), sb = await b.rpc('get_room_state', p)
    expect(JSON.stringify(await a.rpc('get_room_state', p))).not.toContain(sb.cards[0].id)
  })
})
