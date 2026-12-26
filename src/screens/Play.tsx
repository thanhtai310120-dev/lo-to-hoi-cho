import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Flag, LayoutGrid, LogOut, Maximize, Mic, Pause, Play as PlayIcon, RefreshCw, Trophy, Users, Volume1, Wifi, WifiOff } from 'lucide-react'
import { hush, mc, useMc } from '../audio/mc'
import { sfx } from '../audio/sfx'
import { Ball, ballColor, Bulbs, McFigure } from '../components/art'
import { BallDrum } from '../components/BallDrum'
import { BotPanel, BotStrip, useBotActs } from '../components/Bots'
import { Ticket } from '../components/Ticket'
import { Modal, MuteButton, Segmented, SettingsButton, Stepper } from '../components/ui'
import { MAX_NUMBER } from '../engine/cards'
import { remaining, reroll } from '../engine/game'
import { completedRows, progress, ruleLabel, rowsNeeded } from '../engine/rules'
import type { Card } from '../engine/types'
import { useCountdown, useMedia } from '../lib/hooks'
import { useOnline } from '../online/store'
import { useLocal } from '../store/local'
import { usePrefs } from '../store/settings'
import { go } from '../store/ui'
import { useShow } from './useShow'
import type { Actions, View } from './view'
import { announce, DoiBanner, DoiButtons, useDoiChannel } from './Doi'

const STATUS: Record<View['status'], string> = { waiting: 'Chờ người chơi', ready: 'Sẵn sàng', playing: 'Đang chơi', paused: 'Tạm dừng', finished: 'Đã kết thúc', cancelled: 'Đã hủy' }
type Show = ReturnType<typeof useShow>

