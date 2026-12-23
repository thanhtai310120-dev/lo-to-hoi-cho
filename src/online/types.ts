import type { Card, GameSettings, Status, Winner } from '../engine/types'
export interface OnlinePlayer { id: string; name: string; ready: boolean; cardCount: number; isHost: boolean; bot: boolean; online: boolean; playing: boolean; /** Chỉ có với máy. */ cards?: { id: string; no: number; grid: number[][] }[] }
/** Trạng thái phòng do máy chủ trả về cho đúng người đang hỏi. */
export interface Snapshot {
  serverNow: number
  room: { id: string; code: string; name: string; status: 'open' | 'closed'; settings: GameSettings; version: number }
  me: { playerId: string; isHost: boolean }
  players: OnlinePlayer[]
  session: {
    id: string; round: number; status: Status; settings: GameSettings; called: number[]
    nextDrawAt: number | null; claimUntil: number | null; startedAt: number | null; endedAt: number | null
  }
  cards: Card[]
  winners: Winner[]
}
export interface RoundRecord { id: string; round: number; status: Status; called: number[]; startedAt: number; endedAt: number; winners: { name: string; number: number; index: number }[] }
