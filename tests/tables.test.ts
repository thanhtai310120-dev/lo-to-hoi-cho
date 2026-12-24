/** Bàn chơi Tết trên Postgres thật, với máy chủ trò chơi (handler) chạy như trong Edge Function. Chạy scripts/testdb.sh trước. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import postgres from 'postgres'
import { handle } from '../supabase/functions/games/handler'

const url = process.env.TEST_DB ?? 'postgres://postgres@127.0.0.1:54329/loto'
const sql = postgres(url, { max: 10, onnotice: () => {} })
type Snap = { table: { id: string; code: string; status: string; dueAt: number | null }; me: { seatId: string; isHost: boolean }; seats: { id: string; name: string; bot: boolean; chips: number }[]; view: any }
class U {
  id = ''
  static async make() { const u = new U(); u.id = (await sql`insert into auth.users default values returning id`)[0].id; return u }
  async rpc(fn: string, args: Record<string, unknown>): Promise<Snap> {
    return sql.begin(async (tx) => {
      await tx`set local role authenticated`; await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: this.id })}, true)`
      const keys = Object.keys(args)
      const r = await tx.unsafe(`select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as v`, keys.map((k) => (typeof args[k] === 'object' && args[k] !== null ? JSON.stringify(args[k]) : args[k])) as never[])
      return r[0].v
    }) as Promise<Snap>
  }
  game(body: Record<string, unknown>, now?: number) { return handle(sql, this.id, body, now) }
}
const table = async (game = 'tienlen', settings = {}) => { const a = await U.make(); const s = await a.rpc('create_table', { p_game: game, p_name: 'Bàn thử', p_display_name: 'Chủ bàn', p_settings: settings }); return { a, s, id: s.table.id } }
beforeAll(async () => { await sql`select 1` })
afterAll(() => sql.end())

describe('bàn chơi', () => {
  it('tạo, vào bằng mã, đầy bàn, thêm máy, mời ra', async () => {
    const { a, s, id } = await table(), us = await Promise.all([1, 2, 3, 4].map(() => U.make()))
    expect(s.table.code).toMatch(/^[A-Z]+-\d{4}$/)
    await us[0].rpc('join_table', { p_code: s.table.code.toLowerCase().replace('-', ' '), p_display_name: 'Chủ bàn' })
    await expect(us[0].rpc('add_table_bot', { p_table: id })).rejects.toThrow('NOT_HOST')
    const b = await a.rpc('add_table_bot', { p_table: id }); expect(b.seats.map((x) => x.name)).toEqual(['Chủ bàn', 'Chủ bàn 2', 'Máy Tí'])
    await us[1].rpc('join_table', { p_code: s.table.code, p_display_name: 'Ba' })
    await expect(us[2].rpc('join_table', { p_code: s.table.code, p_display_name: 'Bốn' })).rejects.toThrow('ROOM_FULL')
    const k = await a.rpc('kick_seat', { p_table: id, p_seat: b.seats[2].id }); expect(k.seats).toHaveLength(3)
    await expect(us[3].rpc('join_table', { p_code: 'SAI-0000', p_display_name: 'x' })).rejects.toThrow('ROOM_NOT_FOUND')
    await expect(us[3].rpc('table_snapshot', { p_table: id })).rejects.toThrow('NOT_MEMBER')
  })
  it('không ghi thẳng được vào bảng, không đọc được trạng thái giấu', async () => {
    const { a, id } = await table()
    await expect(sql.begin(async (tx) => { await tx`set local role authenticated`; await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: a.id })}, true)`; await tx`update public.game_tables set status = 'closed'` })).rejects.toThrow(/permission denied/)
    await expect(sql.begin(async (tx) => { await tx`set local role authenticated`; await tx`select state from loto.table_state` })).rejects.toThrow(/permission denied/)
    void id
  })
})

describe('máy chủ trò chơi: Tiến Lên', () => {
  it('chỉ chủ bàn bắt đầu, mỗi người chỉ thấy bài mình, đánh sai luật bị chặn', async () => {
    const { a, s, id } = await table(), b = await U.make()
    await b.rpc('join_table', { p_code: s.table.code, p_display_name: 'Bê' })
    await a.rpc('add_table_bot', { p_table: id })
    await expect(b.game({ action: 'start', tableId: id })).rejects.toThrow('NOT_HOST')
    await a.game({ action: 'start', tableId: id }, 1000)
    const va = (await a.rpc('table_snapshot', { p_table: id })).view, vb = (await b.rpc('table_snapshot', { p_table: id })).view
    expect(va.mine).toHaveLength(13); expect(vb.mine).toHaveLength(13); expect(va.mine.some((c: number) => vb.mine.includes(c))).toBe(false)
    expect(JSON.stringify(vb)).not.toContain('"hands":[')
    const turn = va.turn, who = va.seats[turn].id === va.seats.find((x: { name: string }) => x.name === 'Chủ bàn').id ? a : va.seats[turn].name === 'Bê' ? b : null
    const other = who === a ? b : a
    await expect(other.game({ action: 'act', tableId: id, move: { play: [0] } }, 1100)).rejects.toThrow(/NOT_YOUR_TURN|NOT_IN_HAND/)
  })
  it('một ván đủ: người hết giờ tự đi, máy tự đánh, ván kết thúc và ghi xu', async () => {
    const { a, id } = await table('tienlen', { turnSec: 10 })
    await a.rpc('add_table_bot', { p_table: id }); await a.rpc('add_table_bot', { p_table: id })
    let t = 1000; await a.game({ action: 'start', tableId: id }, t)
    for (let i = 0; i < 400; i++) {
      const snap = await a.rpc('table_snapshot', { p_table: id })
      if (snap.view.over) break
      t = Math.max(t + 1, snap.table.dueAt ?? t + 1); await a.game({ action: 'tick', tableId: id }, t)
    }
    const end = await a.rpc('table_snapshot', { p_table: id })
    expect(end.view.over).toBe(true); expect(end.table.dueAt).toBeNull()
    expect(end.seats.reduce((x, y) => x + y.chips, 0)).toBe(3000); expect(end.seats.some((x) => x.chips !== 1000)).toBe(true)
    // Ván sau: chủ bàn mở
    await a.game({ action: 'start', tableId: id }, t + 10); expect((await a.rpc('table_snapshot', { p_table: id })).view.hand).toBe(2)
  })
  it('hỏi tick sớm không làm gì; nhiều người tick cùng lúc không đi hai lần', async () => {
    const { a, s, id } = await table('tienlen'), b = await U.make()
    await b.rpc('join_table', { p_code: s.table.code, p_display_name: 'Bê' }); await a.rpc('add_table_bot', { p_table: id }); await a.rpc('add_table_bot', { p_table: id })
    await a.game({ action: 'start', tableId: id }, 1000)
    const v0 = (await a.rpc('table_snapshot', { p_table: id })).table.version
    await a.game({ action: 'tick', tableId: id }, 1001); expect((await a.rpc('table_snapshot', { p_table: id })).table.version).toBe(v0)
    const due = (await a.rpc('table_snapshot', { p_table: id })).table.dueAt!
    await Promise.all([a.game({ action: 'tick', tableId: id }, due + 5), b.game({ action: 'tick', tableId: id }, due + 5), a.game({ action: 'tick', tableId: id }, due + 5)])
    const st = (await sql`select state from loto.table_state where table_id = ${id}`)[0].state
    expect(st.log.filter((l: string) => /đánh|bỏ lượt/.test(l))).toHaveLength(1)
  })
  it('rời bàn giữa ván: máy chơi thay; quay lại thì lấy lại ghế', async () => {
    const { a, s, id } = await table(), b = await U.make()
    await b.rpc('join_table', { p_code: s.table.code, p_display_name: 'Bê' }); await a.game({ action: 'start', tableId: id }, 1000)
    await b.rpc('leave_table', { p_table: id })
    let st = (await sql`select state from loto.table_state where table_id = ${id}`)[0].state; expect(st.seats[1].bot).toBe(true)
    await b.rpc('join_table', { p_code: s.table.code, p_display_name: 'Bê' })
    st = (await sql`select state from loto.table_state where table_id = ${id}`)[0].state; expect(st.seats[1].bot).toBe(false)
    expect((await b.rpc('table_snapshot', { p_table: id })).view.mine).toHaveLength(13)
    await a.rpc('leave_table', { p_table: id }); expect((await b.rpc('table_snapshot', { p_table: id })).me.isHost).toBe(true)
  })
})
