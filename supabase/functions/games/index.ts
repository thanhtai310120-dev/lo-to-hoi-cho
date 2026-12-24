// Điểm vào của Edge Function. Không cần khóa bí mật: dùng SUPABASE_DB_URL có sẵn trong môi trường của Supabase,
// và hỏi máy chủ đăng nhập xem người gọi là ai bằng chính token của họ.
import postgres from 'npm:postgres@3.4.5'
import { handle } from './handler.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 4, idle_timeout: 20 })
const AUTH = `${Deno.env.get('SUPABASE_URL')}/auth/v1/user`
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'BAD_ACTION' }, 405)
  const auth = req.headers.get('authorization') ?? '', apikey = req.headers.get('apikey') ?? ''
  const who = await fetch(AUTH, { headers: { authorization: auth, apikey } })
  if (!who.ok) return json({ error: 'NOT_SIGNED_IN' }, 401)
  const { id } = await who.json()
  try {
    return json(await handle(sql, id, await req.json()))
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code && /^[A-Z_]+$/.test(code)) return json({ error: code }, 400)
    console.error(e)
    return json({ error: 'SERVER_ERROR' }, 500)
  }
})
