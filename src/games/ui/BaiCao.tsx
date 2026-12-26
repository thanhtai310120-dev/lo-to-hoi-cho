import { useEffect, useState } from 'react'
import { scoreName, type BCView } from '../baicao'
import { PlayingCard } from './Card'
import { BetPicker, CardRow, Pill, SeatSwitch, SeatTag } from './common'
import { TurnBar } from './Shell'
import type { BoardProps } from './boards'

export function BaiCaoBoard({ v: raw, me, act, now, busy, humans, setMe, local }: BoardProps) {
  const v = raw as BCView, base = Number(v.settings.bet), [peek, setPeek] = useState(0)
  useEffect(() => setPeek(0), [v.hand])
  const betting = v.phase === 'bet' && !v.over, flipped = me !== null && (v.flipped[me] || v.over), iAmCai = me !== null && me === v.cai
  const xu = (n: number) => n.toLocaleString('vi-VN')
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 text-ink">
      {iAmCai ? <p className="felt jade rounded-2xl px-3 py-3 text-center font-slab text-lg text-[#f7d36b]">Bạn làm cái: ăn hoặc đền cho từng nhà con</p>
        : <section className="felt jade flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-[26px] px-3 py-4 flex-col items-center justify-center gap-1.5 px-3 py-3" aria-label="Nhà cái">
          <p className="font-slab text-lg text-[#f7d36b]">{v.cai < 0 ? 'Nhà cái (máy)' : `Nhà cái: ${v.seats[v.cai].name}`} {v.dealer && <span className="font-sans text-sm font-extrabold text-[#fff4dc]">· {scoreName(v.dealer)}</span>}</p>
          <CardRow cards={v.dealer} count={betting ? 0 : 3} />
          {betting && <p className="muted-ink text-sm font-semibold">Đang chờ nhà con đặt cược</p>}
        </section>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {v.seats.map((s, i) => i === me ? null : (
          <SeatTag key={s.id} name={s.name} bot={s.bot} chips={v.chips[i]} delta={v.over ? v.delta[i] : null}>
            {i === v.cai ? <Pill tone="gold">Làm cái</Pill> : <>
              <Pill>{xu(v.bets[i])} xu</Pill>{betting && v.ready[i] && <Pill tone="gold">Xong</Pill>}
              {v.open[i] ? <Pill tone="gold">{scoreName(v.open[i]!)}</Pill> : !betting && <Pill>Chưa lật</Pill>}</>}
          </SeatTag>))}
      </div>
      <div className="mt-auto space-y-2">
        <p className="text-center text-xs opacity-80" aria-live="polite">{v.log.at(-1)}</p>
        {v.due && !v.over && <TurnBar start={v.phaseStart} due={v.due} now={now} />}
        {me !== null && <>
          {local && !v.over && <SeatSwitch humans={humans} me={me} names={v.seats.map((x) => x.name)} setMe={setMe} done={(i) => (betting ? v.ready[i] : v.flipped[i])} />}
          <p className="flex justify-between px-1 text-sm font-extrabold"><span>{v.seats[me].name} (bạn){iAmCai && ' · làm cái'}</span>
            <span>{flipped && v.mine.length ? scoreName(v.mine) : iAmCai || betting ? '' : `Cược ${xu(v.bets[me])} xu`}{v.over && v.delta[me] !== 0 && <span className={`ml-2 rounded px-1.5 ${v.delta[me] > 0 ? 'bg-[#1f7a5a] text-white' : 'bg-fest'}`}>{v.delta[me] > 0 ? '+' : ''}{xu(v.delta[me])}</span>}</span></p>
          {betting ? (iAmCai ? <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-sm font-semibold">Bạn làm cái, chờ nhà con đặt cược</p>
            : <BetPicker chips={v.chips[me]} value={v.bets[me]} base={base} ready={v.ready[me]} busy={busy} onBet={(n) => act({ bet: n })} onReady={() => act({ ready: true })} />) : <>
            <div className="flex justify-center gap-2 py-1" style={{ '--cw': 'min(92px, calc((100vw - 64px) / 3.3))' } as React.CSSProperties}>
              {v.mine.map((c, k) => <PlayingCard key={c} c={c} back={!flipped && k >= peek} className={!flipped && k < peek ? 'flip-in' : ''} />)}
            </div>
            {!flipped ? <div className="flex gap-2">
              {peek < 3 && <button className="btn btn-soft flex-1" onClick={() => setPeek(peek + 1)}>Nặn từng lá</button>}
              <button className="btn btn-gold flex-1" disabled={busy} onClick={() => { setPeek(0); act({ flip: true }) }}>Lật bài</button>
            </div> : <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-sm font-semibold">{v.over ? 'Ván sau tự bắt đầu' : 'Chờ mọi người lật bài'}</p>}
          </>}
        </>}
      </div>
    </div>
  )
}
