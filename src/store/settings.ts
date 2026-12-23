import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_SETTINGS, type GameSettings } from '../engine/types'

export const GROUPS = ['music', 'draw', 'voice', 'fx', 'crowd'] as const
export type AudioGroup = (typeof GROUPS)[number]
export const GROUP_LABEL: Record<AudioGroup, string> = {
  music: 'Nhạc nền', draw: 'Tiếng lồng quay', voice: 'Giọng MC', fx: 'Hiệu ứng trò chơi', crowd: 'Khán giả',
}
export type VoiceEngine = 'auto' | 'clip' | 'webspeech' | 'http' | 'off'

interface Prefs {
  game: GameSettings
  name: string
  /** Số máy cùng chơi ở ván trên máy này. */
  bots: number
  muteAll: boolean
  groups: Record<AudioGroup, { on: boolean; vol: number }>
  voiceEngine: VoiceEngine
  webVoice: string
  callStyle: 'rhyme' | 'short'
  theme: 'night' | 'day'
  motion: 'full' | 'less'
  set: (p: Partial<Omit<Prefs, 'set' | 'setGame' | 'setGroup'>>) => void
  setGame: (p: Partial<GameSettings>) => void
  setGroup: (g: AudioGroup, p: Partial<{ on: boolean; vol: number }>) => void
}

export const usePrefs = create<Prefs>()(persist((set) => ({
  game: DEFAULT_SETTINGS, name: '', bots: 3, muteAll: false,
  groups: {
    music: { on: true, vol: 0.35 }, draw: { on: true, vol: 0.6 }, voice: { on: true, vol: 1 },
    fx: { on: true, vol: 0.7 }, crowd: { on: true, vol: 0.5 },
  },
  voiceEngine: 'auto', webVoice: '', callStyle: 'rhyme', theme: 'night', motion: 'full',
  set: (p) => set(p),
  setGame: (p) => set((s) => ({ game: { ...s.game, ...p } })),
  setGroup: (g, p) => set((s) => ({ groups: { ...s.groups, [g]: { ...s.groups[g], ...p } } })),
}), {
  name: 'loto-prefs-v2',
  merge: (saved, cur) => {
    const s = (saved ?? {}) as Partial<Prefs>
    return { ...cur, ...s, game: { ...cur.game, ...s.game }, groups: { ...cur.groups, ...s.groups } }
  },
}))

export const lessMotion = () =>
  usePrefs.getState().motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches
