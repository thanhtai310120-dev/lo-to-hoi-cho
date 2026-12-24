/**
 * Bàn online chạy qua kênh realtime của Supabase, không cần máy chủ trò chơi riêng.
 * Máy của chủ bàn chạy luật (cùng Engine như chơi với máy), mọi người gửi nước đi và nhận ảnh chụp bàn qua kênh.
 * Bài riêng của từng người được mã hóa bằng khóa chung ECDH + AES-GCM giữa người đó và chủ bàn, người khác trong kênh không đọc được.
 */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { connect } from '../online/backend'
import { cryptoRng } from './core/rng'
import { advance, nextDue } from './core/run'
import { Illegal, type BaseState, type GameId, type Seat, type Settings } from './core/types'
import { engineOf } from './registry'
import type { TableSnap } from './online'
import { walletXu } from './wallet'

// ---------- Danh tính và mã hóa ----------
type Pub = { kty: string; crv: string; x: string; y: string }
interface Ident { cid: string; pub: Pub; priv: CryptoKey }
const ID_KEY = 'tet-id'
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
const b64 = (b: ArrayBuffer | Uint8Array) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* trình duyệt chặn lưu */ } },
}
let ident: Promise<Ident> | null = null
export function identity(): Promise<Ident> {
  ident ??= (async () => {
    const saved = store.get(ID_KEY)
    if (saved) {
      try { const x = JSON.parse(saved); return { cid: x.cid, pub: x.pub, priv: await crypto.subtle.importKey('jwk', x.priv, ECDH, false, ['deriveKey']) } } catch { /* tạo lại */ }
    }
    const kp = await crypto.subtle.generateKey(ECDH, true, ['deriveKey'])
    const p = await crypto.subtle.exportKey('jwk', kp.publicKey), priv = await crypto.subtle.exportKey('jwk', kp.privateKey)
    const pub: Pub = { kty: p.kty!, crv: p.crv!, x: p.x!, y: p.y! }, cid = 'u' + b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[+/=]/g, '')
    store.set(ID_KEY, JSON.stringify({ cid, pub, priv }))
    return { cid, pub, priv: await crypto.subtle.importKey('jwk', priv, ECDH, false, ['deriveKey']) }
  })()
  return ident
}
const keys = new Map<string, Promise<CryptoKey>>()
function sharedKey(priv: CryptoKey, pub: Pub): Promise<CryptoKey> {
  const k = pub.x + pub.y
  if (!keys.has(k)) keys.set(k, crypto.subtle.importKey('jwk', { ...pub, ext: true }, ECDH, false, [])
    .then((p) => crypto.subtle.deriveKey({ name: 'ECDH', public: p }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])))
  return keys.get(k)!
}
type Box = { iv: string; d: string }
async function seal(key: CryptoKey, obj: unknown): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { iv: b64(iv), d: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)))) }
}
async function unseal<T>(key: CryptoKey, box: Box): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.d))
  return JSON.parse(new TextDecoder().decode(plain))
}

// ---------- Kênh ----------
type Msg =
  | { t: 'hi'; cid: string; name: string; pub: Pub; xu?: number }
  | { t: 'act'; cid: string; box: Box }
  | { t: 'ping'; cid: string }
  | { t: 'snap'; v: number; hpub: Pub; host: string; box: Record<string, Box> }
  | { t: 'no'; to: string; code: string }
  | { t: 'err'; to: string; code: string }
  | { t: 'gone' }
async function openChannel(code: string, onMsg: (m: Msg) => void, onState: (ok: boolean) => void): Promise<RealtimeChannel> {
  const c = await connect()
  const ch = c.channel(`tet-${code}`, { config: { broadcast: { self: false, ack: false } } })
  ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload as Msg))
  await new Promise<void>((ok, fail) => {
    let first = true
    ch.subscribe((status) => {
      const up = status === 'SUBSCRIBED'
      onState(up)
      if (first && (up || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) { first = false; if (up) ok(); else fail(new Illegal('NETWORK')) }
    })
  })
  return ch
}
const send = (ch: RealtimeChannel, m: Msg) => ch.send({ type: 'broadcast', event: 'm', payload: m })

export interface Relay {
  isHost: boolean
  code: string
  act(move: unknown): Promise<void>
  start(): Promise<void>
  addBot(): Promise<void>
  kick(seat: string): Promise<void>
  update(name: string, settings: Settings): Promise<void>
  leave(): Promise<void>
  close(): void
}
export interface RelayEvents { snap(s: TableSnap): void; link(l: 'live' | 'polling' | 'offline'): void; error(code: string): void; fatal(code: string): void }

// ---------- Chủ bàn ----------
interface HostSeat { id: string; name: string; bot: boolean; chips: number; seatNo: number; pub?: Pub; seen: number }
export interface HostData {
  code: string; game: GameId; name: string; settings: Settings; status: 'lobby' | 'playing'
  version: number; seats: HostSeat[]; state: BaseState | null; settled: number; kicked: string[]; host: string
}
const hostKey = (code: string) => `tet-host-${code}`
const BOT_NAMES = ['Máy Tí', 'Máy Sửu', 'Máy Dần', 'Máy Mão', 'Máy Thìn', 'Máy Tỵ', 'Máy Ngọ', 'Máy Mùi', 'Máy Thân']
const WORDS = ['TET', 'PHAO', 'QUAT', 'DEN', 'BANH', 'MUT', 'LIXI', 'CHUC', 'PHUC', 'LOC', 'THO', 'XUAN', 'HOI', 'DINH', 'KEO', 'TAO', 'NEP', 'GIO', 'VUI', 'HEN']
export const newCode = () => `${WORDS[cryptoRng(WORDS.length)]}-${String(cryptoRng(10000)).padStart(4, '0')}`
export const hasHostData = (code: string) => !!store.get(hostKey(code))

export async function hostTable(init: HostData | string, ev: RelayEvents): Promise<Relay> {
  const me = await identity()
  let d: HostData
  if (typeof init === 'string') {
    const raw = store.get(hostKey(init))
    if (!raw) throw new Illegal('TABLE_NOT_FOUND')
    d = JSON.parse(raw)
  } else d = init
  const E = engineOf(d.game)!
  let ch: RealtimeChannel | null = null, dead = false, lastSent = 0, pubTimer: number | null = null
  const live = () => d.seats.slice().sort((a, b) => a.seatNo - b.seatNo)
  const seatsFor = (): Seat[] => live().map((x) => ({ id: x.id, name: x.name, bot: x.bot, chips: x.chips }))
  const settle = () => {
    const s = d.state
    if (s && s.over && d.settled !== s.hand) { s.seats.forEach((x, i) => { const h = d.seats.find((y) => y.id === x.id); if (h) h.chips = s.chips[i] }); d.settled = s.hand }
  }
  const snapFor = (cid: string): TableSnap => {
    const s = d.state, idx = s ? s.seats.findIndex((x) => x.id === cid) : -1, now = Date.now()
    return {
      serverNow: now,
      table: { id: d.code, code: d.code, game: d.game, name: d.name, status: d.status, settings: d.settings, version: d.version, dueAt: s ? nextDue(E, s) : null, maxSeats: E.max },
      me: { seatId: cid, isHost: cid === d.host },
      seats: live().map((x) => ({ id: x.id, name: x.name, bot: x.bot, chips: x.chips, seatNo: x.seatNo, isHost: x.id === d.host, online: x.bot || x.id === d.host || now - x.seen < 15_000 })),
      view: s ? E.view(s, idx >= 0 ? idx : null) : null,
    }
  }
  const save = () => { if (!dead) store.set(hostKey(d.code), JSON.stringify(d)) }
  /** Gửi ảnh chụp cho từng người, mỗi người một hộp mã hóa. Gộp các thay đổi sát nhau thành một lần gửi. */
  const flush = async () => {
    pubTimer = null; if (!ch || dead) return
    lastSent = Date.now()
    const box: Record<string, Box> = {}
    await Promise.all(d.seats.filter((x) => !x.bot && x.id !== d.host && x.pub).map(async (x) => { box[x.id] = await seal(await sharedKey(me.priv, x.pub!), snapFor(x.id)) }))
    void send(ch, { t: 'snap', v: d.version, hpub: me.pub, host: d.host, box })
  }
  const publish = (bump = true) => {
    if (bump) d.version++
    settle(); save(); ev.snap(snapFor(d.host))
    if (pubTimer === null) pubTimer = window.setTimeout(() => void flush(), Math.max(0, 120 - (Date.now() - lastSent)))
  }
  const seatIdx = (cid: string) => d.state ? d.state.seats.findIndex((x) => x.id === cid) : -1
  const doAct = (cid: string, move: unknown) => {
    const s = d.state, i = seatIdx(cid)
    if (!s) throw new Illegal('BAD_STATUS')
    if (i < 0) throw new Illegal('NOT_IN_HAND')
    const now = Date.now()
    d.state = advance(E, E.act(advance(E, s, seatsFor, d.settings, now, cryptoRng), i, move, now, cryptoRng), seatsFor, d.settings, now, cryptoRng)
    publish()
  }
  const uniqueName = (name: string, cid: string) => {
    let n = name.trim().slice(0, 24) || 'Khách', k = 1
    const base = n
    while (d.seats.some((x) => x.id !== cid && x.name.toLowerCase() === n.toLowerCase())) n = `${base.slice(0, 20)} ${++k}`
    return n
  }
  const freeNo = () => { for (let n = 0; ; n++) if (!d.seats.some((x) => x.seatNo === n)) return n }
  const onMsg = async (m: Msg) => {
    if (dead) return
    if (m.t === 'hi') {
      const x = d.seats.find((y) => y.id === m.cid)
      if (x) {
        if (x.pub && (x.pub.x !== m.pub.x || x.pub.y !== m.pub.y)) return
        x.pub = m.pub; x.seen = Date.now(); publish(false); return
      }
      if (d.kicked.includes(m.cid)) return void send(ch!, { t: 'no', to: m.cid, code: 'KICKED' })
      if (d.seats.length >= E.max) return void send(ch!, { t: 'no', to: m.cid, code: 'ROOM_FULL' })
      d.seats.push({ id: m.cid, name: uniqueName(m.name, m.cid), bot: false, chips: Math.max(1, Math.min(10_000_000, Math.round(Number(m.xu) || 1000))), seatNo: freeNo(), pub: m.pub, seen: Date.now() })
      return publish()
    }
    if (m.t === 'ping') { const x = d.seats.find((y) => y.id === m.cid); if (x) { const was = Date.now() - x.seen < 15_000; x.seen = Date.now(); if (!was) publish() } return }
    if (m.t === 'act') {
      const x = d.seats.find((y) => y.id === m.cid); if (!x?.pub) return
      let body: { n: number; move?: unknown; bye?: boolean }
      try { body = await unseal(await sharedKey(me.priv, x.pub), m.box) } catch { return }
      x.seen = Date.now()
      if (body.bye) {
        d.seats = d.seats.filter((y) => y.id !== x.id)
        if (d.state && !d.state.over) d.state = { ...d.state, seats: d.state.seats.map((y) => (y.id === x.id ? { ...y, bot: true, name: `${y.name} (máy đánh thay)` } : y)) }
        return publish()
      }
      try { doAct(x.id, body.move) } catch (e) { if (e instanceof Illegal) void send(ch!, { t: 'err', to: x.id, code: e.code }); else throw e }
    }
  }
  ch = await openChannel(d.code, (m) => void onMsg(m), (ok) => ev.link(ok ? 'live' : 'offline'))
  const timer = window.setInterval(() => {
    if (dead) return
    const s = d.state, now = Date.now()
    if (s) { const due = nextDue(E, s); if (due !== null && due <= now) { d.state = advance(E, s, seatsFor, d.settings, now, cryptoRng); if (d.state !== s) publish() } }
    if (now - lastSent > 4000) void flush()
  }, 200)
  publish(false)
  const check = (f: () => void) => async () => { f(); publish() }
  return {
    isHost: true, code: d.code,
    act: async (move) => doAct(d.host, move),
    start: check(() => {
      const fresh = seatsFor()
      if (fresh.length < E.min) throw new Illegal('NEED_MORE_PLAYERS')
      if (d.state && !d.state.over) throw new Illegal('BAD_STATUS')
      d.state = E.start(fresh, d.settings, d.state, Date.now(), cryptoRng); d.status = 'playing'
    }),
    addBot: check(() => {
      if (d.seats.length >= E.max) throw new Illegal('ROOM_FULL')
      const name = BOT_NAMES.find((n) => !d.seats.some((x) => x.name === n)) ?? 'Máy'
      d.seats.push({ id: 'b' + Math.random().toString(36).slice(2, 10), name, bot: true, chips: 1000, seatNo: freeNo(), seen: 0 })
    }),
    leave: async () => { if (ch) await send(ch, { t: 'gone' }); dead = true; store.set(hostKey(d.code), null); clearInterval(timer); if (pubTimer) clearTimeout(pubTimer); void ch?.unsubscribe() },
    close: () => { dead = true; clearInterval(timer); void ch?.unsubscribe() },
    kick: async (seat: string) => {
      const x = d.seats.find((y) => y.id === seat)
      if (!x || x.id === d.host) throw new Illegal('PLAYER_NOT_FOUND')
      if (d.state && !d.state.over && d.state.seats.some((y) => y.id === seat)) throw new Illegal('BAD_STATUS')
      d.seats = d.seats.filter((y) => y.id !== seat)
      if (!x.bot) { d.kicked.push(seat); if (ch) void send(ch, { t: 'no', to: seat, code: 'KICKED' }) }
      publish()
    },
    update: async (name: string, settings: Settings) => { d.name = name.trim().slice(0, 40) || d.name; d.settings = E.clean(settings); publish() },
  }
}

