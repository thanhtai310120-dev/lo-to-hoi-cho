/** Đạo diễn sân khấu: quay lồng, lật số, cho MC nói, rồi mới tới lượt kế tiếp. */
import { useEffect, useRef, useState } from 'react'
import { hush, mc } from '../audio/mc'
import { sfx } from '../audio/sfx'
import { settleClaims, startClaimCountdown } from '../engine/game'
import { progress } from '../engine/rules'
import { useHistory } from '../store/history'
import { useLocal } from '../store/local'
import { lessMotion } from '../store/settings'
import { ruleLabel } from '../engine/rules'
import { celebrate } from '../lib/celebrate'
import { localActions, type View } from './view'

const SPIN = { slow: 2600, normal: 1800, fast: 900 }
const GAP = { slow: 1500, normal: 500, fast: 0 }

export function useShow(v: View) {
  const [shown, setShown] = useState(v.called.length)
  const [spinning, setSpinning] = useState(false)
  const [idle, setIdle] = useState(v.called.length > 0 || v.status !== 'playing') // MC đã nói xong, sẵn sàng quay tiếp
  const prev = useRef({ id: v.id, len: v.called.length, status: v.status, wins: v.winners.length })
  const latest = useRef(v); latest.current = v

  useEffect(() => {
    const p = prev.current, len = v.called.length, persona = v.settings.persona
    if (p.id !== v.id) { prev.current = { id: v.id, len, status: v.status, wins: v.winners.length }; hush(); setShown(len); setSpinning(false); setIdle(v.status !== 'playing'); return }
    prev.current = { ...p, len }
    if (len <= p.len) return
    const n = v.called[len - 1], spin = lessMotion() ? 350 : SPIN[v.settings.drawSpeed]
    setShown(len - 1); setSpinning(true); setIdle(false); sfx.spin(spin)
    let live = true
    const t = setTimeout(async () => {
      if (!live) return
      setSpinning(false); setShown(len); sfx.reveal()
      const now = latest.current, cards = now.decks.flatMap((d) => d.cards)
      if (now.settings.markMode === 'auto' && cards.length) setTimeout(sfx.mark, 320)
      const tense = cards.some((c) => progress(c.grid, now.called, now.settings).need === 1)
      if (tense && Math.random() < 0.2) sfx.applause(1.2)
      await mc.call(n, persona, { quick: now.settings.drawSpeed === 'fast', tense })
      if (live) setIdle(true)
    }, spin)
    return () => { live = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.id, v.called.length])

  // Lời dẫn khi bắt đầu, tạm dừng, chơi tiếp.
  useEffect(() => {
    const was = prev.current.status; prev.current.status = v.status
    const persona = v.settings.persona
    let live = true
    const then = (p: Promise<void>) => { void p.then(() => { if (live) setIdle(true) }) }
    if (v.status === 'playing' && v.called.length === 0) { setIdle(false); sfx.applause(2); then(mc.say('open', persona)) }
    else if (v.status === 'playing' && was === 'paused') { setIdle(false); then(mc.say('resume', persona)) }
    else if (v.status === 'paused' && was === 'playing') { void mc.say('pause', persona) }
    else if (v.status === 'cancelled' && (was === 'playing' || was === 'paused')) { void mc.say('close', persona) }
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.id, v.status])

  const over = v.status === 'finished' || v.status === 'cancelled'
  // Máy báo thắng ngay khi bốc số, nên đợi MC hô xong số đã; người chơi báo thì công bố liền.
  const byBot = v.people.find((p) => p.id === v.winners.at(-1)?.playerId)?.bot
  const settled = !spinning && shown === v.called.length && (idle || (v.settings.markMode === 'manual' && !byBot))
  const reveal = over && settled

  // Có người thắng (ván đã xong hoặc vẫn chơi tiếp).
  useEffect(() => {
    const wins = v.winners.length
    if (!settled || wins <= prev.current.wins) { if (reveal && v.status === 'finished' && !wins) void mc.say('nowin', v.settings.persona); return }
    const fresh = v.winners.slice(prev.current.wins); prev.current.wins = wins
    sfx.win(); sfx.cheer(); sfx.applause(4); celebrate(over)
    const names = [...new Set(fresh.map((w) => w.name))]
    if (!over && v.claimUntil) void mc.say('claim', v.settings.persona)
    else void mc.win(names, v.settings.persona)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.winners.length, settled, reveal])

  // Ván trên máy này: tự quay số tiếp theo và đóng khoảng chờ báo thắng. Ván online do máy chủ giữ nhịp.
  const isLocal = v.mode !== 'online'
  useEffect(() => {
    if (!isLocal || v.status !== 'playing' || v.settings.mcMode !== 'ai' || v.claimUntil || spinning || !idle) return
    const first = v.called.length === 0
    const t = setTimeout(localActions.draw, first ? 400 : v.settings.restSeconds * 1000 + GAP[v.settings.drawSpeed])
    return () => clearTimeout(t)
  }, [isLocal, v.id, v.status, v.settings, v.claimUntil, v.called.length, spinning, idle])
  useEffect(() => { if (isLocal && v.claimUntil && settled) useLocal.getState().run((g) => startClaimCountdown(g)) }, [isLocal, v.id, !v.claimUntil, settled])
  useEffect(() => {
    if (!isLocal || !v.claimUntil) return
    const t = setTimeout(() => useLocal.getState().run((g) => settleClaims(g)), Math.max(0, v.claimUntil - Date.now()) + 30)
    return () => clearTimeout(t)
  }, [isLocal, v.claimUntil, v.status])

  useEffect(() => {
    if (!over || !v.startedAt) return
    useHistory.getState().add({
      id: v.id, mode: v.mode, title: v.mode === 'online' ? v.title : v.mode === 'solo' ? 'Chơi với máy' : 'Chơi chung một máy', rule: ruleLabel(v.settings),
      at: v.startedAt, durationMs: (v.endedAt ?? Date.now()) - v.startedAt, calledCount: v.called.length, called: v.called,
      winners: v.winners.map(({ name, number, index }) => ({ name, number, index })), players: v.people.map((p) => p.name),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, v.id])
  useEffect(() => () => hush(), [])

  return { called: v.called.slice(0, shown), spinning, idle, reveal, settled }
}
