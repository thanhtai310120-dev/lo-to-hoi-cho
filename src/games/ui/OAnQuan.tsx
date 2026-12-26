import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Bot } from 'lucide-react'
import { legal, type OQState } from '../oanquan'
import { TurnBar } from './Shell'
import type { BoardProps } from './boards'

/** Rải sỏi trong một ô: tối đa 14 viên, còn lại ghi số. */
function Stones({ n, big }: { n: number; big?: boolean }) {
  const shown = Math.min(n, 10)
  return (
    <span className="relative flex flex-wrap content-center items-center justify-center gap-[3px] p-1">
      {big && <span className="size-[clamp(18px,4.5vw,30px)] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff3c4,#ffc629_55%,#b37d00)] shadow-[0_2px_4px_#0008]" aria-hidden />}
      {Array.from({ length: shown }, (_, i) => <span key={i} className="size-[clamp(6px,1.6vw,11px)] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#d8cfc0_60%,#8d8270)] shadow-[0_1px_1px_#0006]" aria-hidden />)}
    </span>
  )
}

export function OAnQuanBoard({ v: raw, me, act, now, busy, local }: BoardProps) {
  const v = raw as OQState, pov = local ? 0 : me ?? 0, flip = me !== null && me !== pov ? -1 : 1, myTurn = me !== null && v.turn === me && !v.over
  const [pick, setPick] = useState<number | null>(null), [trail, setTrail] = useState<number[]>([])
  useEffect(() => { setPick(null) }, [v.turn, v.hand])
  useEffect(() => {
    if (!v.last) return
    const path = v.last.path, timers: number[] = []
    path.forEach((_, i) => timers.push(window.setTimeout(() => setTrail(path.slice(Math.max(0, i - 2), i + 1)), i * 110)))
    timers.push(window.setTimeout(() => setTrail(v.last!.took.length ? v.last!.took : []), path.length * 110))
    timers.push(window.setTimeout(() => setTrail([]), path.length * 110 + 900))
    return () => timers.forEach(clearTimeout)
  }, [v.last])
  const off = pov === 0 ? 0 : 6, at = (k: number) => (k + off) % 12
  const bottom = [1, 2, 3, 4, 5].map(at), top = [11, 10, 9, 8, 7].map(at), leftQ = at(0), rightQ = at(6)
  const can = myTurn ? legal(v, me!) : []
  const cell = (i: number) => {
    const q = i === 0 || i === 6, ok = can.includes(i)
    return (
      <button key={i} disabled={!ok || busy} onClick={() => setPick(pick === i ? null : i)} aria-label={`Ô ${q ? 'quan' : 'dân'}, ${v.cells[i]} sỏi${q && v.quan[i === 0 ? 0 : 1] ? ', còn quan' : ''}`}
        className={`relative grid min-h-0 place-items-center border-[#6b3f1d] bg-[#c99561]/30 text-paper ${q ? 'row-span-2 border-[3px]' : 'aspect-square border-[3px]'} ${ok ? 'cursor-pointer hover:bg-gold/25' : ''} ${pick === i ? 'bg-gold/40' : ''} ${trail.includes(i) ? 'trail bg-gold/30' : ''}`}
        style={q ? { borderRadius: i === leftQ ? '999px 0 0 999px' : '0 999px 999px 0' } : undefined}>
        <Stones n={v.cells[i]} big={q && v.quan[i === 0 ? 0 : 1]} />
        <span className="absolute bottom-0.5 right-1 text-xs font-extrabold tabular-nums opacity-90">{v.cells[i] || ''}</span>
      </button>)
  }
  const tag = (seat: number) => (
    <div className={`seat !rounded-2xl justify-between gap-2 !py-2 !pl-3 ${v.turn === seat && !v.over ? 'active' : ''}`}>
      <span className="flex items-center gap-1 truncate font-extrabold">{v.seats[seat].bot && <Bot size={15} />}{v.seats[seat].name}{seat === me && ' (bạn)'}</span>
      <span className="font-slab text-lg tabular-nums text-[#f7d36b]">{v.points[seat]} điểm</span>
    </div>)
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 text-ink">
      {tag(1 - pov)}
      <div className="felt grid flex-1 place-items-center rounded-[26px] px-3 py-8 sm:px-6"><div className="grid w-full grid-cols-[0.8fr_repeat(5,1fr)_0.8fr] grid-rows-2 overflow-hidden rounded-[999px] bg-[linear-gradient(#c58a52,#9a6235)] p-1.5 shadow-[inset_0_2px_6px_#0006,0_0_0_3px_#e2b04a,0_14px_28px_#000a]">
        {cell(leftQ)}{top.map(cell)}{cell(rightQ)}{bottom.map(cell)}
      </div></div>
      <p className="text-center text-xs opacity-85" aria-live="polite">{v.log.at(-1)}</p>
      {tag(pov)}
      {myTurn && <TurnBar start={v.turnStart} due={v.due} now={now} />}
      {me !== null && (myTurn ? (pick === null ? <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-center text-sm font-semibold">{`Chạm một ô dân của ${v.seats[me].name} (${me === pov ? 'hàng dưới' : 'hàng trên'}) để bốc sỏi`}</p>
        : <div className="flex gap-2">
          <button className="btn btn-gold flex-1" disabled={busy} onClick={() => act({ cell: pick, dir: -flip })}><ArrowLeft size={18} /> Rải sang trái</button>
          <button className="btn btn-gold flex-1" disabled={busy} onClick={() => act({ cell: pick, dir: flip })}>Rải sang phải <ArrowRight size={18} /></button>
        </div>) : <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-sm font-semibold">{v.over ? 'Ván đã xong' : `Chờ ${v.seats[v.turn].name} đi`}</p>)}
    </div>
  )
}
