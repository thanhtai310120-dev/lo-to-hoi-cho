import { handName, kindOf, total, type XDView } from '../xidach'
import { CardRow, Pill, SeatTag } from './common'
import type { BoardProps } from './boards'

export function XiDachBoard({ v: raw, me, act, now, busy }: BoardProps) {
  const v = raw as XDView, bet = Number(v.settings.bet)
  const myTurn = me !== null && v.turn === me && !v.over, mine = v.mine, t = mine.length ? total(mine) : 0
  const status = (i: number) => {
    if (v.over && v.reveal) return <Pill tone={v.delta[i] > 0 ? 'gold' : v.delta[i] < 0 ? 'red' : 'dark'}>{handName(v.reveal[i])}</Pill>
    if (v.stood[i]) return <Pill>Dằn {v.counts[i]} lá</Pill>
    return <Pill>{v.counts[i]} lá</Pill>
  }
  return (
    <div className="felt mx-auto flex w-full max-w-4xl flex-1 flex-col gap-2 rounded-3xl p-2 text-paper sm:p-4">
      <section className="flex flex-col items-center gap-1 pt-1" aria-label="Nhà cái">
        <p className="font-slab text-lg">Nhà cái {v.dealer && <span className="font-sans text-sm font-bold">· {handName(v.dealer)}</span>}</p>
        <CardRow cards={v.dealer} count={v.dealerCount} />
        {v.turn < 0 && !v.over && <p className="text-sm font-semibold">Nhà cái đang rút bài…</p>}
      </section>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {v.seats.map((s, i) => i === me ? null : (
          <SeatTag key={s.id} name={s.name} bot={s.bot} chips={v.chips[i]} active={v.turn === i && !v.over} delta={v.over ? v.delta[i] : null} turn={{ start: v.turnStart, due: v.due, now }}>{status(i)}</SeatTag>))}
      </div>
      <p className="mt-auto text-center text-xs opacity-80" aria-live="polite">{v.log.at(-1)}</p>
      {me !== null && <>
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <span className="font-extrabold">{v.seats[me].name} (bạn) · cược {bet} xu</span>
          <span className="font-bold">{mine.length ? handName(mine) : ''}{v.over && v.delta[me] !== 0 && <span className={`ml-2 rounded px-1.5 ${v.delta[me] > 0 ? 'bg-gold text-plum' : 'bg-fest'}`}>{v.delta[me] > 0 ? '+' : ''}{v.delta[me]} xu</span>}</span>
        </div>
        <SeatTagTurn show={myTurn} v={v} now={now} />
        <div className="py-1"><CardRow cards={mine} size="min(84px, calc((100vw - 48px) / 5.2))" overlap={0.25} /></div>
        {myTurn ? <div className="flex gap-2">
          <button className="btn btn-soft flex-1" disabled={busy || t < 16} onClick={() => act({ stand: true })}>{t < 16 ? 'Chưa đủ 16 nút' : 'Dằn'}</button>
          <button className="btn btn-gold flex-[1.4]" disabled={busy || mine.length >= 5 || t > 21} onClick={() => act({ hit: true })}>{mine.length >= 5 ? 'Đủ 5 lá' : t > 21 ? 'Đã quắc' : 'Rút thêm'}</button>
        </div> : <p className="grid min-h-12 place-items-center rounded-xl bg-black/25 text-sm font-semibold">
          {v.over ? 'Ván sau tự bắt đầu' : v.stood[me] ? (kindOf(mine) === 'xiban' || kindOf(mine) === 'xidach' ? 'Bài đẹp, chờ lật bài' : 'Bạn đã dằn, chờ nhà cái') : v.turn >= 0 ? `Chờ ${v.seats[v.turn].name} rút` : 'Chờ nhà cái'}
        </p>}
      </>}
    </div>
  )
}
function SeatTagTurn({ show, v, now }: { show: boolean; v: XDView; now: number }) {
  if (!show || !v.due) return null
  const p = Math.max(0, Math.min(1, (v.due - now) / Math.max(1, v.due - v.turnStart)))
  return <span className="block h-1.5 overflow-hidden rounded-full bg-black/30"><span className="block h-full rounded-full bg-gold" style={{ width: `${p * 100}%` }} /></span>
}