export function Play({ view: v, actions: a }: { view: View; actions: Actions }) {
  const show = useShow(v), wide = useMedia('(min-width: 1024px)'), lying = useMedia('(max-width: 1023px) and (orientation: landscape) and (max-height: 540px)')
  const [sheet, setSheet] = useState<null | 'board' | 'people' | 'leave' | 'end'>(null), [zoom, setZoom] = useState<string | null>(null), [big, setBig] = useState(false), [resultOpen, setResultOpen] = useState(true), [tab, setTab] = useState(0)
  useEffect(() => { setResultOpen(true) }, [v.id])
  const over = v.status === 'finished' || v.status === 'cancelled', ready = v.status === 'ready' || v.status === 'waiting'
  const wonCards = useMemo(() => new Set(v.winners.map((w) => w.cardId)), [v.winners])
  const canMark = v.settings.markMode === 'manual' && (v.status === 'playing' || v.status === 'paused')
  const mark = (c: Card, n: number) => { if (!show.called.includes(n)) { sfx.error(); return } a.mark(c, n) }
  const left = useMemo(() => remaining(show.called), [show.called])
  const zoomCard = zoom && v.decks.flatMap((d) => d.cards.map((c, i) => ({ c, i, d }))).find((x) => x.c.id === zoom)
  const claimLeft = useCountdown(v.claimUntil)
  const [botOpen, setBotOpen] = useState<string | null>(null), started = !ready
  const bots = useBotActs(v.people.filter((p) => p.bot && p.cards?.length).map((p) => ({ id: p.id, name: p.name, cards: p.cards!, won: show.settled && v.winners.some((w) => w.playerId === p.id) })), show.called, v.settings, v.id)
  const bot = bots.find((b) => b.id === botOpen)
  useDoiChannel(v)
  // Máy chơi cũng hò đợi khi chỉ còn thiếu một số (máy nào cũng tự tính nên không cần gửi qua mạng).
  const botWaits = bots.filter((b) => b.need === 1 && !b.won).map((b) => `${b.id}:${progress(b.cards[0].grid, b.marks, v.settings).waiting.join(',')}`).join('|')
  useEffect(() => {
    if (v.status !== 'playing' || v.claimUntil !== null) return
    for (const b of bots) if (b.need === 1 && !b.won) announce(v, b.name, progress(b.cards[0].grid, b.marks, v.settings).waiting, { bot: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botWaits])
  const doi = <DoiButtons v={v} a={a} called={show.called} />

  const many = v.decks.length > 1, count = v.decks.reduce((n, d) => n + d.cards.length, 0)
  const flat = v.decks.flatMap((d, di) => d.cards.map((c, i) => ({ d, di, c, i, name: many ? `${d.name}${d.cards.length > 1 ? ` ${c.no}` : ''}` : `Vé ${c.no}` })))
  const one = flat[Math.min(tab, flat.length - 1)]
  const ticket = ({ c, i, di }: (typeof flat)[0]) => <Ticket key={c.id} card={c} index={many ? di : i} settings={v.settings} called={show.called} won={wonCards.has(c.id) && show.settled} onMark={canMark ? mark : undefined} onZoom={() => setZoom(c.id)} showStatus={!ready} />
  const deckHead = (d: View['decks'][0]) => many && <div className="mb-2 flex min-h-11 items-center justify-between gap-2"><h3 className="truncate font-slab text-lg">{d.name}</h3>
    {ready && <button className="btn btn-soft btn-sm" onClick={() => useLocal.getState().run((g) => reroll(g, d.playerId))}><RefreshCw size={15} /> Đổi vé</button>}
    {canMark && <button className="btn btn-gold btn-sm" onClick={() => a.claim(d.playerId)}>Kinh!</button>}</div>
  const watching = v.spectator && <p className="panel p-5 text-muted text-pretty">Ván này đã bắt đầu trước khi bạn vào. Bạn đang xem cùng mọi người và sẽ được chia vé ở ván sau.</p>
  // Điện thoại: vé nào cũng có đủ 60 số nên mỗi lần chỉ hiện một vé thật to, chuyển vé bằng hàng nút.
  const decks = !wide ? <div className="space-y-2">
    {watching}
    {flat.length > 1 && <div role="tablist" aria-label="Chọn vé" className="flex gap-1.5 overflow-x-auto pb-1">{flat.map((x, k) => {
      const marks = x.c.marks.filter((n) => show.called.includes(n)), missed = canMark ? show.called.length - marks.length : 0, need = progress(x.c.grid, marks, v.settings).need
      return <button key={x.c.id} role="tab" aria-selected={x === one} onClick={() => setTab(k)} className={`min-h-11 shrink-0 grow whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${x === one ? 'bg-gold text-plum' : 'bg-panel2'}`}>{x.name}{!ready && <span className="font-normal">{missed ? `, sót ${missed}` : need ? `, thiếu ${need}` : ', đủ rồi'}</span>}</button>
    })}</div>}
    {doi}{one && deckHead(one.d)}{one && ticket(one)}
  </div> : <div className="grid items-start gap-4" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${count === 1 ? 320 : 264}px), 1fr))` }}>
    {watching}<div className="col-span-full">{doi}</div>{flat.map((x) => <div key={x.c.id} className="mx-auto w-full" style={{ maxWidth: 'calc((100dvh - 90px) * .8)' }}>{many && (x.i === 0 ? deckHead(x.d) : <div className="mb-2 flex min-h-11 items-center font-slab text-lg text-muted">{x.name}</div>)}{ticket(x)}</div>)}
  </div>
  const claimBar = canMark && v.decks.length === 1 && (
    <button className="btn btn-gold min-h-14 w-full text-lg" onClick={() => a.claim(v.decks[0].playerId)}><Mic size={20} /> <span>Kinh! <span className="block text-sm font-semibold">Được {Math.max(0, ...v.decks[0].cards.map((c) => completedRows(c.grid, c.marks.filter((n) => show.called.includes(n))).length))} trên {rowsNeeded(v.settings)} hàng cần có</span></span></button>
  )
  const controls = <Controls v={v} a={a} show={show} onEnd={() => setSheet('end')} claimLeft={claimLeft} compact={!big} claim={!wide && !lying && canMark && !many ? () => a.claim(v.decks[0].playerId) : undefined} />
  const board = <Board show={show} />
  const humans = v.people.filter((p) => !p.bot).length > 1, people = humans && <People v={v} show={show} />, botPanel = bots.length > 0 && <BotPanel bots={bots} started={started} onOpen={setBotOpen} />

  return (
    <div className="flex min-h-dvh flex-col">
      <DoiBanner />
      <header className="flex items-center gap-2 px-3 py-2 lg:px-5">
        <button className="icon-btn" onClick={() => (ready && v.mode !== 'online') || over ? a.home() : setSheet('leave')} aria-label="Rời ván"><LogOut size={19} className="rotate-180" /></button>
        <div className="min-w-0 flex-1 pl-1"><h1 className="truncate font-slab text-lg leading-tight">{v.title}</h1>
          <p className="truncate text-sm text-muted">{v.code ? `${v.code}, ` : ''}ván {v.round}, {ruleLabel(v.settings).toLowerCase()}{wide && `, ${STATUS[v.status].toLowerCase()}, ${v.people.length} người chơi`}</p></div>
        {v.mode === 'online' && <LinkState />}
        {wide ? <button className="icon-btn" onClick={() => { setBig(!big); if (!big) void document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) void document.exitFullscreen() }} aria-label={big ? 'Thoát màn hình lớn' : 'Màn hình lớn cho cả phòng cùng xem'} aria-pressed={big}><Maximize size={19} /></button>
          : <><button className="icon-btn" onClick={() => setSheet('board')} aria-label="Bảng số 1 đến 60"><LayoutGrid size={19} /></button>{v.people.filter((p) => !p.bot).length > 1 && !lying && <button className="icon-btn" onClick={() => setSheet('people')} aria-label="Người chơi"><Users size={19} /></button>}</>}
        <MuteButton />{wide && <SettingsButton />}
      </header>

      {wide && big ? (
        <main className="grid flex-1 grid-cols-[1.15fr_1fr] items-start gap-4 px-5 pb-5"><StageBig v={v} show={show} left={left} controls={controls} /><div className="space-y-4">{board}{botPanel}{people}</div></main>
      ) : wide ? (
        <main className="grid flex-1 grid-cols-[400px_minmax(0,1fr)] items-start gap-4 px-5 pb-5">
          <div className="sticky top-2 space-y-3"><StageTall v={v} show={show} left={left} controls={controls} />{claimBar}{board}</div>
          <div className={`grid items-start gap-4 ${v.people.length > 1 ? 'min-[1100px]:grid-cols-[minmax(0,1fr)_248px]' : ''}`}>
            <div className="space-y-3">{ready && v.mode !== 'online' && <RerollRow one={!many} rows={rowsNeeded(v.settings)} />}{decks}</div>{v.people.length > 1 && <aside className="space-y-3 max-[1099px]:-order-1">{botPanel}{people}</aside>}
          </div>
        </main>
      ) : lying ? (
        <main className="grid flex-1 grid-cols-[minmax(240px,38%)_1fr] items-start gap-3 px-3 pb-3">
          <div className="sticky top-2 space-y-2"><StageSmall v={v} show={show} left={left} />{controls}{claimBar}</div><div className="min-w-0 space-y-2">{bots.length > 0 && <BotStrip bots={bots} started={started} onOpen={setBotOpen} />}{decks}</div>
        </main>
      ) : (
        <main className="flex flex-1 flex-col">
          <div className="sticky top-0 z-20 px-3 pb-2"><StageSmall v={v} show={show} left={left} /></div>
          <div className="space-y-2 px-1.5 pb-2 min-[360px]:px-3">{bots.length > 0 && <BotStrip bots={bots} started={started} onOpen={setBotOpen} />}{ready && v.mode !== 'online' && <RerollRow one={!many} rows={rowsNeeded(v.settings)} />}{decks}</div>
          {!over && <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-panel px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-2">{controls}</div>}
        </main>
      )}

      {bot && <Modal title={`Vé của ${bot.name}`} onClose={() => setBotOpen(null)}><p className="py-3 text-sm text-muted">{bot.name} tự dò vé theo số MC gọi, dùng đúng luật như bạn.</p><Ticket card={{ ...bot.cards[0], marks: bot.marks }} index={1 + bots.indexOf(bot)} settings={v.settings} called={show.called} won={bot.won} label={bot.name} showStatus={started} /></Modal>}
      {sheet === 'board' && <Modal title="Bảng số" onClose={() => setSheet(null)}><div className="pt-3"><Board show={show} bare /></div></Modal>}
      {sheet === 'people' && <Modal title="Người chơi" onClose={() => setSheet(null)}><div className="pt-3"><People v={v} show={show} bare /></div></Modal>}
      {sheet === 'leave' && <Modal title="Rời ván đang chơi?" onClose={() => setSheet(null)}>
        <p className="py-4 text-pretty">{v.mode === 'online' ? 'Bạn sẽ rời phòng. Muốn quay lại ván này, vào lại bằng mã phòng là có lại vé cũ.' : 'Ván sẽ tạm dừng và được giữ lại. Nhấn “Chơi tiếp ván dở” ở trang chủ để quay lại.'}</p>
        <div className="flex gap-3"><button className="btn btn-soft flex-1" onClick={() => setSheet(null)}>Ở lại</button><button className="btn btn-gold flex-1" onClick={() => { if (v.mode !== 'online' && v.status === 'playing') a.pause(); hush(); a.home() }}>Rời ván</button></div></Modal>}
      {sheet === 'end' && <Modal title="Kết thúc ván?" onClose={() => setSheet(null)}><p className="py-4">Ván dừng ngay, không gọi thêm số nào nữa.</p>
        <div className="flex gap-3"><button className="btn btn-soft flex-1" onClick={() => setSheet(null)}>Chơi tiếp</button><button className="btn btn-gold flex-1" onClick={() => { a.end(); setSheet(null) }}>Kết thúc ván</button></div></Modal>}
      {zoomCard && <ZoomCard onClose={() => setZoom(null)}><Ticket card={zoomCard.c} index={v.decks.length > 1 ? v.decks.indexOf(zoomCard.d) : zoomCard.i} settings={v.settings} called={show.called} won={wonCards.has(zoomCard.c.id) && show.settled} onMark={canMark ? mark : undefined} label={`${many ? `${zoomCard.d.name}, vé` : 'Vé'} ${zoomCard.c.no}. Số vừa gọi: ${show.called.at(-1) ?? 'chưa có'}`} showStatus={!ready} /></ZoomCard>}
      {show.reveal && resultOpen && <Result v={v} a={a} onClose={() => setResultOpen(false)} />}
      {show.reveal && !resultOpen && <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center gap-3 px-4"><button className="btn btn-gold" onClick={() => setResultOpen(true)}><Trophy size={18} /> Xem kết quả</button></div>}
    </div>
  )
}

/** Trước khi bắt đầu: đổi vé và chốt luật ngay tại bàn, khỏi quay lại màn hình cài đặt. */
const RerollRow = ({ one, rows }: { one: boolean; rows: number }) => {
  const setRows = (n: number) => { const p = { winRule: (['one_row', 'two_rows', 'three_rows'] as const)[n - 1] ?? ('custom' as const), customRows: n }; usePrefs.getState().setGame(p); useLocal.getState().run((g) => ({ ...g, settings: { ...g.settings, ...p } })) }
  return <div className="panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
    <div className="flex items-center gap-3"><span className="font-semibold">Kinh khi đủ</span><Stepper label="Số hàng phải đủ để kinh" value={rows} min={1} max={11} unit="hàng" onChange={setRows} /></div>
    {one && <button className="btn btn-soft btn-sm" onClick={() => useLocal.getState().run((g) => reroll(g))}><RefreshCw size={16} /> Đổi vé</button>}</div>
}

const LinkState = () => {
  const l = useOnline((s) => s.link)
  const t = { connecting: 'Đang kết nối', live: 'Đã kết nối', polling: 'Kết nối chậm, vẫn đồng bộ mỗi vài giây', offline: 'Mất mạng, đang thử kết nối lại' }[l]
  return <span className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${l === 'offline' ? 'bg-fest text-white' : 'text-muted'}`} title={t} role="status">{l === 'offline' ? <><WifiOff size={16} /> Mất mạng</> : <Wifi size={16} aria-label={t} className={l === 'live' ? 'text-[var(--link)]' : ''} />}</span>
}

