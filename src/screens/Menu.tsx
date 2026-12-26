import { useState } from 'react'
import { install, useInstall } from '../lib/install'
import { GamesGrid, WalletBadge } from '../games/ui/Pages'
import { isTableCode, savedTable, useTable } from '../games/online'
import { BookOpen, Clock3, Download, Info, Plus, Settings, Trash2, Wifi } from 'lucide-react'
import { Ball } from '../components/art'
import { GameForm } from '../components/GameForm'
import { MAX_CARDS, MAX_CARDS_EACH } from '../engine/cards'
import { botEntries } from '../engine/game'
import { MuteButton, Page, Row, Stepper } from '../components/ui'
import { onlineConfigured } from '../online/backend'
import { savedRoom, useOnline } from '../online/store'
import { useHistory } from '../store/history'
import { useLocal } from '../store/local'
import { usePrefs } from '../store/settings'
import { go, toast, useUI } from '../store/ui'

export function Home() {
  const canInstall = useInstall((s) => !!s.event), game = useLocal((s) => s.game), resumable = game && ['playing', 'paused', 'ready'].includes(game.status)
  const ghost = 'flex min-h-12 items-center justify-center rounded-2xl border-[1.5px] border-white/60 px-3 font-extrabold text-white hover:bg-white/10'
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4 py-5 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:content-center lg:items-start lg:gap-x-10 lg:py-10">
      <div className="flex items-center gap-2 lg:col-span-2">
        <WalletBadge />
        <span className="flex-1" />
        <MuteButton />
        <button className="icon-btn" onClick={() => useUI.getState().openSettings(true)} aria-label="Cài đặt"><Settings size={19} /></button>
      </div>
      <section className="relative overflow-hidden rounded-[28px] bg-[#c8102e] px-5 pt-6 pb-5 text-white shadow-[0_12px_26px_#c8102e44]">
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 size-40 opacity-35 [background:radial-gradient(circle,#f4b63f_0_18%,transparent_19%),radial-gradient(circle_at_50%_0%,#ffd5d5_0_22%,transparent_23%),radial-gradient(circle_at_100%_50%,#ffd5d5_0_22%,transparent_23%),radial-gradient(circle_at_50%_100%,#ffd5d5_0_22%,transparent_23%),radial-gradient(circle_at_0%_50%,#ffd5d5_0_22%,transparent_23%)]" />
        <p className="text-sm font-bold text-[#ffd98a]">Hội chợ Tết</p>
        <h1 className="font-slab text-[clamp(3.6rem,17vw,5.5rem)] leading-[.9]">Lô Tô</h1>
        <p className="mt-1 mb-5 text-[15px] text-[#ffe3e3]">MC hô câu vần, cả nhà cùng dò vé</p>
        <nav className="space-y-2.5" aria-label="Trình đơn chính">
          <button className="btn min-h-14 w-full bg-white text-lg text-[#c8102e] [--edge:#8a0b20]" onClick={() => go('modes')}>Bắt đầu chơi</button>
          {resumable && <button className={`${ghost} w-full`} onClick={() => go('play')}>Chơi tiếp ván dở</button>}
          {savedTable() && onlineConfigured && <button className={`${ghost} w-full`} onClick={() => { void useTable.getState().restore() }}>Trở lại bàn chơi Tết</button>}
          {savedRoom() && onlineConfigured && <button className={`${ghost} w-full`} onClick={() => { void useOnline.getState().restore() }}>Trở lại phòng online</button>}
          <div className="grid grid-cols-2 gap-2.5"><button className={ghost} onClick={() => go('create')}>Tạo phòng</button><button className={`${ghost} whitespace-nowrap`} onClick={() => go('join')}>Tham gia phòng</button></div>
        </nav>
      </section>
      <div className="flex flex-col gap-4">
        <GamesGrid />
        <div className="grid grid-cols-3 gap-2">
          {([[BookOpen, 'Hướng dẫn', () => go('guide')], [Clock3, 'Lịch sử', () => go('history')], [Info, 'Giới thiệu', () => go('about')]] as const).map(([I, t, f]) =>
            <button key={t} onClick={f} className="flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-[1.5px] border-line bg-white px-2 text-sm font-semibold"><I size={16} className="text-[#c8102e]" />{t}</button>)}
        </div>
        {canInstall && <button className="btn btn-soft w-full" onClick={() => void install()}><Download size={18} /> Cài thành app</button>}
      </div>
    </main>
  )
}

export function Modes() {
  const items = [
    { t: 'Chơi với máy', d: 'Một mình cũng vui: máy ngồi cùng, tự dò vé và tranh thắng với bạn. Không cần mạng.', f: () => go('solo'), n: 7 },
    { t: 'Chơi chung một máy', d: 'Cả nhà quây quanh một màn hình, mỗi người một vé, rủ thêm máy cho đông.', f: () => go('local'), n: 28 },
    { t: 'Chơi online', d: 'Mỗi người một điện thoại, vào chung một phòng bằng link, mỗi người mua nhiều vé, tối đa 50 vé.', f: () => go('create'), n: 55, online: true },
  ]
  return (
    <Page title="Chọn chế độ chơi">
      <ul className="space-y-4">
        {items.map((m) => (
          <li key={m.t} className="panel overflow-hidden">
            <button onClick={m.f} className="flex w-full items-center gap-4 p-4 text-left hover:bg-panel2 sm:p-5"><Ball n={m.n} className="w-16 shrink-0 sm:w-20" /><span><span className="block font-slab text-xl sm:text-2xl">{m.t}</span><span className="mt-1 block text-muted text-pretty">{m.d}</span></span></button>
            {m.online && <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:px-5"><button className="btn btn-gold btn-sm" onClick={() => go('create')}>Tạo phòng</button><button className="btn btn-soft btn-sm" onClick={() => go('join')}>Nhập mã phòng</button></div>}
          </li>))}
      </ul>
    </Page>
  )
}

export function SoloSetup() {
  const { game, setGame, name, bots, set } = usePrefs(), mine = game.cardsPerPlayer, foes = Math.min(bots, MAX_CARDS - mine)
  return (
    <Page title="Chơi với máy" back="modes">
      <section className="panel mb-4 divide-y divide-line px-5 py-2">
        <Row label="Số vé của bạn"><Stepper label="Số vé của bạn" value={mine} min={1} max={MAX_CARDS_EACH} unit="vé" onChange={(cardsPerPlayer) => setGame({ cardsPerPlayer })} /></Row>
        <Row label="Số máy chơi cùng" hint={`Mỗi máy một vé. Ván này có ${mine + foes} trên ${MAX_CARDS} vé.`}><Stepper label="Số máy chơi cùng" value={foes} min={0} max={MAX_CARDS - mine} unit="máy" onChange={(n) => set({ bots: n })} /></Row>
      </section>
      <div className="panel px-5 py-2"><GameForm scope="solo" value={game} onChange={setGame} /></div>
      <StickyGo onClick={() => { useLocal.getState().create('solo', [{ name: name.trim() || 'Bạn', cards: mine }, ...botEntries(foes)], { ...game, afterWin: 'stop', sound: true }); go('play') }}>Nhận vé</StickyGo>
    </Page>
  )
}
const StickyGo = ({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) =>
  <div className="sticky bottom-0 z-10 -mx-4 mt-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"><button className="btn btn-gold min-h-14 w-full text-lg" onClick={onClick} disabled={disabled}>{children}</button></div>

export function LocalSetup() {
  const { game, setGame, bots, set } = usePrefs(), last = useLocal((s) => s.entries).filter((e) => !e.bot)
  const [list, setList] = useState(() => last.length > 1 ? last : [{ name: 'Người chơi 1', cards: 1 }, { name: 'Người chơi 2', cards: 1 }])
  const used = list.reduce((n, p) => n + p.cards, 0), free = MAX_CARDS - used, foes = Math.max(0, Math.min(bots, free))
  const edit = (i: number, p: Partial<(typeof list)[0]>) => setList(list.map((x, k) => (k === i ? { ...x, ...p } : x)))
  return (
    <Page title="Chơi chung một máy" back="modes">
      <section className="panel mb-4 p-5">
        <h2 className="font-slab text-lg">Ai chơi ván này?</h2>
        <ul className="mt-3 space-y-3">
          {list.map((p, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <input className="field min-w-40 flex-1" value={p.name} maxLength={24} aria-label={`Tên người chơi ${i + 1}`} onChange={(e) => edit(i, { name: e.target.value })} />
              <Stepper label={`Số vé của ${p.name}`} value={p.cards} min={1} max={Math.min(MAX_CARDS_EACH, p.cards + free)} unit="vé" onChange={(cards) => edit(i, { cards })} />
              <button className="icon-btn disabled:opacity-30" disabled={list.length <= 2} onClick={() => setList(list.filter((_, k) => k !== i))} aria-label={`Bỏ ${p.name}`}><Trash2 size={18} /></button>
            </li>))}
        </ul>
        {free > 0 && <button className="btn btn-soft btn-sm mt-3" onClick={() => setList([...list, { name: `Người chơi ${list.length + 1}`, cards: 1 }])}><Plus size={17} /> Thêm người</button>}
        <div className="mt-3 border-t border-line"><Row label="Số máy chơi cùng" hint={`Mỗi máy một vé. Ván này có ${used + foes} trên ${MAX_CARDS} vé.`}><Stepper label="Số máy chơi cùng" value={foes} min={0} max={free} unit="máy" onChange={(n) => set({ bots: n })} /></Row></div>
      </section>
      <div className="panel px-5 py-2"><GameForm scope="local" value={game} onChange={setGame} /></div>
      <StickyGo onClick={() => {
        const names = list.map((p, i) => p.name.trim() || `Người chơi ${i + 1}`)
        if (new Set(names.map((n) => n.toLowerCase())).size < names.length) return toast('Có hai người trùng tên. Đổi một tên để dễ phân biệt nhé.', 'error')
        useLocal.getState().create('local', [...list.map((p, i) => ({ name: names[i], cards: p.cards })), ...botEntries(foes)], { ...game, sound: true }); go('play')
      }}>Chia vé cho {list.length} người</StickyGo>
    </Page>
  )
}

const NotConfigured = () => (
  <div className="panel p-5"><h2 className="flex items-center gap-2 font-slab text-lg"><Wifi size={20} /> Bản này chưa nối máy chủ online</h2>
    <p className="mt-2 text-muted text-pretty">Phòng online cần một dự án Supabase. Người cài đặt game làm theo mục “Thiết lập Supabase” trong README rồi triển khai lại là chơi được. Trong lúc chờ, bạn vẫn chơi được một mình hoặc chung một máy.</p>
    <button className="btn btn-gold mt-4" onClick={() => go('modes')}>Chọn chế độ khác</button></div>
)

export function CreateRoom() {
  const { game, setGame, name, set } = usePrefs(), busy = useOnline((s) => s.busy), [room, setRoom] = useState('')
  if (!onlineConfigured) return <Page title="Tạo phòng" back="modes"><NotConfigured /></Page>
  return (
    <Page title="Tạo phòng" back="modes">
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return toast('Nhập tên hiển thị trước đã.', 'error'); void useOnline.getState().create(room.trim() || `Phòng của ${name.trim()}`, name.trim(), { ...game, maxPlayers: MAX_CARDS, cardsPerPlayer: game.allowChoose ? MAX_CARDS_EACH : game.cardsPerPlayer }) }}>
        <section className="panel mb-4 space-y-4 p-5">
          <label className="block font-semibold">Tên của bạn<input className="field mt-1" value={name} maxLength={24} autoComplete="nickname" onChange={(e) => set({ name: e.target.value })} placeholder="Tên mọi người sẽ thấy" /></label>
          <label className="block font-semibold">Tên phòng<input className="field mt-1" value={room} maxLength={40} onChange={(e) => setRoom(e.target.value)} placeholder={name.trim() ? `Phòng của ${name.trim()}` : 'Hội lô tô nhà mình'} /></label>
        </section>
        <div className="panel px-5 py-2"><GameForm scope="online" value={game} onChange={setGame} /></div>
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 px-4 pb-4 pt-3"><button className="btn btn-gold min-h-14 w-full text-lg" disabled={busy}>{busy ? 'Đang tạo phòng…' : 'Tạo phòng'}</button></div>
      </form>
    </Page>
  )
}

export function JoinRoom({ code: given }: { code?: string }) {
  const { name, set } = usePrefs(), busy = useOnline((s) => s.busy), [code, setCode] = useState(given ?? ''), [cards, setCards] = useState(1)
  if (!onlineConfigured) return <Page title="Tham gia phòng" back="modes"><NotConfigured /></Page>
  return (
    <Page title="Tham gia phòng" back="modes">
      <form className="panel space-y-4 p-5" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return toast('Nhập tên hiển thị trước đã.', 'error')
        if (!/^[A-Z]+[- ]?\d{4}$/.test(code.trim())) return toast('Mã gồm một từ và 4 chữ số, ví dụ SEN-0482 hoặc TET-1234.', 'error')
        if (isTableCode(code)) void useTable.getState().join(code.trim(), name.trim()); else void useOnline.getState().join(code.trim(), name.trim(), cards)
      }}>
        <label className="block font-semibold">Tên của bạn<input className="field mt-1" value={name} maxLength={24} autoComplete="nickname" autoFocus={!!given} onChange={(e) => set({ name: e.target.value })} placeholder="Tên mọi người sẽ thấy" /></label>
        <label className="block font-semibold">Mã phòng<input className="field mt-1 text-center font-slab text-2xl tracking-wide" style={{ fontSize: 26, height: 64 }} value={code} maxLength={12} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SEN-0482" /></label>
        {!isTableCode(code) && <Row label="Số vé muốn mua" hint="Đổi được trong phòng chờ. Nếu phòng quy định số vé, game theo luật phòng."><Stepper label="Số vé muốn chơi" value={cards} min={1} max={MAX_CARDS_EACH} onChange={setCards} /></Row>}
        <button className="btn btn-gold min-h-14 w-full text-lg" disabled={busy}>{busy ? 'Đang vào phòng…' : 'Vào phòng'}</button>
      </form>
    </Page>
  )
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-6 font-slab text-xl first:mt-0">{children}</h2>
export function Guide() {
  return (
    <Page title="Hướng dẫn">
      <article className="panel space-y-3 p-5 leading-relaxed text-pretty sm:p-7">
        <H>Luật chơi trong một phút</H>
        <p>Vé nào cũng in đủ 60 số, chia thành 6 cột theo chục và 12 hàng ngang, mỗi hàng 5 số và 1 ô trống, 3 hàng một khối giống vé giấy. Thứ tự số trên mỗi vé mỗi khác. MC quay lồng và hô từng số, mỗi số chỉ ra một lần trong ván. Ai đủ hàng ngang trước thì thắng.</p>
        <H>Dò số cho nhanh</H>
        <p>Mỗi chục có một màu, giống nhau trên quả bóng, đầu cột và bảng số. Nghe số 34, nhìn cột 31–40 màu xanh dương. Đầu cột cần dò cũng sáng vàng lên. Nếu bạn bỏ lỡ số nào, vé sẽ báo còn sót mấy số.</p>
        <H>Điều kiện thắng</H>
        <ul className="list-disc space-y-1 pl-5"><li><b>Một, hai hoặc ba hàng:</b> đủ từng ấy hàng ngang, mỗi hàng 5 số, hàng nào cũng được.</li><li><b>Tùy chỉnh:</b> chọn từ 1 đến 11 hàng.</li><li>Không có luật “đủ cả vé”, vì vé nào cũng đủ 60 số nên mọi người sẽ xong cùng lúc.</li></ul>
        <H>Máy chơi cùng</H>
        <p>Thêm máy để ván đông vui hơn. Mỗi máy cầm một vé, tự dò và tự báo, dùng đúng luật như bạn. Một ván có tối đa 50 vé, tính cả vé của máy. Khi máy báo trước, bạn có 5 giây sau khi MC hô xong để dò và cùng báo.</p>
        <H>Đánh dấu và kinh</H>
        <p>Ở kiểu tự đánh dấu, bấm vào số vừa được gọi; bấm lần nữa để bỏ. Số chưa gọi thì không đánh dấu được. Khi vé đã đủ, nhấn <b>Kinh</b>. Game đối chiếu với các số đã gọi rồi mới công nhận.</p>
        <p><b>Luật hò Đợi:</b> khi một hàng chỉ còn thiếu một số, nút <b>Hò: Đợi!</b> hiện lên. Phải bấm nút này trước thì lúc ra số đó mới được kinh (cả khi để máy dò hộ). Cả phòng sẽ thấy bạn đang đợi số nào. Quên hò đợi thì ván đó không được kinh.</p>
        <p>Sau khi có người báo đúng, mọi người có 5 giây để cùng báo. Vì vậy một ván có thể có nhiều người thắng.</p>
        <H>Làm người quản trò</H>
        <p>Chọn “Người quản trò” ở mục Ai gọi số. Bạn có nút gọi số tiếp theo, đọc lại, tạm dừng và kết thúc ván. Con số luôn do máy bốc ngẫu nhiên, người quản trò không chọn được.</p>
        <H>Chơi online</H>
        <p>Tạo phòng rồi gửi link hoặc mã cho bạn bè. Ai vào lúc ván đang chơi sẽ xem ván đó và được chia vé ở ván sau. Rớt mạng thì mở lại trang là về đúng chỗ. Nếu chủ phòng mất kết nối quá 45 giây, người vào sớm nhất sẽ thay làm quản trò.</p>
      </article>
    </Page>
  )
}
export function About() {
  return (
    <Page title="Giới thiệu">
      <article className="panel space-y-3 p-5 leading-relaxed text-pretty sm:p-7">
        <p>Lô Tô – Hội Chợ Việt Nam mang sân khấu lô tô ở các gánh hội chợ lên màn hình: có lồng bóng, có vé giấy in màu, có MC hô số bằng câu vần.</p>
        <p>60 câu hô, lời dẫn, nhạc nền và hình vẽ trong game đều được sáng tác riêng. Đây là trò chơi giải trí, không có đặt cược hay quy đổi tiền.</p>
        <p className="text-sm text-muted">Giọng MC thu sẵn được tổng hợp bằng mô hình Piper “vais1000”, huấn luyện từ bộ dữ liệu VAIS-1000, giấy phép CC BY 4.0. Phông chữ Alfa Slab One và Be Vietnam Pro, giấy phép SIL OFL. Biểu tượng Lucide, giấy phép ISC.</p>
      </article>
    </Page>
  )
}

