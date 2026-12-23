/** Hiệu ứng âm thanh tổng hợp trực tiếp bằng Web Audio, không dùng tệp ghi âm nào. */
import { audible, audio } from './engine'
import type { AudioGroup } from '../store/settings'

function tone(group: AudioGroup, freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'triangle', slideTo?: number) {
  const a = audio(); if (!a) return
  const t = a.ctx.currentTime + at, o = a.ctx.createOscillator(), g = a.ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(a.bus[group]); o.start(t); o.stop(t + dur + 0.02)
}
function noise(group: AudioGroup, at: number, dur: number, vol: number, freq: number, q = 1, attack = 0.005) {
  const a = audio(); if (!a) return
  const t = a.ctx.currentTime + at, s = a.ctx.createBufferSource(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain()
  s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f).connect(g).connect(a.bus[group]); s.start(t, Math.random()); s.stop(t + dur + 0.02)
}
const when = (g: AudioGroup, f: () => void) => { if (audible(g)) f() }

export const sfx = {
  spin: (ms: number) => when('draw', () => {
    const n = Math.round(ms / 55)
    for (let i = 0; i < n; i++) {
      const at = (i * 0.055) + Math.random() * 0.03
      noise('draw', at, 0.04, 0.12 + Math.random() * 0.16, 1500 + Math.random() * 2200, 6)
    }
  }),
  reveal: () => when('draw', () => {
    tone('draw', 260, 0, 0.16, 0.5, 'sine', 620); noise('draw', 0.02, 0.07, 0.3, 900, 1.5)
    tone('draw', 784, 0.14, 0.5, 0.3); tone('draw', 1175, 0.22, 0.7, 0.28)
  }),
  mark: () => when('fx', () => { tone('fx', 520, 0, 0.09, 0.35, 'sine', 780); noise('fx', 0, 0.03, 0.2, 2600, 2) }),
  unmark: () => when('fx', () => tone('fx', 480, 0, 0.1, 0.25, 'sine', 300)),
  error: () => when('fx', () => { tone('fx', 220, 0, 0.14, 0.3, 'square'); tone('fx', 175, 0.13, 0.22, 0.3, 'square') }),
  tap: () => when('fx', () => tone('fx', 660, 0, 0.05, 0.14, 'sine')),
  join: () => when('fx', () => { tone('fx', 587, 0, 0.14, 0.3); tone('fx', 880, 0.11, 0.24, 0.3) }),
  win: () => when('fx', () => {
    const m: [number, number, number][] = [[523, 0, 0.16], [659, 0.15, 0.16], [784, 0.3, 0.16], [1047, 0.45, 0.5], [880, 0.95, 0.16], [1047, 1.1, 0.16], [1319, 1.26, 0.9]]
    for (const [f, at, d] of m) { tone('fx', f, at, d + 0.1, 0.34, 'sawtooth'); tone('fx', f / 2, at, d + 0.1, 0.25) }
    for (let i = 0; i < 9; i++) noise('fx', i * 0.15, 0.1, 0.2, 180, 1)
  }),
  applause: (sec = 3) => when('crowd', () => {
    const n = Math.round(sec * 45)
    for (let i = 0; i < n; i++) {
      const at = Math.random() * sec, fade = Math.min(1, at * 3 + 0.2) * Math.min(1, (sec - at) * 0.9 + 0.1)
      noise('crowd', at, 0.03 + Math.random() * 0.03, 0.3 * fade, 900 + Math.random() * 1400, 1.4, 0.002)
    }
  }),
  cheer: () => when('crowd', () => {
    noise('crowd', 0, 2.6, 0.5, 900, 0.8, 0.35); noise('crowd', 0.1, 2.2, 0.35, 1700, 1.2, 0.5)
    for (let i = 0; i < 7; i++) tone('crowd', 330 + Math.random() * 240, Math.random() * 0.5, 1 + Math.random() * 0.7, 0.035, 'sawtooth', 480 + Math.random() * 300)
  }),
}