const BigNumber = ({ show, className }: { show: Show; className: string }) => {
  const n = show.called.at(-1)
  return <div className={`grid place-items-center ${className}`} aria-live="assertive" aria-atomic>
    <AnimatePresence mode="popLayout">{n && !show.spinning && <motion.div key={n} className="w-full" initial={{ y: -70, scale: 0.35, rotate: -160, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 17 }}><Ball n={n} className="w-full" /></motion.div>}</AnimatePresence>
  </div>
}
const Recent = ({ show, count, size }: { show: Show; count: number; size: string }) => {
  const list = show.called.slice(show.spinning ? -count : -count - 1, show.spinning ? undefined : -1).reverse()
  return <div className="flex gap-1.5" aria-label="Các số gọi trước đó">{list.map((n) => <Ball key={n} n={n} className={size} />)}</div>
}
const Caption = ({ v, className = '' }: { v: View; className?: string }) => {
  const c = useMc((s) => s.caption), ready = v.status === 'ready' || v.status === 'waiting'
  return <p className={`text-pretty ${className}`}>{v.status === 'paused' ? 'Đang tạm dừng.' : ready ? 'Cầm vé lên, mình chuẩn bị quay nghen!' : c || 'Lồng đã sẵn sàng.'}</p>
}

function StageBig({ v, show, left, controls }: { v: View; show: Show; left: number[]; controls: React.ReactNode }) {
  const speaking = useMc((s) => s.speaking)
  return (
    <section className="stage min-h-[calc(100dvh-90px)] rounded-2xl" aria-label="Sân khấu">
      <Bulbs inset={8} radius={12} /><div className="valance" /><div className="beam left-[12%]" /><div className="beam right-[12%] [animation-delay:-4s]" />
      <div className="flex min-h-[inherit] flex-col justify-between gap-3 px-7 pb-5 pt-8">
        <div className="grid grid-cols-2 items-center gap-5">
          <div className="col-span-2 grid grid-cols-[150px_1fr] items-end gap-4"><McFigure persona={v.settings.persona} speaking={speaking} className="w-full" />
            <div className="self-center rounded-2xl rounded-bl-sm bg-paper px-5 py-4 text-plum"><Caption v={v} className="min-h-[2lh] text-2xl font-extrabold" /></div></div>
          <BallDrum spinning={show.spinning} left={left} className="w-full" /><BigNumber show={show} className="aspect-square w-full" />
        </div>
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">{controls}<Recent show={show} count={8} size="w-14" /></div>
      </div>
    </section>
  )
}
function StageTall({ v, show, left, controls }: { v: View; show: Show; left: number[]; controls: React.ReactNode }) {
  const speaking = useMc((s) => s.speaking)
  return (
    <section className="stage stage-tall rounded-2xl" aria-label="Sân khấu">
      <Bulbs inset={7} radius={12} /><div className="valance" /><div className="beam left-[5%]" /><div className="beam right-[5%] [animation-delay:-4s]" />
      <div className="space-y-2.5 px-5 pb-5 pt-7">
        <div className="flex items-end gap-2"><McFigure persona={v.settings.persona} speaking={speaking} className="h-24 shrink-0" /><div className="flex-1 self-center rounded-2xl rounded-bl-sm bg-paper px-3 py-2 text-plum"><Caption v={v} className="line-clamp-3 min-h-[3lh] text-[15px] font-semibold leading-snug" /></div></div>
        <div className="mx-auto grid grid-cols-2 items-center gap-4 [@media(max-height:820px)]:max-w-[270px]"><BallDrum spinning={show.spinning} left={left} className="w-full" /><BigNumber show={show} className="aspect-square w-full" /></div>
        {controls}
        {show.called.length > 1 && <Recent show={show} count={8} size="w-9" />}
      </div>
    </section>
  )
}
function StageSmall({ v, show, left }: { v: View; show: Show; left: number[] }) {
  const speaking = useMc((s) => s.speaking), n = show.called.length, drum = show.spinning || !n
  return (
    <section className="stage stage-sm rounded-2xl shadow-lg" aria-label="Sân khấu">
      <div className="valance" />
      <div className="grid grid-cols-[116px_1fr] items-center gap-3 px-3 pb-3 pt-6">
        <div className="relative size-[116px]">{drum && <BallDrum spinning={show.spinning} left={left} className="absolute inset-0 size-full" />}<BigNumber show={show} className="absolute inset-0" /></div>
        <div className="min-w-0">
          <div className="flex items-end gap-1"><McFigure persona={v.settings.persona} speaking={speaking} className="-ml-1 h-14 shrink-0" /><div className="min-w-0 flex-1 self-center"><Caption v={v} className="line-clamp-3 min-h-[3lh] text-[13px] font-semibold leading-snug" /></div></div>
          <div className="mt-1.5 flex items-center justify-between gap-2"><Recent show={show} count={4} size="w-8" /><span className="shrink-0 text-xs font-semibold tabular-nums">{n} trên {MAX_NUMBER}</span></div>
        </div>
      </div>
    </section>
  )
}

