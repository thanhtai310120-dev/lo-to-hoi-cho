import confetti from 'canvas-confetti'
import { lessMotion } from '../store/settings'
const colors = ['#FFC629', '#D7182A', '#FF7A1A', '#8B4DFF', '#FFF6E0', '#19A974']
export function celebrate(big: boolean) {
  if (lessMotion()) return
  const base = { colors, zIndex: 90, disableForReducedMotion: true }
  for (const x of [0, 1]) void confetti({ ...base, particleCount: 90, angle: x ? 125 : 55, spread: 60, startVelocity: 55, origin: { x, y: 0.75 } })
  if (!big) return
  // Pháo hoa: vài chùm nổ tròn trên cao.
  for (let i = 0; i < 6; i++) setTimeout(() => confetti({ ...base, particleCount: 55, spread: 360, startVelocity: 26, gravity: 0.7, ticks: 90, scalar: 0.8, origin: { x: 0.15 + Math.random() * 0.7, y: 0.12 + Math.random() * 0.3 } }), 450 + i * 420)
}
