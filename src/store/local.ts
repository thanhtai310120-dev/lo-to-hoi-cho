import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import * as engine from '../engine/game'
import type { GameSettings, GameState } from '../engine/types'
type Entry = engine.Entry

interface LocalStore {
  mode: 'solo' | 'local'
  entries: Entry[]
  game: GameState | null
  create: (mode: 'solo' | 'local', entries: Entry[], settings: GameSettings) => void
  /** Áp một hàm của lõi trò chơi; lỗi GameError được ném ra cho nơi gọi hiển thị. */
  run: (f: (g: GameState) => GameState) => void
  again: () => void
  clear: () => void
}
export const useLocal = create<LocalStore>()(persist((set, get) => ({
  mode: 'solo', entries: [], game: null,
  create: (mode, entries, settings) => set({ mode, entries, game: engine.createGame(entries, settings) }),
  run: (f) => { const g = get().game; if (g) set({ game: f(g) }) },
  again: () => { const { game, entries } = get(); if (game) set({ game: engine.createGame(entries, game.settings, game.round + 1) }) },
  clear: () => set({ game: null }),
}), {
  name: 'loto-game-v2',
  partialize: (s) => ({ mode: s.mode, entries: s.entries, game: s.game }),
  // Tải lại trang giữa ván: mở lại ở trạng thái tạm dừng, không tự gọi số.
  onRehydrateStorage: () => (s) => { if (s?.game?.status === 'playing') s.game = { ...s.game, status: 'paused' } },
}))
