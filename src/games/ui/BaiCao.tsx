import { useEffect, useState } from 'react'
import { BET_STEPS, scoreName, type BCView } from '../baicao'
import { PlayingCard } from './Card'
import { CardRow, Pill, SeatSwitch, SeatTag } from './common'
import { TurnBar } from './Shell'
import type { BoardProps } from './boards'

export function BaiCaoBoard({ v: raw, me, act, now, busy, humans, setMe, local }: BoardProps) {
  const v = raw as BCView, base = Number(v.settings.bet), [peek, setPeek] = useState(0)
  useEffect(() => setPeek(0), [v.hand])
  const betting = v.phase === 'bet' && !v.over, flipped = me !== null && (v.flipped[me] || v.over)
  return (
    <div className="felt mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 rounded-3xl p-2 text-paper sm:p-4">
      <section className="flex flex-col items-center gap-1 pt-1" aria-label="Nhà cái">
        <p className="font-slab text-lg">Nhà cái {v.dealer && <span className="font-sans text-sm font-bold">· {scoreName(v.dealer)}</span>}</p>
        <CardRow cards={v.dealer} count={betting ? 0 : 3} />
        {betting && <p className="text-sm font-semibold">Đang chờ mọi người đặt cược</p>}
      </section>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {v.seats.map((s, i) => i === me ? null : (
          <SeatTag key={s.id} name={s.name} bot={s.bot} chips={v.chips[i]} delta={v.over ? v.delta[i] : null}>
            <Pill>{v.bets[i] * base} xu</Pill>{betting && v.ready[i] && <Pill tone="gold">Xong</Pill>}
            {v.open[i] ? <Pill tone="gold">{scoreName(v.open[i]!)}</Pill> : !betting && <Pill>Chưa lật</Pill>}
          </SeatTag>))}
      </div>
      <div className="mt-auto space-y-2">
        <p className="text-center text-xs opacity-80" aria-live="polite">{v.log.at(-1)}</p>
        {v.due && !v.over && <TurnBar start={v.phaseStart} due={v.due} now={now} />}
        {me !== null && <>
          {local && !v.over && <SeatSwitch humans={humans} me={me} names={v.seats.map((x) => x.name)} setMe={setMe} done={(i) => (betting ? v.ready[i] : v.flipped[i])} />}
          <p className="flex justify-between px-1 text-sm font-extrabold"><span>{v.seats[me].name} (bạn)</span>
            <span>{flipped && v.mine.length ? scoreName(v.mine) : `Cược ${v.bets[me] * base} xu`}{v.over && v.delta[me] !== 0 && <span className={`ml-2 rounded px-1.5 ${v.delta[me] > 0 ? 'bg-gold text-plum' : 'bg-fest'}`}>{v.delta[me] > 0 ? '+' : ''}{v.delta[me]}</span>}</span></p>
          {betting ? <>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Mức cược">
              {BET_STEPS.map((b) => <button key={b} role="radio" aria-checked={v.bets[me] === b} disabled={v.ready[me] || busy} onClick={() => act({ bet: b })}
                className={`min-h-12 rounded-xl font-extrabold ${v.bets[me] === b ? 'bg-gold text-plum' : 'bg-black/30'}`}>{b * base}</button>)}
            </div>
            <button className="btn btn-gold w-full" disabled={v.ready[me] || busy} onClick={() => act({ ready: true })}>{v.ready[me] ? 'Đã chốt, chờ người khác' : `Chốt cược ${v.bets[me] * base} xu`}</button>
          </> : <>
            <div className="flex justify-center gap-2 py-1" style={{ '--cw': 'min(92px, calc((100vw - 64px) / 3.3))' } as React.CSSProperties}>
              {v.mine.map((c, k) => <PlayingCard key={c} c={c} back={!flipped && k >= peek} className={!flipped && k < peek ? 'flip-in' : ''} />)}
            </div>
            {!flipped ? <div className="flex gap-2">
              {peek < 3 && <button className="btn btn-soft flex-1" onClick={() => setPeek(peek + 1)}>Nặn từng lá</button>}
              <button className="btn btn-gold flex-1" disabled={busy} onClick={() => { setPeek(0); act({ flip: true }) }}>Lật bài</button>
            </div> : <p className="grid min-h-12 place-items-center rounded-xl bg-black/25 text-sm font-semibold">{v.over ? 'Ván sau tự bắt đầu' : 'Chờ mọi người lật bài'}</p>}
          </>}
        </>}
      </div>
    </div>
  )
}
