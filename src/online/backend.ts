/** Lớp nối Supabase. Phần còn lại của game chỉ biết interface này, nên đổi nhà cung cấp chỉ cần viết lại tệp này. */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { GameSettings } from '../engine/types'
import type { RoundRecord, Snapshot } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const onlineConfigured = !!(url && key)

const MESSAGES: Record<string, string> = {
  NAME_REQUIRED: 'Nhập tên hiển thị trước đã.', ROOM_NAME_REQUIRED: 'Đặt tên cho phòng trước đã.',
  ROOM_NOT_FOUND: 'Không có phòng nào mang mã này. Kiểm tra lại mã giúp mình.', ROOM_FULL: 'Phòng đã đủ người.', NO_CARDS_LEFT: 'Phòng đã đủ 50 vé, không chia thêm được.', TOO_MANY_CARDS: 'Như vậy là quá 50 vé một phòng. Giảm số vé mỗi người hoặc bớt người chơi.',
  ROOM_CLOSED: 'Phòng này đã đóng.', KICKED: 'Chủ phòng đã mời bạn ra khỏi phòng này.', NOT_MEMBER: 'Bạn không còn ở trong phòng này.',
  NOT_HOST: 'Chỉ chủ phòng mới làm được việc này.', BAD_STATUS: 'Ván chơi vừa đổi trạng thái, thao tác này không còn dùng được.',
  NEED_TWO_PLAYERS: 'Cần ít nhất 2 người để bắt đầu.', NOT_READY: 'Vẫn còn người chưa sẵn sàng.',
  CLAIM_OPEN: 'Đang chờ mọi người kinh, chưa gọi thêm số.', ALREADY_DRAWN: 'Số này đã được gọi rồi.', AUTO_DRAW: 'Phòng đang để MC tự gọi số.',
  NOT_CALLED: 'Số này chưa được gọi.', NOT_ON_CARD: 'Số này không có trên vé.', NOT_MARKED: 'Vé đã đủ số nhưng bạn chưa đánh dấu hết. Dò lại nhé!',
  NOT_YET: 'Vé chưa đủ điều kiện thắng.', TOO_MANY_ROOMS: 'Bạn tạo quá nhiều phòng trong một giờ. Chờ một lát rồi thử lại.',
  PLAYER_NOT_FOUND: 'Người này không còn trong phòng.', AUTO_MARK: 'Phòng đang để máy tự đánh dấu.', CARD_NOT_FOUND: 'Không tìm thấy vé này.',
  NOT_SIGNED_IN: 'Phiên đăng nhập đã hết. Tải lại trang giúp mình.', NO_NUMBERS_LEFT: 'Đã gọi hết 60 số.',
  TOO_MANY_SIGNINS: 'Mạng này vừa có quá nhiều người mới vào game. Chờ ít phút hoặc chuyển sang 4G rồi thử lại.',
  TABLE_NOT_FOUND: 'Không tìm thấy bàn chơi này.', TABLE_CLOSED: 'Bàn chơi đã đóng.', NOT_YOUR_TURN: 'Chưa tới lượt bạn.', NOT_IN_HAND: 'Bạn đang chờ ván sau.',
  NEED_MORE_PLAYERS: 'Cần thêm người hoặc máy để bắt đầu.', BAD_COMBO: 'Bộ bài này không hợp lệ.', TOO_LOW: 'Bộ này không chặn được bài trên bàn.',
  MUST_LEAD_LOWEST: 'Ván đầu phải đánh lá nhỏ nhất của bạn.', MUST_LEAD: 'Bạn đang dẫn bài, phải đánh.', OVER: 'Ván đã kết thúc.', SERVER_ERROR: 'Máy chủ trò chơi gặp lỗi, thử lại giúp mình.',
  UNKNOWN_GAME: 'Trò này chưa có trên máy chủ.', BAD_ACTION: 'Thao tác không hợp lệ.', NOT_SIGNED_IN_GAME: 'Phiên đăng nhập đã hết.',
  ANON_OFF: 'Máy chủ chưa bật đăng nhập ẩn danh (Supabase: Authentication, Sign In / Providers, Allow anonymous sign-ins).',
  MAX_5: 'Đã đủ 5 lá, không rút thêm được. Bấm Dằn nhé.', QUAC: 'Đã đủ hoặc quá 21 nút, không rút thêm được.',
  NEED_15: 'Nhà cái phải đủ 15 nút mới được dằn hoặc xét bài.',
  NEED_16: 'Chưa đủ 16 nút, phải rút thêm.', NOT_ENOUGH_XU: 'Bạn không đủ xu cho mức cược này.', ROLL_FIRST: 'Gieo xúc xắc trước đã.',
  HOST_GONE: 'Chủ bàn đã đóng bàn.', NO_HOST: 'Không tìm thấy bàn, hoặc chủ bàn đang mất kết nối. Kiểm tra lại mã bàn.',
  NEED_DOI: 'Bạn chưa hò "Đợi" nên chưa được kinh. Luật phòng: còn thiếu một số là phải bấm Hò: Đợi trước, ra số đó rồi mới được kinh.',
  TET_SOON: 'Bàn online cho trò Tết đang được lắp trên máy chủ, mở trong ít hôm nữa. Bây giờ bạn chơi với máy hoặc chơi chung một máy nhé.',
  USERNAME_TAKEN: 'Tên đăng nhập này đã có người dùng. Chọn tên khác nhé.', BAD_USERNAME: 'Tên đăng nhập cần từ 3 đến 20 ký tự.',
  BAD_LOGIN: 'Sai tên đăng nhập hoặc mật khẩu.', SHORT_PASSWORD: 'Mật khẩu cần ít nhất 6 ký tự.', PASSWORD_MISMATCH: 'Hai lần nhập mật khẩu chưa giống nhau.',
  CONFIRM_ON: 'Máy chủ đang bắt xác nhận email nên chưa tạo được tài khoản. Chủ web cần tắt "Confirm email" trong Supabase.',
  NO_PROFILE: 'Chưa tìm thấy tài khoản này.', BAD_NAME: 'Tên hiển thị cần từ 1 đến 24 ký tự.',
  NOT_CONFIGURED: 'Bản này chưa nối máy chủ online.', NETWORK: 'Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.',
}
export class OnlineError extends Error { code: string; constructor(code: string) { super(MESSAGES[code] ?? `Máy chủ báo lỗi: ${code}`); this.code = code } }
export const errorText = (code: string) => MESSAGES[code] ?? code

