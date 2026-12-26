import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { CHIPS, SYMBOLS, staked, type BCuaView } from '../baucua'
import { SeatSwitch, SeatTag, Pill } from './common'
import { TurnBar } from './Shell'
import type { BoardProps } from './boards'

/** Sáu linh vật, vẽ phẳng cho dễ nhận. */
export function Mascot({ k, className = '' }: { k: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {k === 0 && <g>{/* Nai */}
        <path d="M22 14l-4-8M22 14l-8-4M22 14l2-9M42 14l4-8M42 14l8-4M42 14l-2-9" stroke="#7a4a1f" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="32" cy="44" rx="17" ry="11" fill="#b9733a" /><circle cx="32" cy="24" r="11" fill="#c8843f" /><ellipse cx="20" cy="20" rx="5" ry="3" fill="#c8843f" transform="rotate(-30 20 20)" /><ellipse cx="44" cy="20" rx="5" ry="3" fill="#c8843f" transform="rotate(30 44 20)" />
        <circle cx="28" cy="23" r="1.8" fill="#1d1330" /><circle cx="36" cy="23" r="1.8" fill="#1d1330" /><ellipse cx="32" cy="30" rx="3.5" ry="2.5" fill="#1d1330" />
        {[24, 31, 39].map((x) => <circle key={x} cx={x} cy={42 + (x % 3)} r="2" fill="#fff4dc" />)}</g>}
      {k === 1 && <g>{/* Bầu */}
        <path d="M33 6q2 4-1 8" stroke="#5a3a12" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M34 9q8-4 12 2q-7 3-12-2z" fill="#2e8b3a" />
        <circle cx="32" cy="22" r="9" fill="#7cb342" /><circle cx="32" cy="43" r="16" fill="#8bc34a" /><ellipse cx="25" cy="38" rx="4" ry="7" fill="#ffffff55" /></g>}
      {k === 2 && <g>{/* Gà */}
        <path d="M44 34q14-18 12 4q4-14-6-6z" fill="#1b5e20" /><path d="M46 36q12-10 10 8" stroke="#2e7d32" strokeWidth="4" fill="none" />
        <ellipse cx="32" cy="42" rx="16" ry="13" fill="#e65100" /><circle cx="22" cy="24" r="9" fill="#f57c00" />
        <path d="M17 15q2-6 5-2q2-5 5 0q3-3 3 3z" fill="#d50000" /><path d="M13 24l-7 3 7 2z" fill="#ffc629" /><path d="M18 31q-2 6 2 6q2-3 0-6z" fill="#d50000" /><circle cx="21" cy="22" r="1.8" fill="#1d1330" />
        <path d="M28 55v6M36 55v6" stroke="#ffc629" strokeWidth="3" strokeLinecap="round" /></g>}
      {k === 3 && <g>{/* Cá */}
        <path d="M46 32l14-12v24z" fill="#1565c0" /><ellipse cx="28" cy="32" rx="22" ry="13" fill="#1e88e5" />
        <path d="M22 20q6-8 14 0z" fill="#1565c0" /><circle cx="15" cy="29" r="3" fill="#fff" /><circle cx="15" cy="29" r="1.5" fill="#1d1330" />
        {[24, 31, 38].map((x) => <path key={x} d={`M${x} 26q4 6 0 12`} stroke="#90caf9" strokeWidth="2" fill="none" />)}</g>}
      {k === 4 && <g>{/* Cua */}
        {[-1, 1].map((d) => <g key={d}><path d={`M${32 + d * 14} 40l${d * 12} 4M${32 + d * 14} 44l${d * 10} 9M${32 + d * 12} 47l${d * 6} 11`} stroke="#bf360c" strokeWidth="3" strokeLinecap="round" />
          <path d={`M${32 + d * 12} 30l${d * 6}-12`} stroke="#bf360c" strokeWidth="3" /><path d={`M${32 + d * 18} 18q${d * 8}-10 0-12q${d * 2} 6 ${d * -6} 4q${d * -2} 6 ${d * 6} 8z`} fill="#e64a19" /></g>)}
        <ellipse cx="32" cy="40" rx="17" ry="12" fill="#f4511e" /><circle cx="27" cy="30" r="3" fill="#fff" /><circle cx="37" cy="30" r="3" fill="#fff" /><circle cx="27" cy="30" r="1.5" fill="#1d1330" /><circle cx="37" cy="30" r="1.5" fill="#1d1330" /></g>}
      {k === 5 && <g>{/* Tôm */}
        <path d="M16 12q20 2 30 14" stroke="#e65100" strokeWidth="2" fill="none" /><path d="M14 18q22 0 32 12" stroke="#e65100" strokeWidth="2" fill="none" />
        {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={46 - i * 2.5} cy={32 + i * 5} r={9 - i * 1.2} fill={i % 2 ? '#ff8a50' : '#ff7043'} />)}
        <path d="M34 54l-10 4 6-9z" fill="#f4511e" /><circle cx="48" cy="28" r="1.8" fill="#1d1330" />
        {[0, 1, 2].map((i) => <path key={i} d={`M${40 - i * 2} ${38 + i * 5}l-7 2`} stroke="#e65100" strokeWidth="2" strokeLinecap="round" />)}</g>}
    </svg>
  )
}

