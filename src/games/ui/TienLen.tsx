import { useEffect, useMemo, useState } from 'react'
import { Bot, Lightbulb } from 'lucide-react'
import { beats, botMove, comboOf, describe, type TLState, type TLView } from '../tienlen'
import { PlayingCard } from './Card'
import { TurnBar } from './Shell'

const PLACE = ['Nhất', 'Nhì', 'Ba', 'Bét']
export function TienLenBoard({ v, me, act, now, busy }: { v: TLView; me: number | null; act: (m: unknown) => void; now: number; busy?: boolean }) {
  const [sel, setSel] = useState<number[]>([])
  const mine = useMemo(() => [...v.mine].sort((a, b) => a - b), [v.mine])
  useEffect(() => { setSel((s) => s.filter((c) => mine.includes(c))) }, [mine])
  const n = v.seats.length, myTurn = me !== null && v.turn === me && !v.over
  const others = Array.from({ length: n - 1 }, (_, k) => (me === null ? k : (me + 1 + k) % n)).slice(0, me === null ? n : n - 1)
  const combo = comboOf(sel), ok = !!combo && (!v.trick || beats(combo, v.trick.combo)) && (v.mustHave === null || sel.includes(v.mustHave))
  const hint = !sel.length ? (myTurn ? (v.trick ? 'Chọn bộ lớn hơn để chặn, hoặc bỏ lượt.' : v.mustHave !== null ? 'Bạn đi trước, phải đánh lá nhỏ nhất.' : 'Bạn dẫn bài, đánh bộ nào cũng được.') : '')
    : !combo ? 'Mấy lá này không thành bộ.' : !ok ? (v.mustHave !== null && !sel.includes(v.mustHave) ? 'Phải có lá nhỏ nhất của bạn.' : 'Bộ này không chặn được.') : describe(sel)
  const place = (i: number) => (v.done.includes(i) ? PLACE[v.done.indexOf(i)] : null)
  const suggest = () => { if (me === null) return; const m = botMove({ ...(v as unknown as TLState), hands: v.seats.map((_, i) => (i === me ? mine : [])) }, me); setSel('play' in m ? m.play : []) }
  const play = () => { if (ok) { act({ play: sel }); setSel([]) } }
  const seatBox = (i: number) => {
    const turn = v.turn === i && !v.over, pl = place(i)
    return (
      <div key={i} className={`min-w-0 flex-1 rounded-xl px-2 py-1.5 ${turn ? 'bg-gold/90 text-plum' : 'bg-black/25'}`}>
        <p className="flex items-center gap-1 truncate text-sm font-extrabold">{v.seats[i].bot && <Bot size={14} />}<span className="truncate">{v.seats[i].name}</span></p>
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          {pl ? <span className="rounded bg-gold px-1.5 text-plum">{pl}</span> : <><PlayingCard back style={{ '--cw': '14px' } as React.CSSProperties} /> {v.counts[i]} lá</>}
          {v.passed[i] && !pl && <span className="rounded bg-black/40 px-1.5 text-paper">Bỏ lượt</span>}
        </p>
        {turn && <TurnBar start={v.turnStart} due={v.due} now={now} />}
      </div>)
  }
  return (
    <div className="felt mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 rounded-3xl p-2 text-paper sm:p-4">
      <div className="flex gap-1.5">{others.map(seatBox)}</div>
      <section className="flex min-h-40 flex-1 flex-col items-center justify-center gap-2" aria-live="polite">
        {v.trick ? <>
          <div className="flex justify-center" style={{ '--cw': 'clamp(44px, 11vw, 74px)' } as React.CSSProperties}>{v.trick.cards.map((c, k) => <PlayingCard key={c} c={c} style={{ marginLeft: k ? 'calc(var(--cw) * -0.35)' : 0 }} />)}</div>
          <p className="text-sm font-semibold">{v.seats[v.trick.by].name}: {describe(v.trick.cards)}</p>
        </> : !v.over && <p className="rounded-xl bg-black/25 px-4 py-2 font-semibold">{v.seats[v.turn].name} {me === v.turn ? '(bạn) ' : ''}dẫn bài</p>}
        <p className="max-w-md text-center text-xs opacity-80">{v.log.at(-1)}</p>
      </section>
      {v.over && v.reveal && me !== null && <p className="text-center text-sm">Ván đã xong.</p>}
      {me !== null && <>
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <span className="font-extrabold">{v.seats[me].name} (bạn){place(me) && <span className="ml-2 rounded bg-gold px-1.5 text-plum">{place(me)}</span>}</span>
          <span className="truncate text-right opacity-90">{hint}</span>
        </div>
        {myTurn && <TurnBar start={v.turnStart} due={v.due} now={now} />}
        <div className="hand overflow-x-auto pb-1" style={{ '--cw': 'min(76px, calc((100vw - 40px) / 7.6))' } as React.CSSProperties}>
          {mine.map((c) => <PlayingCard key={c} c={c} sel={sel.includes(c)} onClick={() => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))} />)}
          {!mine.length && <p className="py-6 text-center font-semibold">{place(me) ? `Bạn về ${place(me)!.toLowerCase()}!` : 'Hết bài'}</p>}
        </div>
        <div className="flex gap-2">
          <button className="btn btn-soft btn-sm" disabled={!myTurn} onClick={suggest} aria-label="Gợi ý"><Lightbulb size={17} /><span className="max-[380px]:sr-only">Gợi ý</span></button>
          <button className="btn btn-soft btn-sm flex-1" disabled={!myTurn || !v.trick || busy} onClick={() => { act({ pass: true }); setSel([]) }}>Bỏ lượt</button>
          <button className="btn btn-gold btn-sm flex-[2]" disabled={!myTurn || !ok || busy} onClick={play}>Đánh{sel.length ? ` ${sel.length} lá` : ''}</button>
        </div>
      </>}
    </div>
  )
}
