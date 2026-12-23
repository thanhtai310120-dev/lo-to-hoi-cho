/** Audio Manager: một AudioContext, mỗi nhóm âm thanh một đường tiếng riêng. */
import { GROUPS, usePrefs, type AudioGroup } from '../store/settings'

let ctx: AudioContext | null = null
let master: GainNode
const bus = {} as Record<AudioGroup, GainNode>
let duck: GainNode
let noiseBuf: AudioBuffer
const ready: (() => void)[] = []

const apply = () => {
  if (!ctx) return
  const p = usePrefs.getState(), t = ctx.currentTime
  master.gain.setTargetAtTime(p.muteAll ? 0 : 1, t, 0.03)
  for (const g of GROUPS) bus[g].gain.setTargetAtTime(p.groups[g].on ? p.groups[g].vol : 0, t, 0.03)
}

/** Gọi khi người chơi chạm vào trang lần đầu: trình duyệt chặn âm thanh trước lúc đó. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    master.connect(limiter).connect(ctx.destination)
    duck = ctx.createGain(); duck.connect(master)
    for (const g of GROUPS) { bus[g] = ctx.createGain(); bus[g].connect(g === 'music' ? duck : master) }
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    apply()
    usePrefs.subscribe(apply)
    ready.splice(0).forEach((f) => f())
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void ctx?.resume() })
  }
  if (ctx.state !== 'running') void ctx.resume()
}
export const audio = () => (ctx ? { ctx, bus, noise: noiseBuf } : null)
export const onAudioReady = (f: () => void) => { if (ctx) f(); else ready.push(f) }
export const audible = (g: AudioGroup) => { const p = usePrefs.getState(); return !!ctx && !p.muteAll && p.groups[g].on && p.groups[g].vol > 0 }
/** Hạ nhạc nền khi MC đang nói. */
export const duckMusic = (on: boolean) => { if (ctx) duck.gain.setTargetAtTime(on ? 0.3 : 1, ctx.currentTime, 0.15) }
