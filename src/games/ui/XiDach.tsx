import { handName, kindOf, STAND_MIN, total, type XDView } from '../xidach'
import { BetPicker, CardRow, Pill, SeatSwitch, SeatTag } from './common'
import type { BoardProps } from './boards'

export function XiDachBoard({ v: raw, me, act, now, busy, humans, setMe, local }: BoardProps) {
  const v = raw as XDView, base = Number(v.settings.bet), betting = v.phase === 'bet' && !v.over
  const iAmCai = me !== null && me === v.cai, mine = v.mine, t = mine.length ? total(mine) : 0
  const myTurn = me !== null && !v.over && !betting && (iAmCai ? v.turn < 0 : v.turn === me)
  const need = iAmCai ? STAND_MIN.cai : STAND_MIN.con
  const caiLabel = v.cai < 0 ? 'Nhà cái (máy)' : iAmCai ? 'Bạn làm cái' : `Nhà cái: ${v.seats[v.cai].name}`
  const canCheck = iAmCai && myTurn && (t >= STAND_MIN.cai || mine.length >= 5)
  const status = (i: number) => {
    if (i === v.cai) return <Pill tone="gold">Làm cái</Pill>
    const chk = v.checked?.[i]
    if (!v.over && chk !== null && chk !== undefined && v.shown?.[i]) return <><Pill>{v.bets[i].toLocaleString('vi-VN')} xu</Pill><Pill tone={chk > 0 ? 'gold' : chk < 0 ? 'red' : 'dark'}>Đã xét: {handName(v.shown[i]!)}</Pill></>
    if (iAmCai && myTurn && !betting) return <><Pill>{v.bets[i].toLocaleString('vi-VN')} xu · {v.counts[i]} lá</Pill>
      <button className="tet-chip gold !px-2 !py-1 !text-xs disabled:opacity-40" disabled={!canCheck || busy} onClick={() => act({ check: i })} aria-label={`Xét bài ${v.seats[i].name}`}>Xét bài</button></>
    if (betting) return <><Pill>{v.bets[i].toLocaleString('vi-VN')} xu</Pill>{v.ready[i] && <Pill tone="gold">Xong</Pill>}</>
    if (v.over && v.reveal) return <><Pill>{v.bets[i].toLocaleString('vi-VN')} xu</Pill><Pill tone={v.delta[i] > 0 ? 'gold' : v.delta[i] < 0 ? 'red' : 'dark'}>{handName(v.reveal[i])}</Pill></>
    return <><Pill>{v.bets[i].toLocaleString('vi-VN')} xu</Pill><Pill>{v.stood[i] ? `Dằn ${v.counts[i]} lá` : `${v.counts[i]} lá`}</Pill></>
  }
  const waitText = () => {
    if (v.over) return 'Ván sau tự bắt đầu'
    if (betting) return iAmCai ? 'Bạn làm cái, chờ nhà con đặt cược' : 'Chờ mọi người chốt cược'
    if (iAmCai) return v.turn >= 0 ? `Nhà con ${v.seats[v.turn].name} đang rút, bạn rút sau cùng` : ''
    if (v.stood[me!]) return kindOf(mine) === 'xiban' || kindOf(mine) === 'xidach' ? 'Bài đẹp, chờ lật bài' : 'Bạn đã dằn, chờ nhà cái'
    return v.turn >= 0 ? `Chờ ${v.seats[v.turn].name} rút` : 'Chờ nhà cái rút'
  }
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 text-ink">
      {!iAmCai && <section className="felt jade flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-[26px] px-3 py-4 flex-col items-center justify-center gap-1.5 px-3 py-3" aria-label="Nhà cái">
        <p className="font-slab text-lg text-[#f7d36b]">{caiLabel} {v.dealer && <span className="font-sans text-sm font-extrabold text-[#fff4dc]">· {handName(v.dealer)}</span>}</p>
        {betting ? <p className="muted-ink text-sm font-semibold">Đang chờ nhà con đặt cược</p> : <CardRow cards={v.dealer} count={v.dealerCount} />}
        {v.turn < 0 && !v.over && !betting && <p className="muted-ink text-sm font-semibold">Nhà cái đang rút bài…</p>}
      </section>}
      {iAmCai && <p className="felt jade rounded-2xl px-3 py-3 text-center font-slab text-lg text-[#f7d36b]">Bạn làm cái: ăn hoặc đền cho từng nhà con</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {v.seats.map((s, i) => i === me ? null : (
          <SeatTag key={s.id} name={s.name} bot={s.bot} chips={v.chips[i]} active={!betting && v.turn === i && !v.over} delta={v.over ? v.delta[i] : null} turn={{ start: v.turnStart, due: v.due, now }}>{status(i)}</SeatTag>))}
      </div>
      <p className="mt-auto text-center text-xs opacity-80" aria-live="polite">{v.log.at(-1)}</p>
      {me !== null && <>
        {local && !v.over && betting && <SeatSwitch humans={humans} me={me} names={v.seats.map((x) => x.name)} setMe={setMe} done={(i) => v.ready[i]} />}
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <span className="font-extrabold">{v.seats[me].name} (bạn){iAmCai ? ' · làm cái' : betting ? '' : ` · cược ${v.bets[me].toLocaleString('vi-VN')} xu`}</span>
          <span className="font-bold">{mine.length ? handName(mine) : ''}{v.over && v.delta[me] !== 0 && <span className={`ml-2 rounded px-1.5 ${v.delta[me] > 0 ? 'bg-[#1f7a5a] text-white' : 'bg-fest'}`}>{v.delta[me] > 0 ? '+' : ''}{v.delta[me].toLocaleString('vi-VN')} xu</span>}</span>
        </div>
        {myTurn && v.due && <span className="block h-1.5 overflow-hidden rounded-full bg-[#00000055]"><span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(0, Math.min(1, (v.due - now) / Math.max(1, v.due - v.turnStart))) * 100}%` }} /></span>}
        {!betting && mine.length > 0 && <div className="py-1"><CardRow cards={mine} size="min(84px, calc((100vw - 48px) / 5.2))" overlap={0.25} /></div>}
        {iAmCai && myTurn && <p className="text-center text-xs font-semibold text-[#f7d36b]">{t >= STAND_MIN.cai ? 'Chạm "Xét bài" ở từng nhà để lật từng người, hoặc lật hết một lần.' : `Rút thêm cho đủ ${STAND_MIN.cai} nút rồi mới xét bài.`}</p>}
        {betting && !iAmCai ? <BetPicker chips={v.chips[me]} value={v.bets[me]} base={base} ready={v.ready[me]} busy={busy} onBet={(n) => act({ bet: n })} onReady={() => act({ ready: true })} />
          : myTurn ? <div className="flex gap-2">
            <button className="btn btn-soft flex-1" disabled={busy || (t < need && mine.length < 5 && t <= 21)} onClick={() => act({ stand: true })}>{t < need && mine.length < 5 && t <= 21 ? `Chưa đủ ${need} nút` : iAmCai ? 'Lật hết còn lại' : 'Dằn'}</button>
            <button className="btn btn-gold flex-[1.4]" disabled={busy || mine.length >= 5 || t >= 21} onClick={() => act({ hit: true })}>{mine.length >= 5 ? 'Đủ 5 lá' : t >= 21 ? 'Đủ 21' : 'Rút thêm'}</button>
          </div> : <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-center text-sm font-semibold">{waitText()}</p>}
      </>}
    </div>
  )
}