export async function createHosted(game: GameId, name: string, me: string, settings: Settings, ev: RelayEvents) {
  const id = await identity(), E = engineOf(game)!
  const d: HostData = {
    code: newCode(), game, name: name.trim().slice(0, 40) || 'Bàn chơi Tết', settings: E.clean(settings), status: 'lobby', version: 1,
    seats: [{ id: id.cid, name: me.trim().slice(0, 24) || 'Chủ bàn', bot: false, chips: walletXu(), seatNo: 0, seen: Date.now() }], state: null, settled: 0, kicked: [], host: id.cid,
  }
  return hostTable(d, ev)
}

// ---------- Người vào bàn ----------
export async function joinTable(code: string, name: string, ev: RelayEvents): Promise<Relay> {
  const me = await identity()
  let ch: RealtimeChannel | null = null, dead = false, version = 0, hpub: Pub | null = null, lastSnap = 0, n = 0
  let joined: (() => void) | null = null, refused: ((code: string) => void) | null = null
  const onMsg = async (m: Msg) => {
    if (dead) return
    if (m.t === 'snap') {
      lastSnap = Date.now()
      const box = m.box[me.cid]; if (!box || m.v < version) return
      try {
        hpub = m.hpub
        const s = await unseal<TableSnap>(await sharedKey(me.priv, m.hpub), box)
        if (s.table.version < version) return
        version = s.table.version; ev.snap(s); ev.link('live'); joined?.()
      } catch { /* hộp không dành cho khóa này */ }
      return
    }
    if ((m.t === 'no' || m.t === 'err') && m.to === me.cid) {
      if (m.t === 'no') { if (refused) refused(m.code); else ev.fatal(m.code) } else ev.error(m.code)
      return
    }
    if (m.t === 'gone') ev.fatal('HOST_GONE')
  }
  ch = await openChannel(code, (m) => void onMsg(m), (ok) => { if (!ok) ev.link('offline') })
  const hi = () => void send(ch!, { t: 'hi', cid: me.cid, name, pub: me.pub, xu: walletXu() })
  await new Promise<void>((ok, fail) => {
    let tries = 0
    const t = window.setInterval(() => { if (++tries > 7) { clearInterval(t); fail(new Illegal('NO_HOST')) } else hi() }, 1200)
    joined = () => { clearInterval(t); joined = null; refused = null; ok() }
    refused = (c) => { clearInterval(t); fail(new Illegal(c)) }
    hi()
  }).catch((e) => { dead = true; void ch?.unsubscribe(); throw e })
  const timer = window.setInterval(() => {
    if (dead) return
    if (Date.now() - lastSnap > 12_000) { ev.link('offline'); hi() }
    void send(ch!, { t: 'ping', cid: me.cid })
  }, 5000)
  const sendAct = async (body: Record<string, unknown>) => {
    if (!hpub) throw new Illegal('NETWORK')
    const r = await send(ch!, { t: 'act', cid: me.cid, box: await seal(await sharedKey(me.priv, hpub), { n: ++n, ...body }) })
    if (r !== 'ok') throw new Illegal('NETWORK')
  }
  const hostOnly = async () => { throw new Illegal('NOT_HOST') }
  return {
    isHost: false, code,
    act: (move) => sendAct({ move }),
    start: hostOnly, addBot: hostOnly, kick: hostOnly, update: hostOnly,
    leave: async () => { try { await sendAct({ bye: true }) } catch { /* vẫn rời */ } dead = true; clearInterval(timer); void ch?.unsubscribe() },
    close: () => { dead = true; clearInterval(timer); void ch?.unsubscribe() },
  }
}