const dur = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} giây` : `${Math.floor(s / 60)} phút ${s % 60} giây` }
export function HistoryPage() {
  const { items, clear } = useHistory(), [open, setOpen] = useState<string | null>(null), [sure, setSure] = useState(false)
  return (
    <Page title="Lịch sử">
      {!items.length ? <div className="panel p-6"><p className="text-muted">Chưa có ván nào. Chơi xong một ván, kết quả sẽ được lưu ở đây trên máy này.</p><button className="btn btn-gold mt-4" onClick={() => go('modes')}>Chơi ván đầu tiên</button></div> : <>
        <ul className="space-y-3">{items.map((h) => (
          <li key={h.id} className="panel">
            <button className="w-full p-4 text-left" aria-expanded={open === h.id} onClick={() => setOpen(open === h.id ? null : h.id)}>
              <span className="flex flex-wrap items-baseline justify-between gap-x-3"><b>{h.winners.length ? `${[...new Set(h.winners.map((w) => w.name))].join(', ')} thắng` : 'Không có người thắng'}</b><time className="text-sm text-muted">{new Date(h.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</time></span>
              <span className="text-sm text-muted">{h.title}, {h.rule.toLowerCase()}, gọi {h.calledCount} số trong {dur(h.durationMs)}</span>
            </button>
            {open === h.id && <div className="border-t border-line p-4 text-sm"><p>Người chơi: {h.players.join(', ')}</p>{h.winners.map((w, i) => <p key={i}>{w.name} đủ ở lượt {w.index}, số {w.number}</p>)}
              <div className="mt-3 flex flex-wrap gap-1">{h.called.map((n) => <Ball key={n} n={n} className="w-8" />)}</div></div>}
          </li>))}</ul>
        <button className="btn btn-soft btn-sm mt-4" onClick={() => { if (sure) clear(); setSure(!sure) }}><Trash2 size={17} /> {sure ? 'Nhấn lần nữa để xóa hết' : 'Xóa lịch sử'}</button></>}
    </Page>
  )
}
