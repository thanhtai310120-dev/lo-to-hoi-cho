/** Thử tải: 60 phòng, mỗi phòng 10 người, tất cả cùng gửi nhịp tim và tranh nhau gọi số. Cần scripts/testdb.sh. */
import pg from 'pg'
const pool = new pg.Pool({ connectionString: process.env.TEST_DB ?? 'postgres://postgres@127.0.0.1:54329/loto', max: 40 })
const as = async (id, sql, args) => { const c = await pool.connect(); try { await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id })]); const r = await c.query(sql, args); await c.query('commit'); return r.rows[0] } catch (e) { await c.query('rollback'); throw e } finally { c.release() } }
const S = { maxPlayers: 10, cardsPerPlayer: 1, winRule: 'custom', customRows: 9, markMode: 'auto', mcMode: 'ai' }, rooms = []
for (let r = 0; r < 60; r++) {
  const ids = (await pool.query('insert into auth.users select from generate_series(1, 10) returning id')).rows.map((x) => x.id)
  const { v } = await as(ids[0], `select create_room('Tải ${r}', 'P0', $1) v`, [JSON.stringify(S)])
  await Promise.all(ids.slice(1).map((id, i) => as(id, 'select join_room($1, $2)', [v.room.code, `P${i + 1}`]))); await as(ids[0], 'select start_game($1, true)', [v.room.id]); rooms.push({ id: v.room.id, ids })
}
const t = []; const t0 = performance.now()
for (let k = 0; k < 5; k++) { await pool.query(`update game_sessions set next_draw_at = now() where status = 'playing'`); await Promise.all(rooms.flatMap((r) => r.ids.map(async (id) => { const a = performance.now(); await as(id, 'select tick($1)', [r.id]); t.push(performance.now() - a) }))) }
const sec = (performance.now() - t0) / 1000; t.sort((a, b) => a - b)
const bad = (await pool.query(`select count(*) n from game_sessions g where room_id = any($1) and (cardinality(called_numbers) <> 5 or (select count(distinct x) from unnest(called_numbers) x) <> 5)`, [rooms.map((r) => r.id)])).rows[0].n
console.log(`600 người, ${t.length} lượt trong ${sec.toFixed(1)} giây (${Math.round(t.length / sec)}/giây), chờ p50 ${Math.round(t[t.length / 2])} ms, p95 ${Math.round(t[Math.floor(t.length * .95)])} ms, phòng gọi sai số lượt: ${bad}`); await pool.end()
