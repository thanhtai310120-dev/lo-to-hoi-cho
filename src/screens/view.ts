/** Một hình dạng dữ liệu chung cho màn hình chơi, dù ván chạy trên máy này hay trên máy chủ. */
import { useMemo } from 'react'
import * as engine from '../engine/game'
import { whyNot } from '../engine/rules'
import { GameError, type Card, type GameSettings, type Status, type Winner } from '../engine/types'
import { backend, errorText } from '../online/backend'
import { useOnline } from '../online/store'
import { useLocal } from '../store/local'
import { go, toast } from '../store/ui'
import { mc } from '../audio/mc'
import { sfx } from '../audio/sfx'
import { useDoi } from './Doi'

export interface Deck { playerId: string; name: string; cards: Card[] }
export interface View {
  id: string; mode: 'solo' | 'local' | 'online'; title: string; code?: string; round: number
  status: Status; settings: GameSettings; called: number[]; decks: Deck[]; winners: Winner[]
  claimUntil: number | null; nextDrawAt: number | null; startedAt: number | null; endedAt: number | null
  canControl: boolean; spectator: boolean; people: { id: string; name: string; host?: boolean; online?: boolean; bot?: boolean; cards?: Card[] }[]
}
export interface Actions {
  start(): void; draw(): void; pause(): void; resume(): void; end(): void
  mark(card: Card, n: number): void; claim(playerId: string): void; again(): void; home(): void
  /** Hò "Đợi": báo còn thiếu một số. Phải hò rồi mới được kinh. */
  doi(playerId: string): void
}

const local = (f: (g: Parameters<typeof engine.draw>[0]) => Parameters<typeof engine.draw>[0]) => {
  try { useLocal.getState().run(f); return true } catch (e) {
    if (!(e instanceof GameError)) throw e
    toast(errorText(e.code), 'error'); sfx.error(); return e.code
  }
}
export const localActions: Actions = {
  start: () => { local(engine.start) }, draw: () => { local((g) => engine.draw(g)) },
  pause: () => { local(engine.pause) }, resume: () => { local(engine.resume) }, end: () => { local(engine.end) },
  mark: (c, n) => { const on = !c.marks.includes(n); if (local((g) => engine.mark(g, c.id, n)) === true) { if (on) sfx.mark(); else sfx.unmark() } },
  claim: (id) => {
    const g = useLocal.getState().game!, why = whyNot(g.players.find((p) => p.id === id)!.cards.map((c) => c.grid), g.called, g.settings)
    if (why) { toast(why, 'error'); sfx.error(); void mc.say('reject', g.settings.persona); return }
    if (g.doi?.[id] === undefined) { toast(errorText('NEED_DOI'), 'error'); sfx.error(); void mc.say('reject', g.settings.persona); return }
    local((s) => engine.claim(s, id))
  },
  again: () => useLocal.getState().again(), home: () => go('home'),
  doi: (id) => { local((g) => engine.announceDoi(g, id)) },
}
const on = () => useOnline.getState()
export const onlineActions: Actions = {
  start: () => {}, draw: () => { void on().act((r) => backend.draw(r, on().snap!.session.called.length), ['ALREADY_DRAWN']) },
  pause: () => { void on().act(backend.pause) }, resume: () => { void on().act(backend.resume) }, end: () => { void on().act(backend.end) },
  mark: (c, n) => { const add = !c.marks.includes(n); if (add) sfx.mark(); else sfx.unmark(); void on().mark(c.id, n, add) },
  // Chỉ để giải thích cho nhanh; công nhận thắng hay không vẫn do máy chủ.
  claim: () => {
    const s = on().snap!, why = whyNot(s.cards.map((c) => c.grid), s.session.called, s.session.settings)
    if (why) { toast(why, 'error'); sfx.error(); return }
    if (!useDoi.getState().sent[s.me.playerId]) { toast(errorText('NEED_DOI'), 'error'); sfx.error(); return }
    void on().act(async (r) => { await on().flushMarks(); return backend.claim(r) })
  },
  again: () => { void on().act(backend.newRound) }, home: () => { void on().leave() },
  doi: () => { const r = on().snap?.room.id; if (r) void backend.doi(r).catch(() => { /* máy chủ cũ chưa có luật hò đợi: tiếng hò vẫn gửi qua kênh realtime */ }) },
}

export function useLocalView(): View | null {
  const { game: g, mode } = useLocal()
  return useMemo(() => g && {
    id: g.id, mode, title: mode === 'solo' ? 'Chơi với máy' : 'Chơi chung một máy', round: g.round, status: g.status, settings: g.settings, called: g.called,
    decks: g.players.filter((p) => !p.bot).map((p) => ({ playerId: p.id, name: p.name, cards: p.cards })), winners: g.winners, claimUntil: g.claimUntil, nextDrawAt: null,
    startedAt: g.startedAt, endedAt: g.endedAt, canControl: true, spectator: false, people: g.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, cards: p.cards })),
  }, [g, mode])
}
export function useOnlineView(): View | null {
  const { snap: s, skew, pending } = useOnline()
  return useMemo(() => {
    if (!s) return null
    const g = s.session, me = s.players.find((p) => p.id === s.me.playerId)
    const cards = s.cards.map((c) => {
      const marks = g.settings.markMode === 'auto' ? g.called
        : [...new Set([...c.marks, ...Object.keys(pending).filter((k) => pending[k] && k.startsWith(c.id)).map((k) => Number(k.split(':')[1]))])].filter((n) => pending[`${c.id}:${n}`] !== false)
      return { ...c, marks }
    })
    return {
      id: g.id, mode: 'online', title: s.room.name, code: s.room.code, round: g.round, status: g.status, settings: g.settings, called: g.called,
      decks: cards.length ? [{ playerId: s.me.playerId, name: me?.name ?? 'Bạn', cards }] : [], winners: s.winners,
      claimUntil: g.claimUntil && g.claimUntil - skew, nextDrawAt: g.nextDrawAt && g.nextDrawAt - skew, startedAt: g.startedAt, endedAt: g.endedAt,
      canControl: s.me.isHost, spectator: !cards.length, people: s.players.map((p) => ({ id: p.id, name: p.name, host: p.isHost, online: p.online, bot: p.bot, cards: p.cards?.map((c) => ({ ...c, marks: g.called })) })),
    }
  }, [s, skew, pending])
}
