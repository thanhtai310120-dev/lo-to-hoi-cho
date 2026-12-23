import { useMemo, useState } from 'react'
import { Check, Copy, Crown, RefreshCw, Share2, SlidersHorizontal, UserX, WifiOff, Bot } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { GameForm } from '../components/GameForm'
import { Ticket } from '../components/Ticket'
import { Modal, Page, Stepper } from '../components/ui'
import { personaOf } from '../data/personas'
import { MAX_CARDS, MAX_CARDS_EACH } from '../engine/cards'
import { ruleLabel } from '../engine/rules'
import { backend } from '../online/backend'
import { useOnline } from '../online/store'
import type { Snapshot } from '../online/types'
import { toast } from '../store/ui'

// Bản Windows không có địa chỉ web riêng, nên link mời phải trỏ về bản web (VITE_PUBLIC_URL).
const site = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.replace(/\/?$/, '/')
export const inviteLink = (code: string) => `${site ?? `${location.origin}${location.pathname}${location.search}`}#join-${code}`
async function copy(text: string, done: string) {
  try { await navigator.clipboard.writeText(text) } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove()
    if (!ok) return toast(`Không chép được. Mã phòng: ${text}`, 'error')
  }
  toast(done, 'good')
}
const Qr = ({ text }: { text: string }) => {
  const path = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`; return { d, n } }, [text])
  return <svg viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} className="w-32 shrink-0 rounded-lg bg-white" role="img" aria-label="Mã QR vào phòng" shapeRendering="crispEdges"><path d={path.d} fill="#2a0b3c" /></svg>
}

export function Lobby({ snap: s }: { snap: Snapshot }) {
  const { act, leave, busy } = useOnline(), [edit, setEdit] = useState(false), [kick, setKick] = useState<{ id: string; name: string } | null>(null)
  const host = s.me.isHost, me = s.players.find((p) => p.id === s.me.playerId)!, set = s.session.settings, link = inviteLink(s.room.code)
  const total = s.players.reduce((n, p) => n + p.cardCount, 0), waiting = s.players.filter((p) => !p.isHost && !p.ready), enough = s.players.length >= 2, canShare = typeof navigator.share === 'function'
  return (
    <Page title={s.room.name} wide onBack={() => void leave()}>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <section className="panel flex items-center gap-4 p-5">
            <div className="flex-1"><p className="text-sm text-muted">Mã phòng</p><p className="font-slab text-4xl leading-tight text-[var(--link)]">{s.room.code}</p>
              <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-gold btn-sm" onClick={() => void copy(link, 'Đã chép link mời')}><Copy size={16} /> Chép link mời</button>
                {canShare && <button className="btn btn-soft btn-sm" onClick={() => { navigator.share({ title: 'Lô Tô – Hội Chợ Việt Nam', text: `Vào phòng ${s.room.name}, mã ${s.room.code}`, url: link }).catch(() => {}) }}><Share2 size={16} /> Gửi</button>}</div></div>
            <div className="hidden min-[420px]:block"><Qr text={link} /></div>
          </section>
          <section className="panel p-5">
            <h2 className="flex items-baseline justify-between font-slab text-lg">Người chơi <span className="font-sans text-sm font-semibold text-muted">{s.players.length} người, {total} trên {MAX_CARDS} vé</span></h2>
            <ul className="mt-2 divide-y divide-line">
              {s.players.map((p) => (
                <li key={p.id} className="flex min-h-13 items-center gap-2 py-1">
                  <span className={`flex-1 truncate font-semibold ${p.online ? '' : 'opacity-50'}`}>{p.name}{p.id === me.id && <span className="text-muted"> (bạn)</span>}</span>
                  {!p.online && <WifiOff size={16} className="text-muted" aria-label="Mất kết nối" />}
                  <span className="text-sm text-muted">{p.cardCount} vé</span>
                  {p.isHost ? <span className="flex items-center gap-1 rounded-md bg-gold px-2 py-1 text-xs font-extrabold text-plum"><Crown size={14} /> Quản trò</span>
                    : p.bot ? <span className="flex items-center gap-1 text-sm text-muted"><Bot size={16} /> Máy</span> : p.ready ? <span className="flex items-center gap-1 text-sm font-semibold text-[var(--link)]"><Check size={16} /> Sẵn sàng</span> : <span className="text-sm text-muted">Đang chờ</span>}
                  {host && !p.isHost && <button className="icon-btn" aria-label={`Mời ${p.name} ra khỏi phòng`} onClick={() => (p.bot ? void act((r) => backend.kick(r, p.id)) : setKick(p))}><UserX size={18} /></button>}
                </li>))}
            </ul>
            {host && s.players.length < set.maxPlayers && total < MAX_CARDS && <button className="btn btn-soft btn-sm mt-3" disabled={busy} onClick={() => void act(backend.addBot)}><Bot size={17} /> Thêm máy chơi</button>}
          </section>
          <section className="panel p-5">
            <div className="flex items-center justify-between gap-2"><h2 className="font-slab text-lg">Luật phòng</h2>{host && <button className="btn btn-soft btn-sm" onClick={() => setEdit(true)}><SlidersHorizontal size={16} /> Sửa</button>}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {([['Thắng khi', ruleLabel(set)], ['Đánh dấu', set.markMode === 'auto' ? 'Máy đánh dấu' : 'Tự đánh dấu'], ['Gọi số', set.mcMode === 'ai' ? `MC tự động, nghỉ ${set.restSeconds} giây` : 'Người quản trò nhấn nút'], ['MC', personaOf(set.persona).name], ['Khi có người thắng', set.afterWin === 'stop' ? 'Dừng ván' : 'Chơi tiếp']] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>
          </section>
        </div>
        <section className="panel h-fit p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-slab text-lg">Vé của bạn</h2>
            <div className="flex items-center gap-2">{set.allowChoose && set.cardsPerPlayer > 1 && <Stepper label="Số vé" value={me.cardCount} min={1} max={Math.min(set.cardsPerPlayer, me.cardCount + MAX_CARDS - total)} unit="vé" onChange={(n) => void act((r) => backend.reroll(r, n))} />}
              <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => void act((r) => backend.reroll(r, null))}><RefreshCw size={16} /> Đổi vé</button></div></div>
          <div className={`mt-3 grid gap-3 ${s.cards.length > 1 ? 'sm:grid-cols-2' : ''}`}>{s.cards.map((c, i) => <Ticket key={c.id} card={c} index={i} settings={set} called={[]} showStatus={false} />)}</div>
        </section>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {host ? <button className="btn btn-gold min-h-14 w-full text-lg" disabled={!enough || busy} onClick={() => void act((r) => backend.start(r, true))}>
          {!enough ? 'Cần thêm một người hoặc một máy' : waiting.length ? `Bắt đầu luôn (còn ${waiting.length} người chưa sẵn sàng)` : 'Bắt đầu'}</button>
          : <button className={`btn min-h-14 w-full text-lg ${me.ready ? 'btn-soft' : 'btn-gold'}`} disabled={busy} onClick={() => void act((r) => backend.ready(r, !me.ready))}>{me.ready ? 'Đã sẵn sàng, nhấn để đổi ý' : 'Sẵn sàng'}</button>}
      </div>
      {edit && <EditRoom snap={s} onClose={() => setEdit(false)} />}
      {kick && <Modal title="Mời ra khỏi phòng" onClose={() => setKick(null)}><p className="py-4">{kick.name} sẽ rời phòng và không vào lại phòng này được nữa.</p><div className="flex gap-3"><button className="btn btn-soft flex-1" onClick={() => setKick(null)}>Giữ lại</button><button className="btn btn-red flex-1" onClick={() => { void act((r) => backend.kick(r, kick.id)); setKick(null) }}>Mời ra</button></div></Modal>}
    </Page>
  )
}
function EditRoom({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  const [name, setName] = useState(snap.room.name), [v, setV] = useState(snap.room.settings), act = useOnline((s) => s.act)
  return (
    <Modal title="Sửa luật phòng" onClose={onClose}>
      <label className="block pt-4 font-semibold">Tên phòng<input className="field mt-1" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <GameForm scope="online" value={v} onChange={(p) => setV({ ...v, ...p })} />
      <button className="btn btn-gold mt-4 w-full" onClick={async () => { if (await act((r) => backend.update(r, name, { ...v, maxPlayers: MAX_CARDS, cardsPerPlayer: v.allowChoose ? MAX_CARDS_EACH : v.cardsPerPlayer }))) onClose() }}>Lưu luật phòng</button>
    </Modal>
  )
}
