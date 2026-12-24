import type { Engine, GameId } from './core/types'
import { tienlen } from './tienlen'
import { xidach } from './xidach'
import { baicao } from './baicao'
import { baucua } from './baucua'
import { oanquan } from './oanquan'
import { cangua } from './cangua'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ENGINES: Record<GameId, Engine<any, any>> = { tienlen, xidach, baicao, baucua, oanquan, cangua }
export const engineOf = (g: string) => ENGINES[g as GameId] ?? null
