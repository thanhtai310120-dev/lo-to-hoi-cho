/** Ví xu chung của người chơi trên máy này: thắng thua ở trò nào cũng cộng trừ vào đây. Xu chỉ để chơi vui, không đổi ra tiền. */
import { create } from 'zustand'
const KEY = 'tet-wallet', START = 1000
const read = () => { try { const n = Number(JSON.parse(localStorage.getItem(KEY) ?? 'null')?.xu); return Number.isFinite(n) ? Math.max(0, Math.round(n)) : START } catch { return START } }
const write = (xu: number) => { try { localStorage.setItem(KEY, JSON.stringify({ xu })) } catch { /* trình duyệt chặn lưu */ } }
/** Ván nào đã cộng vào ví rồi (để không cộng hai lần). */
const done = new Set<string>()
export const useWallet = create<{ xu: number; settle(key: string, xu: number): void; lixi(): void; set(xu: number): void }>((set) => ({
  xu: read(),
  settle: (key, xu) => { if (done.has(key)) return; done.add(key); const v = Math.max(0, Math.round(xu)); write(v); set({ xu: v }) },
  lixi: () => { write(START); set({ xu: START }) },
  set: (xu) => { const v = Math.max(0, Math.round(xu)); write(v); set({ xu: v }) },
}))
/** Số xu mang vào bàn: hết xu thì được lì xì lại 1.000. */
export const walletXu = () => { const w = useWallet.getState(); if (w.xu <= 0) w.lixi(); return useWallet.getState().xu }
addEventListener('storage', (e) => { if (e.key === KEY) useWallet.setState({ xu: read() }) })
