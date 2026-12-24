/** Ô trống là null. */
export type Grid = (number | null)[][]
export type WinRule = 'one_row' | 'two_rows' | 'three_rows' | 'custom'
export type Status = 'waiting' | 'ready' | 'playing' | 'paused' | 'finished' | 'cancelled'
export type PersonaId = 'coba' | 'maikim' | 'utron'

export interface GameSettings {
  maxPlayers: number
  cardsPerPlayer: number
  allowChoose: boolean
  winRule: WinRule
  /** Số hàng phải đủ khi winRule là 'custom'. */
  customRows: number
  drawSpeed: 'slow' | 'normal' | 'fast'
  restSeconds: number
  mcMode: 'ai' | 'host'
  persona: PersonaId
  sound: boolean
  markMode: 'auto' | 'manual'
  afterWin: 'stop' | 'continue'
}

export interface Card { id: string; no: number; grid: Grid; marks: number[] }
export interface Player { id: string; name: string; cards: Card[]; bot?: boolean }
export interface Winner {
  id: string; playerId: string; name: string; cardId: string; grid: Grid
  winType: WinRule
  /** Số được gọi đúng lúc vé đủ điều kiện và đó là lượt thứ mấy. */
  number: number; index: number; at: number
}

export interface GameState {
  id: string; round: number; status: Status; settings: GameSettings
  players: Player[]; called: number[]; winners: Winner[]
  /** Khi có người báo thắng ở chế độ tự đánh dấu, mở một khoảng ngắn cho người khác cùng báo. */
  claimUntil: number | null
  /** Ai đã hò "Đợi" và lúc đó đã gọi bao nhiêu số. Phải hò đợi trước khi ra số thắng mới được kinh (máy không cần). */
  doi?: Record<string, number>
  createdAt: number; startedAt: number | null; endedAt: number | null
}

export type GameErrorCode =
  | 'BAD_STATUS' | 'NO_NUMBERS_LEFT' | 'NOT_CALLED' | 'NOT_ON_CARD' | 'NOT_MARKED' | 'NOT_YET'
  | 'CARD_NOT_FOUND' | 'PLAYER_NOT_FOUND' | 'AUTO_MARK' | 'NO_PLAYERS' | 'CLAIM_OPEN' | 'TOO_MANY_CARDS' | 'NEED_DOI'

export class GameError extends Error {
  code: GameErrorCode
  constructor(code: GameErrorCode) { super(code); this.code = code }
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 50, cardsPerPlayer: 1, allowChoose: true,
  winRule: 'one_row', customRows: 4,
  drawSpeed: 'normal', restSeconds: 3, mcMode: 'ai', persona: 'coba', sound: true,
  markMode: 'manual', afterWin: 'stop',
}
