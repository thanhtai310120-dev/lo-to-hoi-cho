import { useEffect, useMemo, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { beats, botMove, comboOf, describe, type TLState, type TLView } from '../tienlen'
import { PlayingCard } from './Card'
import { TurnBar } from './Shell'
import { SeatTag } from './common'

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
    const turn = v.turn === i && !v.over, pl = place(i), cong = (v.cong ?? []).includes(i)
    return (
      <div key={i} className="min-w-0 flex-1 basis-0">
        <SeatTag name={v.seats[i].name} bot={v.seats[i].bot} active={turn} turn={{ start: v.turnStart, due: v.due, now }}>
          {cong ? <span className="tet-chip red">Cóng</span> : pl ? <span className="tet-chip gold">{pl}</span>
            : <span className="flex items-center gap-1"><PlayingCard back style={{ '--cw': '11px', borderWidth: 1 } as React.CSSProperties} />{v.counts[i]}</span>}
          {v.passed[i] && !pl && !cong && <span className="tet-chip">Bỏ</span>}
        </SeatTag>
      </div>)
  }
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 text-ink">
      <div className="flex gap-1.5">{others.map(seatBox)}</div>
      <section className="felt flex min-h-44 flex-1 rounded-[26px] flex-col items-center justify-center gap-2 px-3 py-4" aria-live="polite">
        {v.trick ? <>
          <div key={v.trick.cards.join()} className="pop flex justify-center" style={{ '--cw': 'clamp(50px, 13vw, 84px)' } as React.CSSProperties}>{v.trick.cards.map((c, k) => <PlayingCard key={c} c={c} style={{ marginLeft: k ? 'calc(var(--cw) * -0.38)' : 0, rotate: `${(k - (v.trick!.cards.length - 1) / 2) * 4}deg` }} />)}</div>
          <p className="rounded-full bg-white px-3 py-1 text-sm font-bold text-ink shadow-[0_2px_6px_#7a3b1a22]">{v.seats[v.trick.by].name}: {describe(v.trick.cards)}</p>
        </> : !v.over && <p className="font-slab text-xl text-[#c8102e]">{v.seats[v.turn].name} {me === v.turn ? '(bạn) ' : ''}dẫn bài</p>}
        <p className="muted-ink max-w-md text-center text-xs font-semibold">{v.log.at(-1)}</p>
      </section>
      {v.over && v.reveal && me !== null && <p className="text-center text-sm">Ván đã xong.</p>}
      {me !== null && <>
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <span className="font-extrabold">{v.seats[me].name} (bạn){place(me) && <span className="ml-2 rounded bg-gold px-1.5 text-plum">{place(me)}</span>}</span>
          <span className="truncate text-right opacity-90">{hint}</span>
        </div>
        {myTurn && <TurnBar start={v.turnStart} due={v.due} now={now} />}
        <div className="fan overflow-x-auto pb-2" style={{ '--cw': 'min(80px, calc((100vw - 56px) / 7.6))' } as React.CSSProperties}>
          {mine.map((c, k) => { const mid = (mine.length - 1) / 2, d = k - mid; return <PlayingCard key={c} c={c} sel={sel.includes(c)} style={{ '--k': d, '--k2': d * d } as React.CSSProperties} onClick={() => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))} /> })}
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
