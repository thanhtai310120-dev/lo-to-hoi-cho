/** Khung chung cho các trò chơi Tết. Mỗi trò là một Engine thuần: cùng một mã chạy trong trình duyệt (chơi với máy, chung một máy) và trên máy chủ (phòng online). */
export type GameId = 'tienlen' | 'xidach' | 'baicao' | 'baucua' | 'oanquan' | 'cangua'
export type Rng = (max: number) => number

export interface Seat { id: string; name: string; bot: boolean; chips: number }
export type Settings = Record<string, number | string | boolean>

/** Phần trạng thái trò nào cũng có. */
export interface BaseState {
  game: GameId
  hand: number
  seats: Seat[]
  /** Số xu của từng ghế, cập nhật khi ván kết thúc. */
  chips: number[]
  /** Lúc nào cần gọi tick (máy đánh, hết giờ, chuyển giai đoạn). null: chờ người chơi, không có hạn. */
  due: number | null
  /** Ván đã xong, đang hiện kết quả. */
  over: boolean
  /** Thay đổi xu của ván này, theo ghế. */
  delta: number[]
  /** Dòng thông báo cho cả bàn, mới nhất ở cuối. */
  log: string[]
  settings: Settings
}

export class Illegal extends Error {
  code: string
  constructor(code: string) { super(code); this.code = code }
}

export interface Engine<S extends BaseState = BaseState, M = unknown> {
  id: GameId
  name: string
  min: number
  max: number
  /** Ván xong tự mở ván mới (bầu cua, xì dách) hay chờ chủ bàn bấm. */
  autoNext: boolean
  /** Bài giấu: khi chơi chung một máy phải che màn hình lúc đổi người. */
  hidden: boolean
  defaults: Settings
  clean(raw: Settings): Settings
  start(seats: Seat[], settings: Settings, prev: S | null, now: number, rng: Rng): S
  act(s: S, seat: number, move: M, now: number, rng: Rng): S
  tick(s: S, now: number, rng: Rng): S
  /** Ghế đang phải đi (null nếu ai cũng đi cùng lúc, như đặt cược). */
  actor(s: S): number | null
  /** Trạng thái một ghế được phép thấy (seat null: người xem). */
  view(s: S, seat: number | null): unknown
}

export const RESULT_MS = 6000
export const BOT_MS = () => 700 + Math.floor(Math.random() * 700)
export const clampInt = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
export const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
export const finish = <S extends BaseState>(s: S, delta: number[], now: number, line: string): S => ({
  ...s, over: true, due: now + RESULT_MS, delta, chips: s.chips.map((c, i) => c + (delta[i] ?? 0)), log: [...s.log, line].slice(-12),
})
export const say = <S extends BaseState>(s: S, line: string): S => ({ ...s, log: [...s.log, line].slice(-12) })

/** Ai làm cái ở các trò có nhà cái (Xì Dzách, Bài Cào, Bầu Cua). */
export const CAI_MODES = ['may', 'toi', 'xoay'] as const
export type CaiMode = (typeof CAI_MODES)[number]
/** Ghế làm cái của ván mới: -1 là máy (nhà cái riêng), 0 là người thứ nhất (bạn hoặc chủ bàn). */
export function pickCai(settings: Settings, prevCai: number | null | undefined, n: number): number {
  const m = oneOf(settings.cai, CAI_MODES, 'may')
  if (n < 2 || m === 'may') return -1
  if (m === 'toi') return 0
  return prevCai === null || prevCai === undefined || prevCai < 0 ? 0 : (prevCai + 1) % n
}
/** Tiền cược hợp lệ: ít nhất 1 xu, không quá số xu đang có. */
export const clampBet = (x: unknown, chips: number) => Math.max(1, Math.min(Math.round(Number(x) || 1), Math.max(1, Math.floor(chips))))
/** Máy chọn mức cược: gấp 1 đến 3 lần mức gợi ý, không quá số xu. */
export const botBet = (base: number, chips: number, rng: Rng) => clampBet(base * [1, 1, 2, 3][rng(4)], chips)