export function BauCuaBoard({ v: raw, me, act, now, busy, humans, setMe, local }: BoardProps) {
  const v = raw as BCuaView, [chip, setChip] = useState(CHIPS[0])
  const betting = v.phase === 'bet' && !v.over, rolling = v.phase === 'roll' && !v.over
  const totals = SYMBOLS.map((_, k) => v.bets.reduce((a, b) => a + b[k], 0)), hits = v.dice ? SYMBOLS.map((_, k) => v.dice!.filter((d) => d === k).length) : null
  const [shown, setShown] = useState(false)
  useEffect(() => { setShown(false); if (v.dice) { const t = setTimeout(() => setShown(true), 50); return () => clearTimeout(t) } }, [v.dice, v.hand])
  const iAmCai = me !== null && me === v.cai, mine = me !== null && !iAmCai ? v.bets[me] : null, canBet = betting && me !== null && !v.ready[me] && !iAmCai
  const [custom, setCustom] = useState('')
  const others = v.seats.map((s, i) => ({ s, i })).filter(({ i }) => i !== me)
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-2 text-ink">
      <div className="seat-row" aria-label="Người chơi">
        {others.map(({ s, i }) => <SeatTag key={s.id} name={s.name} bot={s.bot} delta={v.over ? v.delta[i] : null}>
          {i === v.cai ? <Pill tone="gold">Làm cái</Pill> : !v.over && <span className={`font-bold ${betting && v.ready[i] ? 'text-[#7ee2a8]' : 'text-muted'}`}>{staked(v.bets[i]) ? `${staked(v.bets[i]).toLocaleString('vi-VN')} xu` : 'chưa đặt'}{betting && v.ready[i] ? ' ✓' : ''}</span>}
        </SeatTag>)}
      </div>
      <section className="felt rounded-[26px] px-3 pt-4 pb-3" aria-label="Bàn bầu cua">
        <p className="mb-1 text-center text-sm font-extrabold text-[#f7d36b]">{v.cai < 0 ? 'Máy làm cái' : iAmCai ? 'Bạn làm cái: ăn hoặc đền cho mọi nhà con' : `${v.seats[v.cai].name} làm cái`}</p>
        <div className="flex flex-col items-center gap-1.5" aria-live="polite">
          {v.over && v.dice && <p className="rounded-lg bg-[#c8102e] px-4 py-1 font-slab text-lg leading-tight text-white shadow-[0_4px_10px_#8a0b2055]">Ra {v.dice.map((d) => SYMBOLS[d]).join(' · ')}</p>}
          <div className={`plate flex min-h-24 min-w-60 items-center justify-center gap-2 px-10 py-4 ${rolling ? 'shake' : ''}`}>
            {v.dice ? v.dice.map((d, i) => <span key={i} className={`grid size-14 place-items-center rounded-xl bg-white shadow ${shown ? 'pop' : ''}`} style={{ animationDelay: `${i * 120}ms` }}><Mascot k={d} className="size-12" /><span className="sr-only">{SYMBOLS[d]}</span></span>)
              : <span className="grid size-[68px] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#e8eefc_55%,#9fb3d9)] text-center font-slab text-sm leading-tight text-[#1f3f7a] shadow-[0_6px_12px_#0004]">{rolling ? 'Đang lắc…' : 'Bát úp'}</span>}
          </div>
          {betting && v.due && <div className="flex w-full max-w-xs items-center gap-2 text-xs font-bold text-[#f0d2b4]"><div className="flex-1"><TurnBar start={v.phaseStart} due={v.due} now={now} /></div>{Math.max(0, Math.ceil(((v.due ?? now) - now) / 1000))} giây</div>}
          {!betting && !v.over && <p className="text-xs font-bold text-[#f0d2b4]">{v.log.at(-1)}</p>}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {SYMBOLS.map((name, k) => {
            const win = hits && hits[k] > 0
            return (
              <button key={k} disabled={!canBet || busy} onClick={() => act({ bet: k, amt: chip })} aria-label={`Đặt ${chip} xu vào ${name}`}
                className={`relative flex aspect-[1/0.9] flex-col items-center justify-center rounded-[18px] bg-[linear-gradient(#fffaf0,#f4e3c3)] text-[#3a0610] shadow-[inset_0_-3px_0_#d9bf8c,0_4px_8px_#0006] transition disabled:cursor-default ${win ? 'glow' : hits ? 'opacity-50' : ''} ${canBet ? 'active:scale-95' : ''}`}>
                <Mascot k={k} className="size-[56%]" />
                <span className="font-slab text-base leading-none">{name}{win && hits![k] > 1 ? ` ×${hits![k]}` : ''}</span>
                {win && <span className="absolute left-2 top-1.5 text-[11px] font-extrabold text-[#7ee2a8]">Ra ×{hits![k]}</span>}
                {!win && totals[k] > 0 && <span className="absolute left-2 top-1.5 text-[10px] font-bold text-muted">Bàn {totals[k].toLocaleString('vi-VN')}</span>}
                {mine && mine[k] > 0 && <span className="pop absolute -right-1 -top-1.5 rounded-full bg-[#c8102e] px-2 py-0.5 text-xs font-extrabold text-white shadow-[0_0_0_2px_#fff,0_3px_6px_#0003]">{mine[k].toLocaleString('vi-VN')}</span>}
              </button>)
          })}
        </div>
      </section>
      {me !== null && <div className="mt-auto space-y-2">
        {local && betting && <SeatSwitch humans={humans} me={me} names={v.seats.map((x) => x.name)} setMe={setMe} done={(i) => v.ready[i]} />}
        {!iAmCai && !v.over && <div className="flex items-center gap-2">
          {CHIPS.map((c) => <button key={c} onClick={() => { setChip(c); setCustom('') }} aria-pressed={chip === c && !custom} className={`grid size-12 place-items-center rounded-full border-[3px] border-dashed text-sm font-extrabold shadow-[0_2px_6px_#7a3b1a22] ${chip === c && !custom ? 'border-white bg-[#c8102e] text-white' : 'border-[#c8102e88] bg-white text-[#f7d36b]'}`}>{c}</button>)}
          <input inputMode="numeric" aria-label="Mệnh giá tự gõ" placeholder="Số khác" value={custom} onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, '').slice(0, 7); setCustom(t); if (Number(t) > 0) setChip(Number(t)) }}
            className={`h-12 min-w-0 flex-1 rounded-full border-2 border-dashed px-3 text-center text-sm font-extrabold outline-none ${custom ? 'border-white bg-[#c8102e] text-white' : 'border-[#c8102e66] bg-white text-ink placeholder:text-muted'}`} />
          <button className="icon-btn shrink-0" disabled={!canBet || !mine || !staked(mine)} onClick={() => act({ clear: true })} aria-label="Bỏ hết cược"><RotateCcw size={18} /></button>
        </div>}
        {iAmCai ? <p className="grid min-h-12 place-items-center rounded-xl bg-[#2a0308e6] shadow-[inset_0_0_0_1px_#b8862f88] text-center text-sm font-semibold">{v.over ? (v.delta[me] > 0 ? `Bạn làm cái ăn ${v.delta[me].toLocaleString('vi-VN')} xu!` : v.delta[me] < 0 ? `Bạn làm cái đền ${(-v.delta[me]).toLocaleString('vi-VN')} xu` : 'Huề vốn') : 'Bạn làm cái, chờ nhà con đặt cược rồi mở đĩa'}</p> : <button className="btn btn-gold w-full" disabled={!canBet || busy} onClick={() => act({ ready: true })}>
          {v.over ? (v.delta[me] > 0 ? `Bạn ăn ${v.delta[me]} xu!` : v.delta[me] < 0 ? `Bạn mất ${-v.delta[me]} xu` : 'Ván sau sắp bắt đầu') : rolling ? 'Đang lắc…' : v.ready[me] ? 'Đã chốt, chờ mở' : mine && staked(mine) ? `Chốt ${staked(mine)} xu` : 'Không cược ván này'}
        </button>}
      </div>}
    </div>
  )
}