function Controls({ v, a, show, onEnd, claimLeft, compact, claim }: { v: View; a: Actions; show: Show; onEnd: () => void; claimLeft: number; compact: boolean; claim?: () => void }) {
  const last = show.called.at(-1), b = `btn ${compact ? 'btn-sm' : ''} ${claim ? 'px-3' : ''}`, act = v.status === 'playing' || v.status === 'paused', wait = useCountdown(v.status === 'playing' ? v.nextDrawAt : null)
  const again = act && last && <button className={`${b} btn-soft`} disabled={show.spinning} onClick={() => { void mc.repeat(last, v.settings.persona) }}><Volume1 size={18} /><span className={compact ? 'sr-only' : ''}>Đọc lại</span></button>
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Điều khiển ván chơi">
      {(v.status === 'ready' || v.status === 'waiting') && v.mode !== 'online' && <button className="btn btn-gold min-h-14 grow px-8 text-lg" onClick={a.start}><PlayIcon size={20} fill="currentColor" /> Bắt đầu</button>}
      {claim && !(v.canControl && v.settings.mcMode === 'host' && v.status === 'playing') && <button className="btn btn-gold min-h-12 grow" onClick={claim}><Mic size={18} /> Kinh!</button>}
      {v.canControl && act && <>
        {v.status === 'playing' && v.settings.mcMode === 'host' && <button className={`${b} btn-gold grow ${compact ? 'px-2' : ''}`} disabled={show.spinning || !!v.claimUntil || (v.called.length > 0 && show.called.length < v.called.length)} onClick={() => { hush(); a.draw() }}><span>Gọi số<span className={claim ? 'sr-only' : ''}> tiếp theo</span></span></button>}
        {claim && v.status === 'playing' && v.settings.mcMode === 'host' && <button className="btn btn-gold btn-sm grow px-2" onClick={claim}>Kinh!</button>}
        {v.status === 'playing' ? <button className={`${b} btn-soft`} onClick={a.pause}><Pause size={17} /><span className={compact ? 'sr-only' : ''}>Tạm dừng</span></button> : <button className={`${b} btn-gold`} onClick={a.resume}><PlayIcon size={17} fill="currentColor" /> Tiếp tục</button>}
      </>}
      {again}
      {v.canControl && act && <button className={`${b} btn-soft`} onClick={onEnd} aria-label="Kết thúc ván"><Flag size={17} />{!compact && ' Kết thúc ván'}</button>}
      {v.claimUntil !== null && act && show.settled && <p className="rounded-lg bg-gold px-3 py-2 text-sm font-extrabold text-plum" role="status">{v.called.length === MAX_NUMBER && !v.winners.length ? 'Hết số rồi, dò nốt và báo' : `${[...new Set(v.winners.map((w) => w.name))].join(', ')} kinh rồi! Còn ai nữa?`} {claimLeft} giây</p>}
      {v.mode === 'online' && !v.canControl && v.status === 'paused' && <p className="text-sm">Người quản trò đang tạm dừng.</p>}
      {!claim && v.mode === 'online' && wait > 0 && !show.spinning && !v.claimUntil && <p className="text-sm tabular-nums">Số kế tiếp sau {wait} giây</p>}
    </div>
  )
}

