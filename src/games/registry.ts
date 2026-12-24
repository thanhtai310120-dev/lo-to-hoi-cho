import type { Engine, GameId } from './core/types'
import { tienlen } from './tienlen'
export const ENGINES: Partial<Record<GameId, Engine<any, any>>> = { tienlen }
export const engineOf = (g: string) => ENGINES[g as GameId] ?? null
