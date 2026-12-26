import { create } from 'zustand'

export type Route =
  | { page: 'home' } | { page: 'modes' } | { page: 'solo' } | { page: 'local' } | { page: 'create' }
  | { page: 'join'; code?: string } | { page: 'room' } | { page: 'g'; game: string } | { page: 'gplay' } | { page: 'table' } | { page: 'play' } | { page: 'guide' } | { page: 'about' } | { page: 'history' } | { page: 'account' }

const parse = (): Route => {
  // Dạng #trang hoặc #join-SEN-0482: chỉ dùng chữ, số và gạch nối để link chép đi đâu cũng mở đúng.
  const [, page, arg] = /^#\/?([a-z]*)[-/]?(.*)$/i.exec(location.hash) ?? []
  const pages = ['modes', 'solo', 'local', 'create', 'room', 'play', 'guide', 'about', 'history', 'account']
  if (page === 'join') return { page, code: arg ? decodeURIComponent(arg).toUpperCase() : undefined }
  if (page === 'g' && arg) return { page, game: arg }
  if (page === 'gplay' || page === 'table') return { page }
  return { page: pages.includes(page) ? page : 'home' } as Route
}

interface UI {
  route: Route
  settingsOpen: boolean
  toasts: { id: number; text: string; kind: 'info' | 'error' | 'good' }[]
  toast: (text: string, kind?: 'info' | 'error' | 'good') => void
  openSettings: (v: boolean) => void
}
let tid = 0
export const useUI = create<UI>((set) => ({
  route: parse(), settingsOpen: false, toasts: [],
  toast: (text, kind = 'info') => {
    const id = ++tid
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text, kind }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3800)
  },
  openSettings: (settingsOpen) => set({ settingsOpen }),
}))
addEventListener('hashchange', () => { useUI.setState({ route: parse() }); scrollTo(0, 0) })

export const go = (page: Route['page'], arg?: string) => { location.hash = `${page}${arg ? `-${arg}` : ''}` }
export const toast = (text: string, kind?: 'info' | 'error' | 'good') => useUI.getState().toast(text, kind)