let base: Promise<SupabaseClient> | null = null
/** Client chưa đăng nhập gì cả (dùng cho đăng ký, đăng nhập tài khoản). */
export function rawClient(): Promise<SupabaseClient> {
  if (!onlineConfigured) return Promise.reject(new OnlineError('NOT_CONFIGURED'))
  base ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, key!, { auth: { storageKey: 'loto-auth' } }))
  return base
}
let client: Promise<SupabaseClient> | null = null
/** Client đã có phiên: tài khoản nếu đã đăng nhập, không thì khách ẩn danh. */
export function connect(): Promise<SupabaseClient> {
  client ??= (async () => {
    const c = await rawClient()
    const { data } = await c.auth.getSession()
    if (!data.session) {
      const { error } = await c.auth.signInAnonymously()
      if (error) throw new OnlineError(/anonymous/i.test(error.message) ? 'ANON_OFF' : error.status === 429 ? 'TOO_MANY_SIGNINS' : error.status ? error.message : 'NETWORK')
    }
    return c
  })()
  client.catch(() => { client = null })
  return client
}
/** Sau khi đổi tài khoản: lần gọi sau sẽ kiểm tra lại phiên. */
export const resetSession = () => { client = null }

export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const c = await connect()
  const { data, error, status } = await c.rpc(fn, args)
  if (error) throw new OnlineError(error.code === 'PGRST202' && fn.endsWith('_table') ? 'TET_SOON' : error.message in MESSAGES ? error.message : status === 0 || /fetch|network/i.test(error.message) ? 'NETWORK' : error.message)
  return data as T
}

