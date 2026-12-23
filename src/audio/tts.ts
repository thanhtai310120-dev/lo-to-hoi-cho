/**
 * Các bộ đọc giọng nói có thể thay thế nhau. Muốn thêm nhà cung cấp mới: viết một TtsProvider rồi thêm vào PROVIDERS.
 * Mỗi câu có `id` (nếu nằm trong thư viện câu thu sẵn) và `text`.
 */
import { audio } from './engine'
import { usePrefs } from '../store/settings'

export interface Utterance { id?: string; text: string }
export interface SpeakOptions { rate: number; signal: AbortSignal }
export interface TtsProvider {
  id: 'clip' | 'http' | 'webspeech'
  label: string
  canSpeak(u: Utterance): Promise<boolean>
  speak(u: Utterance, o: SpeakOptions): Promise<void>
}

const playBuffer = (buf: AudioBuffer, o: SpeakOptions) => new Promise<void>((done) => {
  const a = audio(); if (!a || o.signal.aborted) return done()
  const s = a.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = o.rate
  s.connect(a.bus.voice)
  // Đồng hồ dự phòng: nếu thiết bị âm thanh bị treo, ván chơi vẫn chạy tiếp.
  const guard = setTimeout(done, (buf.duration / o.rate) * 1000 + 1200)
  s.onended = () => { clearTimeout(guard); done() }
  o.signal.addEventListener('abort', () => { try { s.stop() } catch { /* chưa chạy */ } clearTimeout(guard); done() }, { once: true })
  s.start()
})

// 1. Giọng thu sẵn đi kèm game: giống nhau trên mọi máy, không cần mạng ngoài.
type Pack = { index: Record<string, [number, number, number]>; data: ArrayBuffer }
let pack: Promise<Pack> | null = null
const loadPack = () => {
  pack ??= (async () => {
    const base = import.meta.env.BASE_URL
    const [i, d] = await Promise.all([fetch(`${base}voice/mc.json`), fetch(`${base}voice/mc.mp3`)])
    if (!i.ok || !d.ok) throw new Error('voice pack')
    return { index: await i.json(), data: await d.arrayBuffer() }
  })()
  pack.catch(() => { pack = null })
  return pack
}
export const preloadVoice = () => { loadPack().catch(() => {}) }
const clip: TtsProvider = {
  id: 'clip', label: 'Giọng thu sẵn của game',
  canSpeak: async (u) => { if (!u.id || !audio()) return false; try { return u.id in (await loadPack()).index } catch { return false } },
  speak: async (u, o) => {
    const p = await loadPack(), [at, len] = p.index[u.id!]
    await playBuffer(await audio()!.ctx.decodeAudioData(p.data.slice(at, at + len)), o)
  },
}

// 2. Dịch vụ TTS ngoài: khai báo VITE_TTS_ENDPOINT, nhận POST {text, rate} và trả về tệp âm thanh.
const endpoint = import.meta.env.VITE_TTS_ENDPOINT as string | undefined
export const hasHttpTts = !!endpoint
const http: TtsProvider = {
  id: 'http', label: 'Dịch vụ giọng đọc riêng',
  canSpeak: async () => hasHttpTts && !!audio(),
  speak: async (u, o) => {
    const r = await fetch(endpoint!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: u.text, rate: o.rate }), signal: o.signal })
    if (!r.ok) throw new Error(`tts ${r.status}`)
    await playBuffer(await audio()!.ctx.decodeAudioData(await r.arrayBuffer()), { ...o, rate: 1 })
  },
}

// 3. Giọng của trình duyệt hoặc hệ điều hành; nhiều máy không có giọng tiếng Việt.
export const viVoices = () => (typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('vi')))
const webspeech: TtsProvider = {
  id: 'webspeech', label: 'Giọng của thiết bị',
  canSpeak: async () => viVoices().length > 0,
  speak: (u, o) => new Promise((done, fail) => {
    const p = usePrefs.getState(), vs = viVoices(), s = new SpeechSynthesisUtterance(u.text)
    s.voice = vs.find((v) => v.name === p.webVoice) ?? vs[0]; s.lang = s.voice.lang
    s.rate = o.rate; s.volume = p.muteAll || !p.groups.voice.on ? 0 : p.groups.voice.vol
    const guard = setTimeout(() => { speechSynthesis.cancel(); done() }, 2500 + u.text.length * 130)
    s.onend = () => { clearTimeout(guard); done() }
    s.onerror = (e) => { clearTimeout(guard); if (e.error === 'canceled' || e.error === 'interrupted') done(); else fail(new Error(e.error)) }
    o.signal.addEventListener('abort', () => { clearTimeout(guard); speechSynthesis.cancel(); done() }, { once: true })
    speechSynthesis.speak(s)
  }),
}

export const PROVIDERS: TtsProvider[] = [http, clip, webspeech]
