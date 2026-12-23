import { memo, useEffect, useRef } from 'react'
import { lessMotion } from '../store/settings'
import { ballColor } from './art'

interface B { x: number; y: number; vx: number; vy: number; n: number; a: number }
const R = 100, r = 13, COUNT = 24

/** Lồng quay: vật lý đơn giản trong hình tròn. Chỉ chạy khung hình khi đang quay hoặc bóng chưa nằm yên. */
export const BallDrum = memo(({ spinning, left, className = '' }: { spinning: boolean; left: number[]; className?: string }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  const st = useRef<{ balls: B[]; raf: number; spin: boolean; calm: number; angle: number }>({ balls: [], raf: 0, spin: false, calm: 0, angle: 0 })

  const run = useRef(() => {})
  run.current = () => {
    const c = ref.current, s = st.current; if (!c) return
    const g = c.getContext('2d')!, dpr = Math.min(devicePixelRatio || 1, 2), px = c.clientWidth || 200
    if (c.width !== Math.round(px * dpr)) c.width = c.height = Math.round(px * dpr)
    const paint = () => {
      const k = c.width / 220
      g.setTransform(k, 0, 0, k, 110 * k, 110 * k); g.clearRect(-110, -110, 220, 220)
      g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = '#12082c'; g.fill()
      g.save(); g.rotate(s.angle); g.strokeStyle = '#ffc62955'; g.lineWidth = 1.500
      for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(0, 0, R * Math.abs(Math.cos((i * Math.PI) / 8)), R, 0, 0, 7); g.stroke() }
      g.restore()
      g.textAlign = 'center'; g.textBaseline = 'middle'
      for (const b of s.balls) {
        g.save(); g.translate(b.x, b.y); g.rotate(b.a)
        g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = ballColor(b.n); g.fill()
        g.beginPath(); g.arc(0, 0, r * 0.66, 0, 7); g.fillStyle = '#fff9ea'; g.fill()
        g.fillStyle = '#2a0b3c'; g.font = '400 10px "Alfa Slab One"'; g.fillText(String(b.n), 0, 0.5); g.restore()
      }
      g.beginPath(); g.arc(0, 0, R + 3, 0, 7); g.strokeStyle = '#ffc629'; g.lineWidth = 6; g.stroke()
      g.beginPath(); g.arc(-30, -36, 44, 3.500, 4.700); g.strokeStyle = '#ffffff66'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke()
    }
    const step = () => {
      let energy = 0
      if (s.spin) s.angle += 0.12
      for (let sub = 0; sub < 2; sub++) {
        for (const b of s.balls) {
          b.vy += 0.16
          if (s.spin) { const d = Math.hypot(b.x, b.y) || 1; b.vx += (-b.y / d) * 0.42 + (Math.random() - 0.5) * 0.7; b.vy += (b.x / d) * 0.42 - (b.y > 30 ? 0.5 : 0) + (Math.random() - 0.5) * 0.7 }
          b.vx *= 0.985; b.vy *= 0.985; const sp = Math.hypot(b.vx, b.vy); if (sp > 7) { b.vx *= 7 / sp; b.vy *= 7 / sp }
          b.x += b.vx; b.y += b.vy; b.a += b.vx * 0.04
          const d = Math.hypot(b.x, b.y), m = R - r
          if (d > m) { const nx = b.x / d, ny = b.y / d, v = b.vx * nx + b.vy * ny; b.x = nx * m; b.y = ny * m; if (v > 0) { b.vx -= 1.500 * v * nx; b.vy -= 1.500 * v * ny } }
          energy += sp
        }
        for (let i = 0; i < s.balls.length; i++) for (let j = i + 1; j < s.balls.length; j++) {
          const p = s.balls[i], q = s.balls[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy
          if (d2 >= 4 * r * r || d2 === 0) continue
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * r - d) / 2
          p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o
          const v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny
          if (v > 0) { p.vx -= v * nx * 0.8; p.vy -= v * ny * 0.8; q.vx += v * nx * 0.8; q.vy += v * ny * 0.8 }
        }
      }
      paint()
      s.calm = s.spin ? 0 : s.calm + 1
      if (s.spin || (s.calm < 150 && energy / (s.balls.length || 1) > 0.25)) s.raf = requestAnimationFrame(step); else s.raf = 0
    }
    if (lessMotion()) { for (let i = 0; i < 1; i++) paint(); return }
    if (!s.raf) s.raf = requestAnimationFrame(step)
  }

  const key = left.length
  useEffect(() => {
    const s = st.current, want = Math.min(COUNT, left.length)
    s.balls = s.balls.filter((b) => left.includes(b.n)).slice(0, want)
    const pool = left.filter((n) => !s.balls.some((b) => b.n === n))
    while (s.balls.length < want) {
      const n = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], i = s.balls.length
      s.balls.push({ n, x: ((i % 6) - 2.5) * 25, y: 70 - Math.floor(i / 6) * 25, vx: 0, vy: 0, a: 0 })
    }
    s.calm = 0; run.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => { st.current.spin = spinning; st.current.calm = 0; run.current() }, [spinning])
  useEffect(() => { const s = st.current; void document.fonts?.ready.then(() => run.current()); return () => { cancelAnimationFrame(s.raf); s.raf = 0 } }, [])
  return <canvas ref={ref} className={`aspect-square ${className}`} aria-label={spinning ? 'Lồng đang quay' : `Lồng còn ${left.length} bóng`} role="img" />
})
