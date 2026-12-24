import type { ComponentType } from 'react'
import type { GameId } from '../core/types'
import { TienLenBoard } from './TienLen'
import { XiDachBoard } from './XiDach'
import { BaiCaoBoard } from './BaiCao'
import { BauCuaBoard } from './BauCua'
import { OAnQuanBoard } from './OAnQuan'
import { CaNguaBoard } from './CaNgua'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type BoardProps = { v: any; me: number | null; act: (m: unknown) => void; now: number; busy?: boolean; humans?: number[]; setMe?: (i: number) => void; local?: boolean }
export const BOARDS: Record<GameId, ComponentType<BoardProps>> = { tienlen: TienLenBoard, xidach: XiDachBoard, baicao: BaiCaoBoard, baucua: BauCuaBoard, oanquan: OAnQuanBoard, cangua: CaNguaBoard }
