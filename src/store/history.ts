import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface HistoryEntry {
  id: string; mode: 'solo' | 'local' | 'online'; title: string; rule: string; at: number; durationMs: number
  calledCount: number; called: number[]; winners: { name: string; number: number; index: number }[]; players: string[]
}
export const useHistory = create<{ items: HistoryEntry[]; add: (e: HistoryEntry) => void; clear: () => void }>()(persist((set) => ({
  items: [],
  add: (e) => set((s) => (s.items.some((i) => i.id === e.id) ? s : { items: [e, ...s.items].slice(0, 60) })),
  clear: () => set({ items: [] }),
}), { name: 'loto-history-v1' }))