const roomFn = (fn: string) => (p_room: string) => rpc<Snapshot>(fn, { p_room })
export const backend = {
  create: (name: string, me: string, settings: GameSettings) => rpc<Snapshot>('create_room', { p_name: name, p_display_name: me, p_settings: settings }),
  join: (code: string, me: string, cards: number | null) => rpc<Snapshot>('join_room', { p_code: code, p_display_name: me, p_cards: cards }),
  leave: (p_room: string) => rpc<null>('leave_room', { p_room }),
  kick: (p_room: string, p_player: string) => rpc<Snapshot>('kick_player', { p_room, p_player }),
  addBot: (p_room: string) => rpc<Snapshot>('add_bot', { p_room }),
  ready: (p_room: string, p_ready: boolean) => rpc<Snapshot>('set_ready', { p_room, p_ready }),
  reroll: (p_room: string, p_cards: number | null) => rpc<Snapshot>('reroll_cards', { p_room, p_cards }),
  update: (p_room: string, p_name: string, p_settings: GameSettings) => rpc<Snapshot>('update_room', { p_room, p_name, p_settings }),
  start: (p_room: string, p_force: boolean) => rpc<Snapshot>('start_game', { p_room, p_force }),
  draw: (p_room: string, p_after: number) => rpc<Snapshot>('draw_next', { p_room, p_after }),
  mark: (p_card: string, p_number: number, p_on: boolean) => rpc<null>('set_mark', { p_card, p_number, p_on }),
  history: (p_room: string) => rpc<RoundRecord[]>('room_history', { p_room }),
  tick: roomFn('tick'), state: roomFn('get_room_state'), pause: roomFn('pause_game'), resume: roomFn('resume_game'),
  end: roomFn('end_game'), newRound: roomFn('new_round'), claim: roomFn('claim_loto'), doi: (p_room: string) => rpc<null>('announce_doi', { p_room }),
  /** Báo mỗi khi phòng thay đổi; onLive cho biết kênh thời gian thực đang sống hay không. */
  watch(roomId: string, onChange: (version: number) => void, onLive: (live: boolean) => void): () => void {
    let stop = () => {}, dead = false
    connect().then((c) => {
      if (dead) return
      const ch = c.channel(`room-${roomId}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, (p) => onChange(Number((p.new as { version?: number }).version ?? 0)))
        .subscribe((s) => onLive(s === 'SUBSCRIBED'))
      stop = () => { void c.removeChannel(ch) }
    }).catch(() => onLive(false))
    return () => { dead = true; stop() }
  },
}

/** Gọi máy chủ trò chơi (Edge Function "games"). Trả về ảnh chụp bàn, hoặc null nếu chưa có gì đổi. */
export async function callGames<T>(body: Record<string, unknown>): Promise<T | null> {
  const c = await connect(), { data } = await c.auth.getSession()
  let r: Response
  try {
    r = await fetch(`${url}/functions/v1/games`, { method: 'POST', headers: { apikey: key!, authorization: `Bearer ${data.session?.access_token ?? key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch { throw new OnlineError('NETWORK') }
  const out = await r.json().catch(() => ({ error: 'SERVER_ERROR' }))
  if (r.status === 404 && !out.error) throw new OnlineError('TET_SOON')
  if (!r.ok) throw new OnlineError(out.error ?? 'SERVER_ERROR')
  return out as T | null
}
export function watchTable(id: string, onChange: (version: number) => void, onLive: (live: boolean) => void): () => void {
  let stop = () => {}, dead = false
  connect().then((c) => {
    if (dead) return
    const ch = c.channel(`table-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_tables', filter: `id=eq.${id}` }, (p) => onChange(Number((p.new as { version?: number }).version ?? 0)))
      .subscribe((st) => onLive(st === 'SUBSCRIBED'))
    stop = () => { void c.removeChannel(ch) }
  }).catch(() => onLive(false))
  return () => { dead = true; stop() }
}
