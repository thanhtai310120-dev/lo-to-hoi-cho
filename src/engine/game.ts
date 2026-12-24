/** Lõi ván chơi trên một máy. Hàm thuần: nhận trạng thái cũ, trả trạng thái mới, ném GameError nếu thao tác sai. */
import { createCards, MAX_CARDS, MAX_NUMBER } from './cards'
import { cryptoRng, uid, type Rng } from './rng'
import { isWin, winIndex } from './rules'
import { GameError, type GameSettings, type GameState, type Status, type Winner } from './types'

export const CLAIM_WINDOW_MS = 5000
/** Máy báo thắng ngay lúc bốc, khi lồng còn quay. Đây là mức chặn trên; MC hô xong số thì sân khấu rút lại còn 5 giây (startClaimCountdown). */
export const BOT_CLAIM_WINDOW_MS = 30_000

export interface Entry { name: string; cards: number; bot?: boolean }
export const BOT_NAMES = ['Máy Tí', 'Máy Sửu', 'Máy Dần', 'Máy Mão', 'Máy Thìn', 'Máy Tỵ', 'Máy Ngọ', 'Máy Mùi', 'Máy Thân']
export const botEntries = (n: number): Entry[] => BOT_NAMES.slice(0, n).map((name) => ({ name, cards: 1, bot: true }))

const need = (s: GameState, ...allowed: Status[]) => { if (!allowed.includes(s.status)) throw new GameError('BAD_STATUS') }

export function createGame(entries: Entry[], settings: GameSettings, round = 1, now = Date.now(), rng: Rng = cryptoRng): GameState {
  if (!entries.length) throw new GameError('NO_PLAYERS')
  const total = entries.reduce((s, e) => s + e.cards, 0)
  if (total > MAX_CARDS) throw new GameError('TOO_MANY_CARDS')
  const all = createCards(total, [], rng); let at = 0
  return {
    id: uid(), round, status: 'ready', settings,
    players: entries.map((e) => ({ id: uid(), name: e.name, bot: !!e.bot, cards: all.slice(at, (at += e.cards)).map((c, i) => ({ ...c, no: i + 1 })) })),
    called: [], winners: [], claimUntil: null, createdAt: now, startedAt: null, endedAt: null,
  }
}

export function reroll(s: GameState, playerId?: string, rng: Rng = cryptoRng): GameState {
  need(s, 'waiting', 'ready')
  const grids = s.players.flatMap((p) => p.cards.map((c) => c.grid)) // vé mới cũng không được trùng hàng với vé cũ
  return { ...s, players: s.players.map((p) => {
    if (playerId ? p.id !== playerId : p.bot) return p
    const cards = createCards(p.cards.length, grids, rng); grids.push(...cards.map((c) => c.grid))
    return { ...p, cards }
  }) }
}

export function start(s: GameState, now = Date.now()): GameState {
  need(s, 'waiting', 'ready')
  return { ...s, status: 'playing', startedAt: now }
}
export function pause(s: GameState): GameState { need(s, 'playing'); return { ...s, status: 'paused' } }
export function resume(s: GameState): GameState { need(s, 'paused'); return { ...s, status: 'playing' } }
export function end(s: GameState, now = Date.now()): GameState {
  need(s, 'playing', 'paused')
  return { ...s, status: s.winners.length ? 'finished' : 'cancelled', endedAt: now, claimUntil: null }
}

export const remaining = (called: number[]) => {
  const c = new Set(called)
  return Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => !c.has(n))
}

const openCards = (s: GameState) => {
  const won = new Set(s.winners.map((w) => w.cardId))
  return s.players.flatMap((p) => p.cards.filter((c) => !won.has(c.id)).map((c) => ({ p, c })))
}
const finish = (s: GameState, now: number): GameState => ({ ...s, status: 'finished', endedAt: now, claimUntil: null })

