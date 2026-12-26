import { useEffect, useState } from 'react'
import { Bot, Plus, Trash2, Wifi, WifiOff } from 'lucide-react'
import { Page, Row, Segmented, Stepper } from '../../components/ui'
import { onlineConfigured } from '../../online/backend'
import { usePrefs } from '../../store/settings'
import { go, toast } from '../../store/ui'
import { inviteLink } from '../../screens/Lobby'
import type { GameId, Seat, Settings } from '../core/types'
import { engineOf } from '../registry'
import { META, GAME_ORDER, type Field, type Meta } from '../meta'
import { localDue, useLocalGame } from '../local'
import { useTable } from '../online'
import { useWallet } from '../wallet'
import { BOARDS } from './boards'
import { GameIcon } from './GameIcon'
import { GameShell, TableLobby, useNow } from './Shell'

const BOT_NAMES = ['Máy Tí', 'Máy Sửu', 'Máy Dần', 'Máy Mão', 'Máy Thìn', 'Máy Tỵ', 'Máy Ngọ', 'Máy Mùi', 'Máy Thân']
const uid = () => Math.random().toString(36).slice(2)
const Rules = ({ m }: { m: Meta }) => <>{m.rules.map((r, i) => <p key={i}>{r}</p>)}</>

/** Lưới trò chơi Tết ở trang chủ. */
export function WalletBadge() {
  const xu = useWallet((w) => w.xu)
  return <span className="xu-badge text-sm" title="Ví xu dùng chung cho mọi trò, chỉ để chơi vui"><i className="coin" />Ví {xu.toLocaleString('vi-VN')}</span>
}
export function GamesGrid() {
  return (
    <section className="w-full max-w-md lg:max-w-2xl" aria-label="Trò chơi ngày Tết">
      <div className="felt rounded-3xl px-3 pt-3 pb-4">
        <h2 className="mb-3 flex items-center justify-between gap-2 px-1 font-slab text-xl text-[#f6d98b]">Trò chơi ngày Tết <WalletBadge /></h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {GAME_ORDER.map((id) => { const m = META[id], ready = !!engineOf(id); return (
            <li key={id}><button disabled={!ready} onClick={() => go('g', id)} className="group flex min-h-[68px] w-full items-center gap-2.5 rounded-2xl bg-[linear-gradient(#2c0911,#1c060b)] p-2 text-left text-[#fbf1dc] shadow-[inset_0_0_0_1px_#e2b04a44,0_4px_10px_#0007] transition hover:shadow-[inset_0_0_0_1.5px_#f6d98b,0_6px_16px_#000a] active:scale-[.98] disabled:opacity-55">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl shadow-[inset_0_0_0_2px_#ffffff40,0_3px_6px_#0006] transition group-hover:-rotate-3" style={{ background: m.color }}><GameIcon id={id} className="size-10" /></span>
              <span className="min-w-0"><b className="block leading-tight">{m.title}</b><span className="text-[11px] text-[#dcb99a]">{ready ? `${m.seats[0] === m.seats[1] ? m.seats[0] : `${m.seats[0]}–${m.seats[1]}`} người` : 'Sắp có'}</span></span>
            </button></li>) })}
        </ul>
      </div>
    </section>
  )
}

function FieldInput({ f, value, onChange }: { f: Field; value: Settings; onChange: (s: Settings) => void }) {
  return f.options ? <Segmented label={f.label} value={String(value[f.key] ?? f.options[0].v)} options={f.options} onChange={(x) => onChange({ ...value, [f.key]: x })} />
    : <Stepper label={f.label} step={f.step} value={Number(value[f.key])} min={f.min ?? 0} max={f.max ?? 100} unit={f.unit} onChange={(n) => onChange({ ...value, [f.key]: n })} />
}
function SettingsFields({ m, value, onChange }: { m: Meta; value: Settings; onChange: (s: Settings) => void }) {
  return <>{m.fields.map((f) => <Row key={f.key} label={f.label} hint={f.hint}><FieldInput f={f} value={value} onChange={onChange} /></Row>)}</>
}
/** Chỉnh nhanh cho ván sau trong bảng kết quả: ai làm cái, hoặc mức cược của bàn (trò không có nhà cái). */
function NextHand({ m, value, onChange }: { m: Meta; value: Settings; onChange: (s: Settings) => void }) {
  const hasCai = m.fields.some((f) => f.key === 'cai'), list = m.fields.filter((f) => (hasCai ? f.key === 'cai' : f.key === 'bet'))
  if (!list.length) return null
  return <div className="space-y-2"><p className="text-sm font-bold text-muted">Ván sau</p>{list.map((f) => <div key={f.key} className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">{f.label}</span><FieldInput f={f} value={value} onChange={onChange} /></div>)}</div>
}

export function GameSetup({ game }: { game: string }) {
  const E = engineOf(game), m = META[game as GameId]
  const { name, set } = usePrefs(), table = useTable()
  const [mode, setMode] = useState<'solo' | 'local' | 'online'>('solo'), [settings, setSettings] = useState<Settings>(() => E?.defaults ?? {})
  const [bots, setBots] = useState(() => Math.max(m ? m.seats[1] - 1 : 1, 1)), [people, setPeople] = useState(['Người chơi 1', 'Người chơi 2']), [room, setRoom] = useState('')
  if (!E || !m) return <Page title="Trò chơi"><p className="panel p-5">Trò này đang được làm, bạn quay lại sau nhé.</p></Page>
  const max = m.seats[1], min = Math.max(E.min, 1), me = name.trim() || 'Bạn'
  const begin = (humans: string[], nBots: number) => {
    const seats: Seat[] = [...humans.map((n) => ({ id: uid(), name: n, bot: false, chips: 1000 })), ...BOT_NAMES.slice(0, nBots).map((n) => ({ id: uid(), name: n, bot: true, chips: 1000 }))]
    if (seats.length < E.min) return toast(`Cần ít nhất ${E.min} người hoặc máy.`, 'error')
    useLocalGame.getState().begin(E.id, humans.length > 1 ? 'local' : 'solo', seats, settings); go('gplay')
  }
  const localBots = Math.min(bots, max - people.length)
  return (
    <Page title={m.title} back="home">
      <div className="felt mb-4 flex items-center gap-4 rounded-3xl p-4 pr-5">
        <span className="grid size-20 shrink-0 place-items-center rounded-2xl shadow-[inset_0_0_0_2px_#ffffff45,0_0_0_3px_#e2b04a,0_8px_18px_#000a]" style={{ background: m.color }}><GameIcon id={m.id} className="size-16" /></span>
        <div className="min-w-0"><p className="text-pretty text-[#fbf1dc]">{m.blurb}</p><p className="mt-2"><WalletBadge /></p></div>
      </div>
      <p className="mb-3 text-sm text-muted">{mode === 'local' ? 'Chơi chung một máy thì mỗi người tạm có 1.000 xu, không tính vào ví.' : 'Thắng thua ván nào cũng cộng trừ vào ví, dùng chung cho mọi trò.'}</p>
      <Segmented label="Cách chơi" value={mode} onChange={setMode} options={[{ v: 'solo', t: 'Chơi với máy' }, { v: 'local', t: 'Chung một máy' }, { v: 'online', t: 'Chơi online' }]} />
      <section className="panel mt-3 divide-y divide-line px-5 py-2">
        {mode === 'solo' && <><Row label="Tên của bạn"><input className="field max-w-52" value={name} maxLength={24} onChange={(e) => set({ name: e.target.value })} placeholder="Bạn" /></Row>
          <Row label="Số máy chơi cùng"><Stepper label="Số máy chơi cùng" value={Math.min(bots, max - 1)} min={Math.max(0, min - 1)} max={max - 1} unit="máy" onChange={setBots} /></Row></>}
        {mode === 'local' && <div className="py-3"><p className="font-semibold">Ai chơi?</p>
          {E.hidden && <p className="text-sm text-muted">Bài được che khi đổi người, chuyền máy cho nhau là được.</p>}
          <ul className="mt-2 space-y-2">{people.map((p, i) => <li key={i} className="flex gap-2"><input className="field flex-1" value={p} maxLength={24} aria-label={`Tên người chơi ${i + 1}`} onChange={(e) => setPeople(people.map((x, k) => (k === i ? e.target.value : x)))} />
            <button className="icon-btn" disabled={people.length <= 2} onClick={() => setPeople(people.filter((_, k) => k !== i))} aria-label="Bỏ người này"><Trash2 size={17} /></button></li>)}</ul>
          {people.length < max && <button className="btn btn-soft btn-sm mt-2" onClick={() => setPeople([...people, `Người chơi ${people.length + 1}`])}><Plus size={16} /> Thêm người</button>}
          {max - people.length > 0 && <Row label="Thêm máy chơi cùng"><Stepper label="Thêm máy" value={localBots} min={0} max={max - people.length} unit="máy" onChange={setBots} /></Row>}</div>}
        {mode === 'online' && (onlineConfigured ? <>
          <Row label="Tên của bạn"><input className="field max-w-52" value={name} maxLength={24} onChange={(e) => set({ name: e.target.value })} placeholder="Tên mọi người sẽ thấy" /></Row>
          <Row label="Tên bàn"><input className="field max-w-52" value={room} maxLength={40} onChange={(e) => setRoom(e.target.value)} placeholder={`Bàn ${m.title}`} /></Row>
          <p className="py-3 text-sm text-muted">Tạo bàn rồi gửi link mời. Thiếu người thì thêm máy. Có mã bàn của bạn bè? Vào <button className="font-semibold text-[var(--link)] underline" onClick={() => go('join')}>Tham gia phòng</button>.</p>
        </> : <p className="py-3 text-muted">Bản này chưa nối máy chủ online.</p>)}
        <SettingsFields m={m} value={settings} onChange={setSettings} />
      </section>
      <details className="panel mt-3 p-5"><summary className="cursor-pointer font-slab text-lg">Luật chơi</summary><div className="mt-2 space-y-2 text-sm leading-relaxed text-pretty"><Rules m={m} /></div></details>
      <div className="sticky bottom-0 -mx-4 mt-3 px-4 pb-4 pt-2">
        {mode === 'solo' && <button className="btn btn-gold min-h-14 w-full text-lg" onClick={() => begin([me], Math.min(bots, max - 1))}>Vào bàn</button>}
        {mode === 'local' && <button className="btn btn-gold min-h-14 w-full text-lg" onClick={() => {
          const names = people.map((p, i) => p.trim() || `Người chơi ${i + 1}`); if (new Set(names.map((n) => n.toLowerCase())).size < names.length) return toast('Có hai người trùng tên.', 'error'); begin(names, localBots)
        }}>Vào bàn</button>}
        {mode === 'online' && onlineConfigured && <button className="btn btn-gold min-h-14 w-full text-lg" disabled={table.busy} onClick={() => { if (!name.trim()) return toast('Nhập tên của bạn trước đã.', 'error'); void table.create(E.id, room.trim() || `Bàn ${m.title} của ${name.trim()}`, name.trim(), settings) }}>{table.busy ? 'Đang tạo bàn…' : 'Tạo bàn'}</button>}
      </div>
    </Page>
  )
}

/** Ván trên máy này. Bài giấu thì che màn hình khi đổi người cầm máy. */
export function LocalGame() {
  const { state, game, viewer, act, tick, next, setViewer, mode, settings, setSettings } = useLocalGame(), now = useNow(), [shown, setShown] = useState<number | null>(null)
  const due = state ? localDue() : null
  useEffect(() => { if (!state) { go('home'); return } if (due === null) return; const t = setTimeout(tick, Math.max(0, due - Date.now()) + 20); return () => clearTimeout(t) }, [state, due, tick])
  if (!state || !game) return null
  const E = engineOf(game)!, Board = BOARDS[game]!, humans = state.seats.map((s, i) => (s.bot ? -1 : i)).filter((i) => i >= 0)
  const cover = E.hidden && humans.length > 1 && shown !== viewer && !state.over
  return (
    <GameShell title={META[game].title} sub={`Ván ${state.hand}, ${mode === 'solo' ? 'chơi với máy' : 'chung một máy'}`} v={state} me={viewer} now={now} autoNext={E.autoNext}
      onLeave={() => { useLocalGame.getState().clear(); go('g', game) }} onNext={E.autoNext ? undefined : next}
      between={<NextHand m={META[game]} value={settings} onChange={setSettings} />}>
      {cover ? <div className="felt grid flex-1 place-items-center rounded-3xl p-6 text-center text-paper">
        <div><p className="font-slab text-3xl">Tới lượt {state.seats[viewer].name}</p><p className="mt-2">Đưa máy cho {state.seats[viewer].name}, người khác đừng nhìn nhé.</p>
          <button className="btn btn-gold mt-5" onClick={() => setShown(viewer)}>Tôi là {state.seats[viewer].name}, xem bài</button></div></div>
        : <Board v={E.view(state, viewer)} me={viewer} act={(m) => act(viewer, m)} now={now} humans={humans} setMe={setViewer} local />}
    </GameShell>
  )
}

export function OnlineTable() {
  const t = useTable(), now = useNow(t.skew)
  useEffect(() => { if (!t.snap) void t.restore().then(() => { if (!useTable.getState().snap) go('home') }) }, [t])
  const s = t.snap
  if (!s) return <Page title="Đang vào bàn…"><p className="panel p-5 text-muted">Đang lấy lại trạng thái bàn chơi.</p></Page>
  const E = engineOf(s.table.game), m = META[s.table.game]
  if (!E) return <Page title="Trò chơi"><p className="panel p-5">Trò này cần bản game mới hơn. Tải lại trang giúp mình.</p></Page>
  const link = inviteLink(s.table.code), v = s.view, me = v ? v.seats.findIndex((x: Seat) => x.id === s.me.seatId) : -1
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast('Đã chép link mời', 'good') } catch { toast(`Mã bàn: ${s.table.code}`, 'info') } }
  const Board = BOARDS[s.table.game]!, linkIcon = t.link === 'offline' ? <span className="flex items-center gap-1 rounded-lg bg-fest px-2 py-1 text-xs font-semibold text-white"><WifiOff size={15} /> Mất mạng</span> : <Wifi size={16} className={t.link === 'live' ? 'text-[var(--link)]' : 'text-muted'} aria-label="Kết nối" />
  if (!v) return (
    <Page title={s.table.name} onBack={() => void t.leave()}>
      <TableLobby code={s.table.code} link={link} seats={s.seats} maxSeats={s.table.maxSeats} isHost={s.me.isHost} meId={s.me.seatId} min={E.min} busy={t.busy}
        onAddBot={() => void t.addBot()} onKick={(id) => void t.kick(id)} onStart={() => void t.start()} onCopy={() => void copy()} rules={<Rules m={m} />} />
    </Page>
  )
  const waiting = s.seats.filter((x) => !v.seats.some((y: Seat) => y.id === x.id))
  return (
    <GameShell title={s.table.name} sub={`${s.table.code}, ván ${v.hand}${me < 0 ? ', bạn đang chờ ván sau' : ''}`} v={v} me={me < 0 ? null : me} now={now} autoNext={E.autoNext}
      onLeave={() => void t.leave()} onNext={s.me.isHost && !E.autoNext ? () => void t.start() : undefined}
      between={s.me.isHost ? <NextHand m={m} value={s.table.settings} onChange={(x) => void t.update(s.table.name, x)} /> : undefined}
      extra={<>{linkIcon}{s.me.isHost && v.over && s.seats.length < s.table.maxSeats && <button className="icon-btn" onClick={() => void t.addBot()} aria-label="Thêm máy chơi"><Bot size={18} /></button>}<button className="btn btn-soft btn-sm" onClick={() => void copy()}>Mời</button></>}>
      {waiting.length > 0 && <p className="mb-1 text-center text-xs text-muted">Chờ ván sau: {waiting.map((x) => x.name).join(', ')}</p>}
      <Board v={v} me={me < 0 ? null : me} act={(mv) => void t.act(mv)} now={now} busy={t.busy} />
    </GameShell>
  )
}
