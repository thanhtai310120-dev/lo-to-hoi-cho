import { useEffect, useState } from 'react'
export function useMedia(q: string) {
  const [m, set] = useState(() => matchMedia(q).matches)
  useEffect(() => { const l = matchMedia(q), f = () => set(l.matches); f(); l.addEventListener('change', f); return () => l.removeEventListener('change', f) }, [q])
  return m
}
/** Đếm ngược theo giây tới một mốc thời gian. */
export function useCountdown(until: number | null) {
  const [, force] = useState(0)
  useEffect(() => { if (!until) return; const t = setInterval(() => force((x) => x + 1), 250); return () => clearInterval(t) }, [until])
  return until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0
}
