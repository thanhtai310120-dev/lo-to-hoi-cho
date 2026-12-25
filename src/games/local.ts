/** Chơi trên máy này: chạy luật ngay trong trình duyệt, máy đánh theo giờ. */
import { create } from 'zustand'
import { cryptoRng } from './core/rng'
import { advance, nextDue } from './core/run'
import { Illegal, type BaseState, type GameId, type Seat, type Settings } from './core/types'
import { engineOf } from './registry'
import { errorText } from '../online/backend'
import { toast } from '../store/ui'
import { sfx } from '../audio/sfx'
import { useWallet, walletXu } from './wallet'

interface Store {
  game: GameId | null; mode: 'solo' | 'local'; seats: Seat[]; settings: Settings; state: BaseState | null
  /** Ghế người thật đang cầm máy. */
  viewer: number
  begin(game: GameId, mode: 'solo' | 'local', seats: Seat[], settings: Settings): void
  act(seat: number, move: unknown): boolean
  tick(): void
  next(): void
  /** Đổi cài đặt cho ván sau (ai làm cái, mức cược). */
  setSettings(s: Settings): void
  setViewer(seat: number): void
  clear(): void
}
export const useLocalGame = create<Store>((set, get) => {
  const E = () => engineOf(get().game!)!
  const fresh = () => { const s = get().state; return get().seats.map((x, i) => ({ ...x, chips: s?.chips[i] ?? x.chips })) }
  const follow = (state: BaseState) => {
    const e = E(), a = e.actor(state), humans = state.seats.map((x, i) => (x.bot ? -1 : i)).filter((i) => i >= 0)
    set({ state, viewer: a !== null && humans.includes(a) ? a : humans.includes(get().viewer) ? get().viewer : humans[0] ?? 0 })
    // Chơi một mình với máy: xu của bạn lấy từ ví chung và cộng trừ lại vào ví khi ván xong.
    if (get().mode === 'solo' && state.over && humans.length === 1) useWallet.getState().settle(`solo-${state.seats[humans[0]].id}-${state.hand}`, state.chips[humans[0]])
  }
  return {
    game: null, mode: 'solo', seats: [], settings: {}, state: null, viewer: 0,
    begin: (game, mode, seats, settings) => {
      const e = engineOf(game)!, clean = e.clean(settings), humans = seats.filter((x) => !x.bot)
      if (mode === 'solo' && humans.length === 1) seats = seats.map((x) => (x.bot ? x : { ...x, chips: walletXu() }))
      set({ game, mode, seats, settings: clean, state: null, viewer: seats.findIndex((x) => !x.bot) })
      follow(e.start(seats, clean, null, Date.now(), cryptoRng))
    },
    act: (seat, move) => {
      const s = get().state; if (!s) return false
      try { follow(advance(E(), E().act(s, seat, move, Date.now(), cryptoRng), fresh, get().settings, Date.now(), cryptoRng)); return true }
      catch (e) { if (e instanceof Illegal) { toast(errorText(e.code), 'error'); sfx.error(); return false } throw e }
    },
    tick: () => { const s = get().state; if (s) follow(advance(E(), s, fresh, get().settings, Date.now(), cryptoRng)) },
    setSettings: (x) => { const g = get().game; if (g) set({ settings: engineOf(g)!.clean({ ...get().settings, ...x }) }) },
    next: () => { const s = get().state; if (s?.over) follow(E().start(fresh(), get().settings, s, Date.now(), cryptoRng)) },
    setViewer: (viewer) => set({ viewer }),
    clear: () => set({ state: null, game: null }),
  }
})
export const localDue = () => { const { state, game } = useLocalGame.getState(); return state && game ? nextDue(engineOf(game)!, state) : null }