function Board({ show, bare }: { show: Show; bare?: boolean }) {
  const [f, setF] = useState<'all' | 'called' | 'left' | 'log'>('all'), set = new Set(show.called), now = show.spinning ? undefined : show.called.at(-1)
  return (
    <section className={bare ? '' : 'panel p-4'} aria-label="Bảng số 1 đến 60">
      <Segmented label="Lọc bảng số" value={f} onChange={setF} options={[{ v: 'all', t: 'Tất cả' }, { v: 'called', t: `Đã gọi ${set.size}` }, { v: 'left', t: `Còn ${MAX_NUMBER - set.size}` }, { v: 'log', t: 'Thứ tự' }]} />
      {f === 'log' ? <ol className="mt-3 flex max-h-72 flex-wrap content-start gap-2 overflow-y-auto">{show.called.length ? show.called.map((n, i) => <li key={n} className="text-center text-xs text-muted"><Ball n={n} className="w-10" />{i + 1}</li>) : <li className="text-muted">Chưa gọi số nào.</li>}</ol>
        : <div className="num-board mt-3">{Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).map((n) => { const on = set.has(n), hide = (f === 'called' && !on) || (f === 'left' && on); return <span key={n} className={`${n === now ? 'now' : on ? 'on' : ''} ${hide ? 'dim' : ''}`} style={{ '--c': ballColor(n) } as React.CSSProperties}>{n}</span> })}</div>}
    </section>
  )
}
/** Ai đang chơi. Ván trên máy này còn cho thấy mỗi người thiếu mấy số, để biết máy nào sắp thắng. */
const People = ({ v, show, bare }: { v: View; show: Show; bare?: boolean }) => {
  const won = new Set(show.settled ? v.winners.map((w) => w.playerId) : []), started = v.status !== 'ready' && v.status !== 'waiting'
  const list = v.people.filter((p) => !p.bot).map((p) => ({ ...p, need: p.cards ? Math.min(...p.cards.map((c) => progress(c.grid, c.marks.filter((n) => show.called.includes(n)), v.settings).need)) : null }))
  return <section className={bare ? '' : 'panel p-4'}>{!bare && <h2 className="font-slab">Người chơi</h2>}
    <ul>{list.map((p) => <li key={p.id} className={`flex min-h-9 items-center gap-2 text-sm font-semibold ${p.online === false ? 'opacity-50' : ''}`}><span className="flex-1 truncate">{p.name}</span>{p.host && <span className="text-muted">Quản trò</span>}{p.online === false && <WifiOff size={15} aria-label="Mất kết nối" />}
      {won.has(p.id) ? <Trophy size={16} className="text-[var(--link)]" aria-label="Đã thắng" /> : started && p.need !== null && <span className={p.need <= 1 ? 'rounded-md bg-gold px-2 text-plum' : 'font-normal text-muted'}>{p.need ? `thiếu ${p.need}` : 'đủ rồi'}</span>}</li>)}</ul></section>
}