export function draw(s: GameState, now = Date.now(), rng: Rng = cryptoRng): GameState {
  need(s, 'playing')
  if (s.claimUntil !== null) throw new GameError('CLAIM_OPEN')
  const left = remaining(s.called)
  if (!left.length) throw new GameError('NO_NUMBERS_LEFT')
  const number = left[rng(left.length)]
  let next: GameState = { ...s, called: [...s.called, number] }

  // Máy luôn tự đánh dấu và tự báo; người chơi thì tùy cách đánh dấu của ván.
  const auto = s.settings.markMode === 'auto', acts = (p: { bot?: boolean }) => auto || !!p.bot
  // Người thật chỉ được tự thắng khi đã hò đợi trước số này.
  const hoDoi = (p: { id: string; bot?: boolean }) => !!p.bot || s.doi?.[p.id] !== undefined
  next.players = next.players.map((p) => (acts(p) ? { ...p, cards: p.cards.map((c) => ({ ...c, marks: [...c.marks, number] })) } : p))
  const won: Winner[] = openCards(next).filter(({ p, c }) => acts(p) && hoDoi(p) && isWin(c.grid, c.marks, s.settings)).map(({ p, c }) => ({
    id: uid(), playerId: p.id, name: p.name, cardId: c.id, grid: c.grid, winType: s.settings.winRule, number, index: next.called.length, at: now,
  }))
  next = { ...next, winners: [...next.winners, ...won] }
  if (!openCards(next).length) return finish(next, now)
  if (auto) return (won.length && s.settings.afterWin === 'stop') || left.length === 1 ? finish(next, now) : next
  if (left.length === 1) next.claimUntil = now + 60_000 // hết số: cho mọi người thời gian dò nốt và báo
  else if (won.length && s.settings.afterWin === 'stop') next.claimUntil = now + BOT_CLAIM_WINDOW_MS
  return next
}

export function mark(s: GameState, cardId: string, n: number): GameState {
  need(s, 'playing', 'paused')
  if (s.settings.markMode === 'auto') throw new GameError('AUTO_MARK')
  const card = s.players.flatMap((p) => p.cards).find((c) => c.id === cardId)
  if (!card) throw new GameError('CARD_NOT_FOUND')
  if (!card.grid.flat().includes(n)) throw new GameError('NOT_ON_CARD')
  if (!s.called.includes(n)) throw new GameError('NOT_CALLED')
  const marks = card.marks.includes(n) ? card.marks.filter((m) => m !== n) : [...card.marks, n]
  return { ...s, players: s.players.map((p) => ({ ...p, cards: p.cards.map((c) => (c.id === cardId ? { ...c, marks } : c)) })) }
}

/** Hò "Đợi": ghi lại lúc người chơi báo còn thiếu một số. */
export function announceDoi(s: GameState, playerId: string): GameState {
  need(s, 'playing', 'paused')
  if (s.doi?.[playerId] !== undefined) return s
  return { ...s, doi: { ...s.doi, [playerId]: s.called.length } }
}

export function claim(s: GameState, playerId: string, now = Date.now()): GameState {
  need(s, 'playing', 'paused')
  const player = s.players.find((p) => p.id === playerId)
  if (!player) throw new GameError('PLAYER_NOT_FOUND')
  const called = new Set(s.called)
  const open = openCards(s).filter(({ p }) => p.id === playerId)
  const doiAt = player.bot ? -1 : s.doi?.[playerId]
  const marked = open.filter(({ c }) => isWin(c.grid, c.marks.filter((m) => called.has(m)), s.settings))
  const valid = marked.filter(({ c }) => doiAt !== undefined && winIndex(c.grid, s.called, s.settings)! > doiAt)
  if (!valid.length) throw new GameError(marked.length ? 'NEED_DOI' : open.some(({ c }) => isWin(c.grid, called, s.settings)) ? 'NOT_MARKED' : 'NOT_YET')
  const won = valid.map(({ p, c }): Winner => {
    const index = winIndex(c.grid, s.called, s.settings)!
    return { id: uid(), playerId: p.id, name: p.name, cardId: c.id, grid: c.grid, winType: s.settings.winRule, number: s.called[index - 1], index, at: now }
  })
  const next = { ...s, winners: [...s.winners, ...won] }
  const left = openCards(next)
  if (!left.length) return finish(next, now)
  if (s.settings.afterWin === 'continue') return next
  // Chỉ chờ thêm khi còn người chưa thắng để cùng báo.
  if (left.every(({ p }) => p.bot || next.winners.some((w) => w.playerId === p.id))) return finish(next, now)
  return { ...next, claimUntil: s.claimUntil ?? now + CLAIM_WINDOW_MS }
}

/** MC đã hô xong số làm máy thắng: từ lúc này người chơi còn đúng 5 giây để cùng kinh. */
export const startClaimCountdown = (s: GameState, now = Date.now()): GameState =>
  s.claimUntil !== null && s.called.length < MAX_NUMBER ? { ...s, claimUntil: Math.min(s.claimUntil, now + CLAIM_WINDOW_MS) } : s

/** Đóng khoảng chờ báo thắng khi đã hết giờ. */
export function settleClaims(s: GameState, now = Date.now()): GameState {
  return s.claimUntil !== null && now >= s.claimUntil && (s.status === 'playing' || s.status === 'paused') ? finish(s, now) : s
}
