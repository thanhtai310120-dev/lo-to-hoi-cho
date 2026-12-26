/**
 * Tài khoản chỉ gồm tên đăng nhập và mật khẩu, không hỏi email hay số điện thoại.
 * Supabase cần một địa chỉ email, nên máy tạo một địa chỉ giả từ mã băm của tên đăng nhập; không ai nhận thư ở địa chỉ đó.
 */
import { create } from 'zustand'
import { connect, OnlineError, rawClient, resetSession, rpc } from './backend'
import { useWallet } from '../games/wallet'

export type Profile = { id: string; username: string; display_name: string; xu: number }

export const normalizeUsername = (u: string) => u.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

export async function emailFor(username: string) {
  const bytes = new TextEncoder().encode(normalizeUsername(username))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40)
  return `u${hex}@nguoichoi.tro-choi-dan-gian-viet.github.io`
}

export function checkForm(username: string, password: string, confirm?: string) {
  const u = normalizeUsername(username)
  if (u.length < 3 || u.length > 20) return 'BAD_USERNAME'
  if (password.length < 6) return 'SHORT_PASSWORD'
  if (confirm !== undefined && confirm !== password) return 'PASSWORD_MISMATCH'
  return null
}

type State = { profile: Profile | null; ready: boolean }
export const useAccount = create<State>(() => ({ profile: null, ready: false }))

let syncing = false
function adopt(p: Profile | null) {
  useAccount.setState({ profile: p, ready: true })
  if (p) { syncing = true; useWallet.getState().set(Number(p.xu)); syncing = false }
}

const authError = (e: { message?: string; code?: string; status?: number } | null) => {
  const m = `${e?.code ?? ''} ${e?.message ?? ''}`
  if (/already|exists|registered/i.test(m)) return new OnlineError('USERNAME_TAKEN')
  if (/invalid|credentials/i.test(m)) return new OnlineError('BAD_LOGIN')
  if (/confirm/i.test(m)) return new OnlineError('CONFIRM_ON')
  if (e?.status === 429) return new OnlineError('TOO_MANY_SIGNINS')
  return new OnlineError(e?.status ? (e.message ?? 'SERVER_ERROR') : 'NETWORK')
}

export async function register(username: string, password: string, display?: string) {
  const bad = checkForm(username, password); if (bad) throw new OnlineError(bad)
  const c = await rawClient()
  const { data, error } = await c.auth.signUp({ email: await emailFor(username), password })
  if (error) throw authError(error)
  if (!data.session) throw new OnlineError('CONFIRM_ON')
  resetSession()
  let p = await rpc<Profile>('create_profile', { p_username: normalizeUsername(username), p_display: (display ?? username).trim() })
  // Mang số xu đang có của khách sang tài khoản mới.
  const xu = await rpc<number>('set_xu', { p_xu: useWallet.getState().xu }).catch(() => p.xu)
  p = { ...p, xu }
  adopt(p)
  return p
}

export async function login(username: string, password: string) {
  const bad = checkForm(username, password); if (bad) throw new OnlineError(bad)
  const c = await rawClient()
  const { error } = await c.auth.signInWithPassword({ email: await emailFor(username), password })
  if (error) throw authError(error)
  resetSession()
  const mine = await rpc<Profile | null>('my_profile', {})
  const p = mine?.id ? mine : await rpc<Profile>('create_profile', { p_username: normalizeUsername(username), p_display: username.trim() })
  adopt(p)
  return p
}

export async function logout() {
  const c = await rawClient()
  await c.auth.signOut().catch(() => undefined)
  resetSession()
  adopt(null)
  await connect().catch(() => undefined) // quay lại làm khách ẩn danh
}

export async function rename(display: string) {
  const p = await rpc<Profile>('set_display_name', { p_display: display })
  adopt(p)
  return p
}

/** Lúc mở web: phiên tài khoản còn hạn thì nạp lại hồ sơ và ví. */
export async function restoreAccount() {
  try {
    const c = await rawClient()
    const { data } = await c.auth.getSession()
    const u = data.session?.user
    if (!u || u.is_anonymous) return adopt(null)
    const p = await rpc<Profile | null>('my_profile', {})
    adopt(p?.id ? p : null)
  } catch { useAccount.setState({ ready: true }) }
}

// Ví đổi thì lưu lên tài khoản (gộp các thay đổi liền nhau).
let timer: ReturnType<typeof setTimeout> | undefined
useWallet.subscribe((w, prev) => {
  if (syncing || w.xu === prev.xu || !useAccount.getState().profile) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    rpc<number>('set_xu', { p_xu: useWallet.getState().xu })
      .then((xu) => useAccount.setState((s) => (s.profile ? { profile: { ...s.profile, xu } } : s)))
      .catch(() => undefined)
  }, 600)
})
