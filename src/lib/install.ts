/** Cài web thành app. Chỉ dùng khi chạy trên tên miền riêng, không dùng khi game được nhúng trong trang khác. */
import { create } from 'zustand'
interface PromptEvent extends Event { prompt(): Promise<void> }
export const useInstall = create<{ event: PromptEvent | null }>(() => ({ event: null }))
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ event: e as PromptEvent }) })
addEventListener('appinstalled', () => useInstall.setState({ event: null }))
export const install = async () => { const e = useInstall.getState().event; if (e) { await e.prompt(); useInstall.setState({ event: null }) } }
if (import.meta.env.PROD && self === top && /^https?:$/.test(location.protocol)) navigator.serviceWorker?.register('./sw.js').catch(() => {})
