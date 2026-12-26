import { useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { Page } from '../components/ui'
import { checkForm, login, logout, register, rename, useAccount } from '../online/account'
import { errorText, onlineConfigured } from '../online/backend'
import { usePrefs } from '../store/settings'
import { go, toast } from '../store/ui'
import { useWallet } from '../games/wallet'

export function AccountPage() {
  const profile = useAccount((s) => s.profile)
  return <Page title={profile ? 'Tài khoản của bạn' : 'Đăng nhập'}>{profile ? <Signed /> : <AuthForm />}</Page>
}

function AuthForm() {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [u, setU] = useState(''), [p, setP] = useState(''), [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const reg = tab === 'register'
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const bad = checkForm(u, p, reg ? p2 : undefined)
    if (bad) return setErr(errorText(bad))
    setBusy(true); setErr('')
    try {
      const prof = reg ? await register(u, p) : await login(u, p)
      usePrefs.getState().set({ name: prof.display_name })
      toast(reg ? `Đã tạo tài khoản ${prof.display_name}.` : `Chào ${prof.display_name}!`, 'good')
      go('home')
    } catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }
  if (!onlineConfigured) return <p className="panel p-5">Bản này chưa nối máy chủ nên chưa đăng nhập được. Bạn vẫn chơi được với tư cách khách.</p>
  return (
    <div className="mx-auto max-w-md">
      <p className="mb-5 text-center text-muted">Giữ ví xu và tên chơi khi đổi máy. Chỉ cần tên và mật khẩu.</p>
      <form className="panel p-4 sm:p-5" onSubmit={submit} noValidate>
        <div role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-panel2 p-1">
          {(['login', 'register'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr('') }}
              className={`min-h-11 rounded-xl font-extrabold ${tab === t ? 'btn-gold' : 'text-muted hover:text-ink'}`}>{t === 'login' ? 'Đăng nhập' : 'Đăng ký'}</button>))}
        </div>
        <div className="space-y-3">
          <label className="block text-sm font-extrabold">Tên đăng nhập
            <input className="field mt-1.5" autoComplete="username" autoCapitalize="none" maxLength={20} value={u} onChange={(e) => setU(e.target.value)} placeholder="Ví dụ: Tài Xinh Đẹp" /></label>
          <label className="block text-sm font-extrabold">Mật khẩu
            <input className="field mt-1.5" type="password" autoComplete={reg ? 'new-password' : 'current-password'} value={p} onChange={(e) => setP(e.target.value)} placeholder="Ít nhất 6 ký tự" /></label>
          {reg && <label className="block text-sm font-extrabold">Nhập lại mật khẩu
            <input className="field mt-1.5" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></label>}
          {reg && <p className="text-xs leading-relaxed text-muted">Không cần số điện thoại hay email. Nhớ kỹ tên và mật khẩu: quên thì không lấy lại được. Xu đang có trong ví sẽ chuyển vào tài khoản mới.</p>}
          {err && <p role="alert" className="rounded-xl bg-[#2a0308] px-3 py-2 text-sm font-semibold text-[#ffb3bb] shadow-[inset_0_0_0_1px_#ff6b7a88]">{err}</p>}
          <button className="btn btn-gold min-h-13 w-full text-lg" disabled={busy}>{busy ? 'Đang xử lý…' : reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
        </div>
      </form>
      <div className="rule-gold my-5 text-xs text-muted">hoặc</div>
      <button className="btn btn-soft w-full" onClick={() => go('home')}>Chơi luôn với tư cách khách</button>
      <p className="mt-2 text-center text-xs text-muted">Khách vào phòng bằng link, chỉ cần nhập tên</p>
    </div>
  )
}

function Signed() {
  const profile = useAccount((s) => s.profile)!, xu = useWallet((w) => w.xu)
  const [name, setName] = useState(profile.display_name), [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { const p = await rename(name); usePrefs.getState().set({ name: p.display_name }); toast('Đã đổi tên hiển thị.', 'good') }
    catch (x) { toast(x instanceof Error ? x.message : String(x), 'error') } finally { setBusy(false) }
  }
  const out = async () => { setBusy(true); await logout(); setBusy(false); toast('Đã đăng xuất. Bạn đang chơi với tư cách khách.'); go('home') }
  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="panel flex items-center gap-4 p-5">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#c8102e] shadow-[0_0_0_3px_#f3c96a]"><UserRound size={30} /></span>
        <div className="min-w-0">
          <p className="truncate font-slab text-2xl font-black">{profile.display_name}</p>
          <p className="text-sm text-muted">Tên đăng nhập: {profile.username}</p>
          <p className="mt-1 flex items-center gap-1.5 font-extrabold"><i className="coin" />{xu.toLocaleString('vi-VN')} xu</p>
        </div>
      </section>
      <section className="panel space-y-2 p-5">
        <label className="block text-sm font-extrabold">Tên hiển thị khi vào phòng
          <input className="field mt-1.5" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn btn-gold w-full" disabled={busy || !name.trim() || name.trim() === profile.display_name} onClick={() => void save()}>Lưu tên</button>
      </section>
      <button className="btn btn-soft w-full" disabled={busy} onClick={() => void out()}><LogOut size={18} /> Đăng xuất</button>
    </div>
  )
}