/** Phóng to vé: điện thoại cầm dọc thì ô số cao hơn và chữ to hơn; màn hình rộng thì vé cao hết màn hình. */
function ZoomCard({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const tall = useMedia('(orientation: portrait) and (max-width: 700px)')
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#140103f2] py-3" role="dialog" aria-modal aria-label="Vé phóng to" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={tall ? 'zoom-tall' : ''} style={{ width: tall ? '97vw' : 'min(94vw, max(330px, (100dvh - 90px) * .8))' }}>{children}</div>
      <button className="btn btn-gold btn-sm sticky bottom-2 mt-2" onClick={onClose}>Thu nhỏ</button>
    </div>
  )
}

function Result({ v, a, onClose }: { v: View; a: Actions; onClose: () => void }) {
  const names = [...new Set(v.winners.map((w) => w.name))], [detail, setDetail] = useState(false)
  const own = v.winners.some((w) => v.decks.some((d) => d.playerId === w.playerId)) && v.mode !== 'local'
  return (
    <motion.div className="fixed inset-0 z-40 overflow-y-auto bg-[#140103e6]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="dialog" aria-modal aria-label="Kết quả ván chơi">
      <div className={`mx-auto flex min-h-full flex-col justify-center gap-5 px-4 py-8 text-paper ${names.length ? `lg:grid lg:content-center lg:items-start lg:gap-x-8 ${v.winners.length > 1 ? 'max-w-3xl lg:max-w-6xl lg:grid-cols-[380px_1fr]' : 'max-w-3xl lg:max-w-5xl lg:grid-cols-2'}` : 'max-w-xl'}`}>
        {names.length ? <>
          <motion.div className="relative rounded-2xl bg-linear-to-b from-[#e8263a] to-[#b00d20] px-6 py-8 text-center" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 15 }}>
            <Bulbs inset={9} radius={10} />
            <p className="font-slab text-5xl leading-none text-gold sm:text-6xl">Lô tô!</p>
            <p className="mt-4 font-slab text-2xl text-balance break-words sm:text-3xl">{own && names.length === 1 ? 'Bạn thắng rồi!' : `${names.join(', ')} ${names.length > 1 ? 'cùng thắng' : 'thắng rồi'}!`}</p>
            <p className="mt-2">{ruleLabel(v.settings)} sau {v.called.length} số</p>
          </motion.div>
          <div className={`grid gap-3 lg:col-start-2 lg:row-span-3 lg:row-start-1 ${v.winners.length > 1 ? 'sm:grid-cols-2' : 'mx-auto w-full max-w-sm lg:max-w-[calc((100dvh-4rem)*.78)]'}`}>{v.winners.map((w, i) => (
            <div key={w.id}><Ticket card={{ id: w.cardId, no: 1, grid: w.grid, marks: v.called.slice(0, w.index) }} index={i} settings={v.settings} called={v.called.slice(0, w.index)} won label={`${w.name}, đủ ở lượt ${w.index} với số ${w.number}`} showStatus={false} /></div>))}</div></>
          : <div className="rounded-2xl bg-panel p-6 text-center text-ink"><p className="font-slab text-3xl">{v.status === 'cancelled' ? 'Ván đã dừng' : 'Chưa ai thắng ván này'}</p><p className="mt-2 text-muted">Đã gọi {v.called.length} số.</p></div>}
        {detail && <section className="rounded-2xl bg-panel p-4 text-ink"><h2 className="font-slab text-lg">Thứ tự các số đã gọi</h2><ol className="mt-2 flex flex-wrap gap-1.5">{v.called.map((n) => <li key={n}><Ball n={n} className="w-9" /></li>)}</ol>
          <button className="btn btn-soft btn-sm mt-4" onClick={onClose}>Xem lại bàn chơi</button></section>}
        <div className={`grid gap-3 sm:grid-cols-3 ${names.length ? 'lg:grid-cols-1' : ''}`}>
          <button className="btn btn-soft" onClick={() => setDetail(!detail)} aria-expanded={detail}>{detail ? 'Ẩn kết quả' : 'Xem kết quả'}</button>
          {v.canControl ? <button className="btn btn-gold" onClick={() => { hush(); a.again() }}>Chơi ván mới</button> : <p className="grid min-h-12 place-items-center rounded-xl bg-panel px-2 text-center text-sm font-semibold text-ink">Chờ quản trò mở ván mới</p>}
          <button className="btn btn-soft" onClick={() => { hush(); if (v.mode !== 'online') useLocal.getState().clear(); a.home(); if (v.mode !== 'online') go('home') }}>Về trang chủ</button>
        </div>
      </div>
    </motion.div>
  )
}
