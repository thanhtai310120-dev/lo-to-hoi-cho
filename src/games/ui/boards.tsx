import type { ComponentType } from 'react'
import type { GameId } from '../core/types'
import { TienLenBoard } from './TienLen'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type BoardProps = { v: any; me: number | null; act: (m: unknown) => void; now: number; busy?: boolean; humans?: number[]; setMe?: (i: number) => void; local?: boolean }
export const BOARDS: Partial<Record<GameId, ComponentType<BoardProps>>> = { tienlen: TienLenBoard }
