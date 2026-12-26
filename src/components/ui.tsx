import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Minus, Plus, Settings, Volume2, VolumeX, X } from 'lucide-react'
import { usePrefs } from '../store/settings'
import { go, useUI } from '../store/ui'

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-panel2 p-1">
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
          className={`${options.length > 3 ? 'basis-[40%] min-[440px]:basis-0' : 'basis-0'} grow whitespace-nowrap rounded-lg px-2 min-h-11 text-sm font-semibold ${value === o.v ? 'bg-[linear-gradient(#fff2b8,#f8d264_35%,#e0a42c_65%,#b97a16)] text-[#5a0a12] font-extrabold' : 'text-ink hover:bg-white/10'}`}>{o.t}</button>))}
    </div>
  )
}
export function Stepper({ value, min, max, onChange, unit, label, step = 1 }: { value: number; min: number; max: number; onChange: (n: number) => void; unit?: string; label: string; step?: number }) {
  // Ô số gõ tay được: gõ xong (rời ô hoặc nhấn Enter) thì lấy số trong khoảng cho phép.
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = Math.round(Number(draft.replace(/[^0-9-]/g, '')))
    setDraft(null)
    if (draft.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
  }
  const width = `${Math.max(2, String(max).length) + 1}ch`
  return (
    <div className="inline-flex items-center rounded-xl bg-panel2 p-1" role="group" aria-label={label}>
      <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-panel disabled:opacity-30" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label="Bớt"><Minus size={18} /></button>
      <label className="flex min-w-16 cursor-text items-center justify-center gap-1 rounded-lg px-1 focus-within:bg-panel focus-within:ring-2 focus-within:ring-gold">
        <input type="text" inputMode="numeric" enterKeyHint="done" aria-label={`${label} (gõ số từ ${min} đến ${max})`} value={draft ?? String(value)}
          placeholder={String(value)} onFocus={() => setDraft('')}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, String(max).length))}
          onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur() } }}
          className="bg-transparent text-center font-extrabold tabular-nums outline-none placeholder:text-paper/45" style={{ width }} />
        {unit && <span className="font-semibold whitespace-nowrap text-muted">{unit}</span>}
      </label>
      <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-panel disabled:opacity-30" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label="Thêm"><Plus size={18} /></button>
    </div>
  )
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="grid h-11 w-14 shrink-0 place-items-center">
      <span className={`relative block h-7 w-12 rounded-full transition-colors ${on ? 'bg-[#e0a42c]' : 'bg-panel2 ring-2 ring-line ring-inset'}`}>
        <span className={`absolute top-1 size-5 rounded-full transition-[left] ${on ? 'left-6 bg-plum' : 'left-1 bg-muted'}`} />
      </span>
    </button>
  )
}
export const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
    <div className="min-w-40 flex-1"><p className="font-semibold">{label}</p>{hint && <p className="text-sm text-muted text-pretty">{hint}</p>}</div>{children}
  </div>
)
export const Block = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="py-3"><p className="font-semibold">{label}</p>{hint && <p className="text-sm text-muted text-pretty">{hint}</p>}<div className="mt-2">{children}</div></div>
)

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-label={title}
      className={`enter m-auto w-[calc(100%-1.5rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[92dvh] overflow-hidden rounded-2xl bg-panel text-ink backdrop:bg-[#0a0103cc] p-0`}>
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line py-2 pl-5 pr-2"><h2 className="font-slab text-xl">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Đóng"><X size={20} /></button></header>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
      </div>
    </dialog>
  )
}

export const MuteButton = () => {
  const { muteAll, set } = usePrefs()
  return <button className="icon-btn" onClick={() => set({ muteAll: !muteAll })} aria-label={muteAll ? 'Bật lại âm thanh' : 'Tắt mọi âm thanh'} aria-pressed={muteAll}>{muteAll ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
}
export const SettingsButton = () => <button className="icon-btn" onClick={() => useUI.getState().openSettings(true)} aria-label="Cài đặt"><Settings size={20} /></button>

/** Khung cho các trang phụ. */
export const Page = ({ title, back = 'home', children, wide, onBack }: { title: string; back?: 'home' | 'modes'; children: ReactNode; wide?: boolean; onBack?: () => void }) => (
  <div className={`mx-auto min-h-dvh px-4 pb-12 pt-3 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
    <header className="mb-4 flex items-center gap-3">
      <button className="icon-btn" onClick={onBack ?? (() => go(back))} aria-label="Quay lại"><ArrowLeft size={20} /></button>
      <h1 className="title-gold min-w-0 flex-1 text-[22px] leading-tight sm:text-3xl">{title}</h1><MuteButton /><SettingsButton />
    </header>
    {children}
  </div>
)
export const Toasts = () => {
  const ts = useUI((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[100] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite" popover="manual" ref={(el) => { if (el && ts.length) { try { el.hidePopover(); } catch { /* chưa mở */ } try { el.showPopover() } catch { /* trình duyệt cũ */ } } }}
      style={{ background: 'none', border: 0, margin: 0, width: '100%', maxWidth: 'none', display: ts.length ? undefined : 'none' }}>
      {ts.map((t) => <p key={t.id} className={`enter flex max-w-md items-center gap-2 rounded-2xl bg-[#2a0308] px-4 py-3 text-sm font-semibold text-[#fff4dc] shadow-[inset_0_0_0_1.5px_#b8862f,0_8px_18px_#0009]`}>{t.kind === 'error' && <b className="text-[#f4b63f]">Chưa được.</b>}{t.kind === 'good' && <b className="text-[#7ee2a8]">Xong.</b>}<span>{t.text}</span></p>)}
    </div>
  )
}
