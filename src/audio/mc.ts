/** MC: chọn lời dẫn, đọc lần lượt, hiện phụ đề. Câu mới luôn ngắt câu cũ nên không bao giờ chồng tiếng. */
import { create } from 'zustand'
import lines from '../data/lines.json'
import calls from '../data/calls.json'
import { readNumber } from '../data/numbers'
import { personaOf } from '../data/personas'
import type { PersonaId } from '../engine/types'
import { usePrefs } from '../store/settings'
import { audible, duckMusic } from './engine'
import { PROVIDERS, type TtsProvider, type Utterance } from './tts'

export type LineKind = keyof typeof lines
interface McState { caption: string; speaking: boolean; engine: TtsProvider['id'] | 'caption' }
export const useMc = create<McState>(() => ({ caption: '', speaking: false, engine: 'caption' }))

const last: Partial<Record<LineKind, number>> = {}
function pick(kind: LineKind): Utterance {
  const arr = lines[kind]
  let i = Math.floor(Math.random() * arr.length)
  if (arr.length > 1 && i === last[kind]) i = (i + 1) % arr.length
  last[kind] = i
  return { id: `${kind}-${i}`, text: arr[i] }
}

let current: AbortController | null = null
export function hush() { current?.abort(); current = null; duckMusic(false); useMc.setState({ speaking: false }) }

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((r) => {
  if (signal.aborted) return r()
  const t = setTimeout(r, ms); signal.addEventListener('abort', () => { clearTimeout(t); r() }, { once: true })
})

async function order(): Promise<TtsProvider[]> {
  const e = usePrefs.getState().voiceEngine
  if (e === 'off' || !audible('voice')) return []
  if (e === 'auto') return PROVIDERS
  return [...PROVIDERS.filter((p) => p.id === e), ...PROVIDERS.filter((p) => p.id !== e)]
}

async function speak(list: Utterance[], rate: number): Promise<void> {
  current?.abort()
  const me = (current = new AbortController()), { signal } = me
  duckMusic(true); useMc.setState({ speaking: true })
  for (const u of list) {
    if (signal.aborted) break
    useMc.setState({ caption: u.text })
    let spoken = false
    for (const p of await order()) {
      if (signal.aborted) break
      if (!(await p.canSpeak(u))) continue
      if (signal.aborted) break
      try { useMc.setState({ engine: p.id }); await p.speak(u, { rate, signal }); spoken = true; break } catch { /* thử bộ đọc kế tiếp */ }
    }
    // Không có giọng nào dùng được: vẫn hiện phụ đề đủ lâu để đọc.
    if (!spoken && !signal.aborted) { useMc.setState({ engine: 'caption' }); await sleep(Math.min(2600, 500 + u.text.length * 22), signal) }
    if (!signal.aborted) await sleep(90, signal)
  }
  if (current === me) { current = null; duckMusic(false); useMc.setState({ speaking: false }) }
}

const num = (n: number): Utterance => ({ id: `num-${n}`, text: `Con số ${readNumber(n)}!` })

export const mc = {
  say: (kind: LineKind, persona: PersonaId) => speak([pick(kind)], personaOf(persona).rate),
  /** quick: ván gọi nhanh, bỏ câu hô để kịp nhịp. */
  call: (n: number, persona: PersonaId, o: { quick: boolean; tense: boolean }) => {
    const p = personaOf(persona), rhyme = p.rhyme && usePrefs.getState().callStyle === 'rhyme' && !o.quick
    const list: Utterance[] = rhyme ? [{ id: `call-${n}`, text: calls[n - 1] }, num(n)]
      : [...(!o.quick && Math.random() < p.intro ? [pick('intro')] : []), num(n)]
    if (!o.quick) { if (o.tense && Math.random() < 0.3) list.push(pick('tense')); else if (Math.random() < p.after) list.push(pick('after')) }
    return speak(list, p.rate)
  },
  repeat: (n: number, persona: PersonaId) => speak([num(n), num(n)], personaOf(persona).rate * 0.95),
  win: async (names: string[], persona: PersonaId) => {
    const p = personaOf(persona), named = `Xin chúc mừng ${names.join(', ')}!`
    // Tên người chơi không có trong giọng thu sẵn: thiết bị có giọng Việt thì đọc, không thì chỉ hiện phụ đề.
    await speak([pick('win'), { text: named }], p.rate)
  },
}
