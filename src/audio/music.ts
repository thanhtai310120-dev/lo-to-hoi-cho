/** Nhạc hội chợ tự sáng tác: ngũ cung Đô–Rê–Fa–Sol–La trên nền tiết tấu hiện đại, chạy theo lịch Web Audio. */
import { audio } from './engine'

const BPM = 112, STEP = 60 / BPM / 2 // móc đơn
const N: Record<string, number> = { D3: 146.8, F3: 174.6, G3: 196, A3: 220, C4: 261.6, D4: 293.7, F4: 349.2, G4: 392, A4: 440, C5: 523.3, D5: 587.3, F5: 698.5, G5: 784 }
const SECTION_A = 'D4 . F4 G4 A4 . G4 F4 | G4 . A4 C5 A4 . . . | D5 . C5 A4 G4 . A4 F4 | D4 . F4 D4 C4 . . . |' +
  'D4 . F4 G4 A4 . C5 A4 | D5 . F5 D5 C5 . . . | A4 . C5 A4 G4 F4 G4 A4 | D4 . . D4 D4 . . .'
const SECTION_B = 'A4 . . C5 D5 . C5 A4 | C5 . A4 G4 F4 . . . | G4 . . A4 C5 . A4 G4 | A4 . . . . . . . |' +
  'F5 . D5 C5 D5 . C5 A4 | G4 . A4 C5 D5 . . . | C5 A4 G4 F4 G4 . F4 D4 | D4 . . . . . . .'
const parse = (s: string) => s.replace(/\|/g, ' ').trim().split(/\s+/)
const LEAD = [...parse(SECTION_A), ...parse(SECTION_B), ...parse(SECTION_A), ...parse(SECTION_B)]
const BASS = ['D3', 'D3', 'G3', 'D3', 'D3', 'C4', 'G3', 'D3', 'F3', 'F3', 'C4', 'A3', 'D3', 'G3', 'G3', 'D3']

let timer: number | null = null, step = 0, nextAt = 0

function pluck(f: number, t: number, d: number, v: number, type: OscillatorType) {
  const a = audio()!, o = a.ctx.createOscillator(), g = a.ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f * 1.012, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(g).connect(a.bus.music); o.start(t); o.stop(t + d + 0.02)
}
function hit(f: number, t: number, d: number, v: number, q = 1) {
  const a = audio()!, s = a.ctx.createBufferSource(), b = a.ctx.createBiquadFilter(), g = a.ctx.createGain()
  s.buffer = a.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  s.connect(b).connect(g).connect(a.bus.music); s.start(t, Math.random()); s.stop(t + d + 0.02)
}
function schedule() {
  const a = audio(); if (!a) return
  if (nextAt < a.ctx.currentTime - 0.5) nextAt = a.ctx.currentTime + 0.05 // tab trình duyệt vừa thức dậy
  while (nextAt < a.ctx.currentTime + 0.35) {
    const t = nextAt, beat = step % 8, bar = Math.floor(step / 8) % 16, note = LEAD[step % LEAD.length]
    if (note !== '.') { pluck(N[note], t, 0.55, 0.3, 'triangle'); pluck(N[note] * 2, t, 0.22, 0.07, 'sine') }
    const b = N[BASS[bar]] / 2
    if (beat === 0 || beat === 3) pluck(b, t, 0.36, 0.42, 'triangle')
    if (beat === 4) pluck(b * 1.5, t, 0.3, 0.36, 'triangle')
    if (beat % 2) { pluck(b * 4, t, 0.12, 0.06, 'square'); pluck(b * 5.99, t, 0.12, 0.05, 'square') }
    if (beat === 0 || beat === 4) pluck(72, t, 0.14, 0.5, 'sine')
    if (beat === 2 || beat === 6) hit(1900, t, 0.1, 0.22)
    hit(7500, t, 0.03, beat % 2 ? 0.09 : 0.05)
    if (bar % 4 === 3 && beat >= 5) hit(1150, t, 0.05, 0.5, 12) // song loan
    nextAt += STEP; step++
  }
}
export function startMusic() {
  const a = audio(); if (!a || timer !== null) return
  nextAt = a.ctx.currentTime + 0.1
  timer = window.setInterval(schedule, 120)
}
export function stopMusic() { if (timer !== null) clearInterval(timer); timer = null }
