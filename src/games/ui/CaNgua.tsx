import { Bot } from 'lucide-react'
import { absOf, COLOR_NAMES, legalHorses, TRACK, type CNState } from '../cangua'
import { TurnBar } from './Shell'
import type { BoardProps } from './boards'

export const HORSE_COLORS = ['#D7263D', '#2160C4', '#1E9E5A', '#F2B705']
const LIGHT = ['#f6c3c8', '#c4d6f3', '#c2e9d3', '#fbe7a8']
/** Ô đường đua (0..55) ra hàng, cột của lưới 15 × 15, đi theo chiều kim đồng hồ từ góc trên trái. */
export function trackCell(p: number): [number, number] {
  if (p < 14) return [0, p]
  if (p < 28) return [p - 14, 14]
  if (p < 42) return [14, 14 - (p - 28)]
  return [14 - (p - 42), 0]
}
/** Bậc chuồng đích k (1..6) của màu c. */
export function homeCell(c: number, k: number): [number, number] {
  return c === 0 ? [k, 7] : c === 1 ? [7, 14 - k] : c === 2 ? [14 - k, 7] : [7, k]
}
/** Chỗ đứng chờ trong chuồng: góc ngay sau ô xuất phát. */
function stableCell(c: number, h: number): [number, number] {
  const [r0, c0] = [[2, 10], [10, 10], [10, 2], [2, 2]][c], dr = h >> 1, dc = h & 1
  return [r0 + dr, c0 + dc]
}
const DOTS: Record<number, [number, number][]> = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], 6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]] }
export function Die({ n, className = '' }: { n: number | null; className?: string }) {
  return (
    <span className={`grid aspect-square grid-cols-3 grid-rows-3 rounded-xl bg-white p-[14%] shadow-lg ${className}`} aria-label={n ? `Xúc xắc ${n}` : 'Chưa gieo'}>
      {n ? DOTS[n].map(([r, c], i) => <span key={i} className="size-full rounded-full bg-plum" style={{ gridRow: r + 1, gridColumn: c + 1, scale: '0.8' }} />) : <span className="col-span-3 row-span-3 grid place-items-center font-slab text-plum">?</span>}
    </span>
  )
}

export function CaNguaBoard({ v: raw, me, act, now, busy }: BoardProps) {
  const v = raw as CNState, myTurn = me !== null && v.turn === me && !v.over
  const movable = myTurn && v.die !== null ? legalHorses(v, me!, v.die) : []
  const cells: { r: number; c: number; bg: string; key: string }[] = []
  for (let p = 0; p < TRACK; p++) {
    const [r, c] = trackCell(p), owner = [0, 1, 2, 3].find((k) => absOf(k, 0) === p)
    cells.push({ r, c, key: `t${p}`, bg: owner !== undefined ? HORSE_COLORS[owner] : '#fff9ea' })
  }
  for (let k = 0; k < 4; k++) for (let s = 1; s <= 6; s++) { const [r, c] = homeCell(k, s); cells.push({ r, c, key: `h${k}${s}`, bg: LIGHT[k] }) }
  const pieces: { r: number; c: number; color: number; seat: number; h: number; ok: boolean; moved: boolean }[] = []
  v.horses.forEach((hs, seat) => hs.forEach((rel, h) => {
    const color = v.colors[seat]
    const [r, c] = rel < 0 ? stableCell(color, h) : rel < TRACK ? trackCell(absOf(color, rel)) : homeCell(color, rel - TRACK + 1)
    pieces.push({ r, c, color, seat, h, ok: seat === me && movable.includes(h), moved: v.last?.seat === seat && v.last.horse === h })
  }))
  const pos = (r: number, c: number) => ({ gridRow: r + 1, gridColumn: c + 1 })
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 text-ink">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {v.seats.map((s, i) => (
          <div key={s.id} className={`seat !rounded-2xl ${v.turn === i && !v.over ? 'active' : ''}`}>
            <span className="size-4 shrink-0 rounded-full ring-2 ring-white" style={{ background: HORSE_COLORS[v.colors[i]] }} aria-label={`Màu ${COLOR_NAMES[v.colors[i]]}`} />
            <span className="min-w-0 flex-1"><b className="flex items-center gap-1 truncate text-sm">{s.bot && <Bot size={13} />}{s.name}{i === me && ' (bạn)'}</b>
              <span className="text-xs font-semibold">{v.horses[i].filter((r) => r >= TRACK).length}/{v.horses[i].length} về chuồng</span></span>
          </div>))}
      </div>
      <div className="relative mx-auto grid aspect-square w-full max-w-[min(100%,70dvh)] grid-cols-15 grid-rows-[repeat(15,minmax(0,1fr))] gap-[2px] rounded-2xl bg-[radial-gradient(circle,#4a111c,#24060c)] p-1.5 shadow-[0_0_0_3px_#e2b04a,0_16px_30px_#000b]" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
        {[0, 1, 2, 3].map((k) => { const [r, c] = stableCell(k, 0); return <span key={`s${k}`} className="rounded-xl opacity-85 ring-4 ring-inset ring-white/25" style={{ gridRow: `${r} / span 4`, gridColumn: `${c} / span 4`, background: HORSE_COLORS[k] }} /> })}
        {cells.map((x) => <span key={x.key} className="rounded-[4px]" style={{ ...pos(x.r, x.c), background: x.bg }} />)}
        <span className="grid place-items-center p-1" style={{ gridRow: '7 / span 3', gridColumn: '7 / span 3' }}><Die n={v.die ?? v.rolled} className={`w-full ${v.die ? 'pop' : 'opacity-70'}`} key={`${v.turn}-${v.die}`} /></span>
        {pieces.map((x) => (
          <button key={`${x.seat}-${x.h}`} disabled={!x.ok || busy} onClick={() => act({ horse: x.h })} aria-label={`Ngựa ${x.h + 1} màu ${COLOR_NAMES[x.color]}${x.ok ? ', đi được' : ''}`}
            className={`relative z-10 m-[8%] grid place-items-center rounded-full border-2 border-white text-[min(2.4vw,12px)] font-extrabold text-white shadow-md transition ${x.ok ? 'glow animate-pulse cursor-pointer' : ''} ${x.moved ? 'pop' : ''}`}
            style={{ ...pos(x.r, x.c), background: HORSE_COLORS[x.color] }}>{x.h + 1}</button>))}
      </div>
      <p className="text-center text-xs opacity-85" aria-live="polite">{v.log.at(-1)}</p>
      {myTurn && <TurnBar start={v.turnStart} due={v.due} now={now} />}
      {me !== null && (myTurn ? (v.die === null
        ? <button className="btn btn-gold min-h-14 w-full text-lg" disabled={busy} onClick={() => act({ roll: true })}>Gieo xúc xắc</button>
        : <p className="grid min-h-14 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-center text-sm font-semibold">{movable.length ? `Được ${v.die}. Chạm con ngựa đang nhấp nháy để đi.` : `Được ${v.die}, không có ngựa nào đi được.`}</p>)
        : <p className="grid min-h-14 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-sm font-semibold">{v.over ? 'Ván đã xong' : `Chờ ${v.seats[v.turn].name}`}</p>)}
    </div>
  )
}
