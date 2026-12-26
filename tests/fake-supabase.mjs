/**
 * Máy chủ thử cục bộ nói cùng giao thức với Supabase: auth ẩn danh, REST (PostgREST thật), Realtime postgres_changes (giả lập).
 * Cần: scripts/testdb.sh đã chạy và lệnh postgrest (biến POSTGREST). Chỉ dùng để kiểm thử.
 */
import http from 'node:http'
import { createHmac } from 'node:crypto'
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import pg from 'pg'
import { WebSocketServer } from 'ws'
import postgres from 'postgres'
const { handle } = await import(process.env.HANDLER ?? new URL('../supabase/functions/games/dist/handler.mjs', import.meta.url).href)
const gsql = postgres('postgres://postgres@127.0.0.1:54329/loto', { max: 8, onnotice: () => {} })

const DB_URL = () => 'postgres://postgres@127.0.0.1:54329/loto'
const SECRET = 'loto-test-secret-at-least-32-characters-long', DB = 'postgres://postgres@127.0.0.1:54329/loto'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (p) => { const b = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(p)}`; return `${b}.${createHmac('sha256', SECRET).update(b).digest('base64url')}` }
const conf = '/tmp/loto-postgrest.conf'
writeFileSync(conf, `db-uri="postgres://authenticator:test@127.0.0.1:54329/loto"\ndb-schemas="public"\ndb-anon-role="anon"\njwt-secret="${SECRET}"\nserver-port=54330\ndb-pool=20\nlog-level="crit"\n`)
const rest = spawn(process.env.POSTGREST ?? 'postgrest', [conf], { stdio: 'inherit' }); process.on('exit', () => rest.kill())

const db = new pg.Client(DB); await db.connect()
await db.query(`create or replace function public._notify() returns trigger language plpgsql as $$ begin perform pg_notify('rooms', json_build_object('id', new.id, 'version', new.version)::text); return new; end $$;
  drop trigger if exists _n on public.rooms; create trigger _n after update on public.rooms for each row execute function public._notify();
  drop trigger if exists _n on public.game_tables; create trigger _n after update on public.game_tables for each row execute function public._notify(); listen rooms`)
const accounts = new Map(); const stats = { rpc: {}, pushes: 0 }, subs = new Set(); let realtime = true

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
const server = http.createServer(async (q, r) => {
  if (q.method === 'OPTIONS') return r.writeHead(204, cors).end()
  const json = (o, s = 200) => r.writeHead(s, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(o))
  if (q.url.startsWith('/auth/v1/')) {
    let body = ''; for await (const c of q) body += c
    const b = body ? JSON.parse(body) : {}, exp = Math.floor(Date.now() / 1000) + 3600
    if (q.url.startsWith('/auth/v1/logout')) return r.writeHead(204, cors).end()
    let id, anon = true
    if (b.email) {
      anon = false
      const known = accounts.get(b.email)
      if (q.url.startsWith('/auth/v1/signup')) {
        if (known) return json({ code: 422, error_code: 'user_already_exists', msg: 'User already registered' }, 422)
        id = (await db.query('insert into auth.users default values returning id')).rows[0].id; accounts.set(b.email, { id, password: b.password })
      } else {
        if (!known || known.password !== b.password) return json({ error: 'invalid_grant', error_code: 'invalid_credentials', error_description: 'Invalid login credentials' }, 400)
        id = known.id
      }
    } else id = (await db.query('insert into auth.users default values returning id')).rows[0].id
    const user = { id, aud: 'authenticated', role: 'authenticated', email: b.email, is_anonymous: anon, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
    return json({ access_token: jwt({ sub: id, role: 'authenticated', aud: 'authenticated', is_anonymous: anon, exp }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'x', user })
  }
  if (q.url === '/functions/v1/games') {
    const tok = (q.headers.authorization ?? '').split(' ')[1] ?? '', sub = JSON.parse(Buffer.from(tok.split('.')[1] ?? 'e30', 'base64url').toString() || '{}').sub
    if (!sub) return json({ error: 'NOT_SIGNED_IN' }, 401)
    let body = ''; for await (const c of q) body += c
    try { stats.rpc.games = (stats.rpc.games ?? 0) + 1; return json(await handle(gsql, sub, JSON.parse(body))) }
    catch (e) { return /^[A-Z_]+$/.test(e.code ?? '') ? json({ error: e.code }, 400) : (console.error(e), json({ error: 'SERVER_ERROR' }, 500)) }
  }
  if (q.url === '/_stats') return json(stats)
  if (q.url === '/_realtime/off') { realtime = false; for (const s of subs) s.ws.terminate(); return json({}) }
  if (q.url === '/_realtime/on') { realtime = true; return json({}) }
  if (q.url.startsWith('/rest/v1/')) {
    const path = q.url.replace('/rest/v1', ''), fn = path.split('/').pop(); stats.rpc[fn] = (stats.rpc[fn] ?? 0) + 1
    const p = http.request({ host: '127.0.0.1', port: 54330, path, method: q.method, headers: q.headers }, (x) => { const h = { ...x.headers, ...cors }; r.writeHead(x.statusCode, h); x.pipe(r) })
    p.on('error', (e) => json({ message: String(e) }, 502)); return q.pipe(p)
  }
  json({ message: 'not found' }, 404)
})
const wss = new WebSocketServer({ noServer: true })
server.on('upgrade', (q, s, h) => { if (!realtime) return s.destroy(); wss.handleUpgrade(q, s, h, (ws) => {
  const v2 = q.url.includes('vsn=2'), send = (join_ref, ref, topic, event, payload) => ws.send(JSON.stringify(v2 ? [join_ref, ref, topic, event, payload] : { join_ref, ref, topic, event, payload }))
  ws.on('message', (m) => {
    let x
    if (typeof m !== 'string' && m[0] === 3) {
      // Tin broadcast dạng nhị phân của realtime-js mới: kind, độ dài join_ref, ref, topic, event, metadata, kiểu mã hóa, rồi các trường.
      const L = [m[1], m[2], m[3], m[4], m[5]], enc = m[6]; let o = 7
      const take = (n) => { const v = m.subarray(o, o + n).toString(); o += n; return v }
      const [jr0, ref0, topic0, ev0] = [take(L[0]), take(L[1]), take(L[2]), take(L[3])]; take(L[4])
      const body = m.subarray(o).toString()
      x = [jr0 || null, ref0 || null, topic0, 'broadcast', { type: 'broadcast', event: ev0, payload: enc === 1 ? JSON.parse(body) : body }]
    } else x = JSON.parse(m)
    const [jr, ref, topic, event, payload] = v2 ? x : [x.join_ref, x.ref, x.topic, x.event, x.payload]
    if (event === 'phx_join') {
      const ch = (payload.config?.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }))
      const sub = { ws, topic, jr, self: !!payload.config?.broadcast?.self, room: ch[0]?.filter?.split('eq.')[1], table: ch[0]?.table, push: (d) => send(jr, null, topic, 'postgres_changes', { ids: ch.map((c) => c.id), data: { type: 'UPDATE', schema: 'public', table: 'rooms', commit_timestamp: new Date().toISOString(), errors: null, columns: [{ name: 'id', type: 'uuid' }, { name: 'version', type: 'int8' }], record: d, old_record: { id: d.id } } }) }
      subs.add(sub); ws.on('close', () => subs.delete(sub))
      send(jr, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: ch } })
      send(jr, null, topic, 'system', { status: 'ok', channel: topic, extension: 'postgres_changes', message: 'Subscribed to PostgreSQL' })
    } else if (event === 'broadcast') {
      stats.broadcasts = (stats.broadcasts ?? 0) + 1
      for (const o of subs) if (o.topic === topic && (o.ws !== ws || o.self)) o.ws.send(JSON.stringify(v2 ? [o.jr, null, topic, 'broadcast', payload] : { join_ref: o.jr, ref: null, topic, event: 'broadcast', payload }))
      if (ref) send(jr, ref, topic, 'phx_reply', { status: 'ok', response: {} })
    } else if (event === 'phx_leave') {
      for (const o of [...subs]) if (o.ws === ws && o.topic === topic) subs.delete(o)
      send(jr, ref, topic, 'phx_reply', { status: 'ok', response: {} })
    } else send(jr, ref, topic, 'phx_reply', { status: 'ok', response: {} })
  })
}) })
db.on('notification', (n) => { const d = JSON.parse(n.payload); for (const s of subs) if (s.room === d.id) { stats.pushes++; s.push(d) } })
server.listen(54321, () => console.log('fake supabase ready'))
