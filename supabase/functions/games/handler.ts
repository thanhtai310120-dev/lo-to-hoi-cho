/**
 * Máy chủ trò chơi Tết. Chạy trong Supabase Edge Function (Deno), kết nối thẳng Postgres.
 * Mọi nước đi đều qua đây: khóa dòng bàn chơi, chạy luật (cùng mã với trình duyệt), lưu trạng thái và phần nhìn của từng ghế.
 */
import { engineOf } from '../../../src/games/registry'
import { advance, nextDue } from '../../../src/games/core/run'
import { cryptoRng } from '../../../src/games/core/rng'
import { Illegal, type BaseState, type Seat } from '../../../src/games/core/types'

// deno-lint-ignore no-explicit-any
type Sql = any
interface SeatRow { id: string; user_id: string | null; is_bot: boolean; name: string; seat_no: number; chips: number }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function handle(sql: Sql, uid: string, body: Record<string, unknown>, now = Date.now()) {
  const tableId = String(body.tableId ?? ''), action = String(body.action ?? '')
  if (!UUID.test(tableId)) throw new Illegal('TABLE_NOT_FOUND')
  return await sql.begin(async (tx: Sql) => {
    const [t] = await tx`select * from public.game_tables where id = ${tableId} for update`
    if (!t) throw new Illegal('TABLE_NOT_FOUND')
    if (t.status === 'closed') throw new Illegal('TABLE_CLOSED')
    const E = engineOf(t.game)
    if (!E) throw new Illegal('UNKNOWN_GAME')
    const rows: SeatRow[] = await tx`select id, user_id, is_bot, name, seat_no, chips from public.table_seats where table_id = ${tableId} and left_at is null order by seat_no`
    const me = rows.find((r) => r.user_id === uid)
    if (!me) throw new Illegal('NOT_MEMBER')
    const isHost = t.host_id === uid
    const [st] = await tx`select state from loto.table_state where table_id = ${tableId}`
    let s: BaseState | null = st?.state ?? null
    const settings = E.clean(t.settings ?? {})
    const fresh = (): Seat[] => rows.map((r) => ({ id: r.id, name: r.name, bot: r.is_bot, chips: r.chips }))

    switch (action) {
      case 'start': {
        if (!isHost) throw new Illegal('NOT_HOST')
        if (s && !s.over) throw new Illegal('BAD_STATUS')
        if (rows.length < E.min) throw new Illegal('NEED_MORE_PLAYERS')
        s = E.start(fresh(), settings, s && s.game === t.game ? s : null, now, cryptoRng)
        break
      }
      case 'act': {
        if (!s || s.over) throw new Illegal('BAD_STATUS')
        s = advance(E, s, fresh, settings, now, cryptoRng) // bắt kịp hạn đã qua trước khi xét nước đi
        const seat = s.seats.findIndex((x) => x.id === me.id)
        if (seat < 0) throw new Illegal('NOT_IN_HAND')
        s = E.act(s, seat, body.move, now, cryptoRng)
        break
      }
      case 'tick': {
        const due = s && nextDue(E, s)
        if (!s || due === null || due > now) return null // chưa tới hạn: không ghi gì
        s = advance(E, s, fresh, settings, now, cryptoRng)
        break
      }
      default: throw new Illegal('BAD_ACTION')
    }
    const snapshot = async () => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: uid })}, true)`
      return (await tx`select loto.table_snapshot(${tableId}) as v`)[0].v
    }
    if (!s) return snapshot()
    s = advance(E, s, fresh, settings, now, cryptoRng)

    // Ván xong: ghi xu về ghế ngồi (một lần mỗi ván).
    const settled = s as BaseState & { settledHand?: number }
    if (s.over && settled.settledHand !== s.hand) {
      for (let i = 0; i < s.seats.length; i++) await tx`update public.table_seats set chips = ${s.chips[i]} where id = ${s.seats[i].id}`
      s = { ...s, settledHand: s.hand } as BaseState
    }
    const due = nextDue(E, s)
    await tx`insert into loto.table_state (table_id, state) values (${tableId}, ${tx.json(s)})
             on conflict (table_id) do update set state = excluded.state`
    const views: [string, unknown][] = [['public', E.view(s, null)], ...s.seats.map((x, i): [string, unknown] => [x.id, E.view(s!, i)])]
    for (const [key, v] of views) await tx`insert into loto.table_views (table_id, seat_key, view) values (${tableId}, ${key}, ${tx.json(v)})
             on conflict (table_id, seat_key) do update set view = excluded.view`
    await tx`update public.game_tables set status = 'playing', version = version + 1, updated_at = now(),
             due_at = ${due === null ? null : new Date(due).toISOString()} where id = ${tableId}`
    return snapshot()
  })
}
