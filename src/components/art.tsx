import { memo } from 'react'
import { personaOf } from '../data/personas'
import type { PersonaId } from '../engine/types'

/** Mỗi chục một màu, dùng chung cho bóng, cột trên vé và bảng số: thấy màu là biết dò cột nào. */
export const BALL_COLORS = ['#D01F30', '#D9640A', '#16805A', '#2160C4', '#7B2CBF', '#3F4768']
export const ballColor = (n: number) => BALL_COLORS[Math.min(5, Math.floor(n / 10))]
export const Ball = ({ n, className = '' }: { n: number; className?: string }) =>
  <span className={`ball ${className}`} style={{ '--c': ballColor(n) } as React.CSSProperties}><b>{n}</b></span>

export const Bulbs = ({ inset = 0, radius = 18 }: { inset?: number; radius?: number }) => (
  <svg className="bulbs" style={{ '--in': `${inset}px` } as React.CSSProperties} aria-hidden>
    {['a', 'b'].flatMap((k) => ['glow', 'lamp'].map((l) => <rect key={k + l} className={`${l} ${k}`} rx={radius} />))}
  </svg>
)

/** MC vẽ bằng SVG, mỗi nhân vật một màu áo và kiểu tóc. */
export const McFigure = memo(({ persona, speaking, className = '' }: { persona: PersonaId; speaking: boolean; className?: string }) => {
  const p = personaOf(persona), skin = '#F2BE93', hair = '#20101C'
  return (
    <svg viewBox="0 0 200 210" className={className} role="img" aria-label={`MC ${p.name}`}>
      {persona === 'maikim' ? <path d="M48 98c-6-54 24-80 54-80s58 26 52 82c-1 22 2 40-14 46H62c-14-6-13-28-14-48z" fill={hair} />
        : persona === 'utron' ? <><circle cx="56" cy="38" r="20" fill={hair} /><circle cx="146" cy="38" r="20" fill={hair} /><path d="M54 86c-2-40 20-60 47-60s50 20 47 60l-8 22H62z" fill={hair} /></>
          : <path d="M54 92c-4-44 18-64 47-64s51 20 47 64c0 20-4 34-8 40H62c-6-8-8-22-8-40z" fill={hair} />}
      <path d="M22 210c0-42 24-56 56-62l23 10 23-10c32 6 56 20 56 62z" fill={p.dress} />
      <path d="M101 158c-16 12-24 28-26 52" stroke={p.accent} strokeWidth="4" fill="none" />
      {[0, 1, 2].map((i) => <circle key={i} cx={91 - i * 6} cy={171 + i * 14} r="3.5" fill={p.accent} />)}
      <path d="M86 128h30v22c0 8-30 8-30 0z" fill="#DFA377" />
      <path d="M82 144c10 8 28 8 38 0l2 12c-12 9-30 9-42 0z" fill={p.dress} stroke={p.accent} strokeWidth="3" />
      <ellipse cx="101" cy="94" rx="37" ry="42" fill={skin} />
      <path d={persona === 'maikim' ? 'M63 92c0-34 16-46 40-46s37 14 36 46c-8-16-20-26-34-28-12 10-26 18-42 28z' : 'M63 88c2-28 16-42 38-42s37 14 38 42c-8-14-20-24-38-24s-30 10-38 24z'} fill={hair} />
      {persona === 'coba' && <>
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M${60 - i * 4} ${62 - i * 5}C${62 - i * 3} ${24 - i * 8} ${140 + i * 3} ${24 - i * 8} ${142 + i * 4} ${62 - i * 5}`} stroke={i % 2 ? '#FFE08A' : p.accent} strokeWidth="9" fill="none" strokeLinecap="round" />)}
      </>}
      {persona === 'utron' && <path d="M84 44l17 7 17-7v16l-17-6-17 6z" fill="#FF5A4E" />}
      <path d="M78 81q7-5 14 0M110 81q7-5 14 0" stroke={hair} strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="85" cy="93" rx="4.6" ry="5.600" fill={hair} /><ellipse cx="117" cy="93" rx="4.6" ry="5.600" fill={hair} />
      <circle cx="86.600" cy="91" r="1.600" fill="#fff" /><circle cx="118.600" cy="91" r="1.600" fill="#fff" />
      {persona === 'maikim' && <g fill="none" stroke={p.accent} strokeWidth="3"><circle cx="85" cy="93" r="12" /><circle cx="117" cy="93" r="12" /><path d="M97 92h8" /></g>}
      <circle cx="74" cy="106" r="7" fill="#F0745F" opacity=".4" /><circle cx="128" cy="106" r="7" fill="#F0745F" opacity=".4" />
      {speaking ? <ellipse className="talk" cx="101" cy="115" rx="9" ry="8" fill="#8E1020" /> : <path d="M88 111q13 13 26 0q-13 4-26 0z" fill="#C0142A" />}
      <circle cx="63" cy="106" r="4" fill={p.accent} /><circle cx="139" cy="106" r="4" fill={p.accent} />
      <g className={speaking ? 'bob' : ''}>
        <path d="M164 210c4-26-2-44-18-52l-12 12c8 10 10 24 8 40z" fill={p.dress} stroke={p.accent} strokeWidth="2" />
        <path d="M130 140l22 34" stroke="#2B2B3A" strokeWidth="9" strokeLinecap="round" /><circle cx="127" cy="134" r="12" fill="#C9CCD8" /><path d="M118 130l16 12M121 125l15 12" stroke="#8A8EA3" strokeWidth="1.500" />
        <path d="M134 158c6-8 16-6 18 2s-4 14-12 12-9-8-6-14z" fill={skin} />
      </g>
    </svg>
  )
})

/** Phông nền hội chợ: vòng đu quay, lều sọc, dây đèn. */
export const Fair = memo(() => (
  <div className="fixed inset-0 -z-10 overflow-hidden" style={{ background: 'var(--sky)' }} aria-hidden>
    <svg viewBox="0 0 400 460" className="absolute -right-24 bottom-[6%] h-[min(78vh,120vw)] opacity-70 lg:right-[2%]">
      <path d="M200 200L120 460M200 200L280 460" stroke="#b33a7a" strokeWidth="9" />
      <g className="wheel-spin">
        <circle cx="200" cy="200" r="170" fill="none" stroke="#ff7a1a" strokeWidth="5" /><circle cx="200" cy="200" r="150" fill="none" stroke="#ffc629" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, x = 200 + 170 * Math.cos(a), y = 200 + 170 * Math.sin(a); return (
          <g key={i}><path d={`M200 200L${x} ${y}`} stroke="#ffc62988" strokeWidth="2" /><circle cx={200 + 120 * Math.cos(a)} cy={200 + 120 * Math.sin(a)} r="3" fill="#fff3c4" />
            <g className="cabin"><path d={`M${x} ${y}v8`} stroke="#fff3c4" strokeWidth="2" /><path d={`M${x - 15} ${y + 8}h30l-4 20h-22z`} fill={BALL_COLORS[i % 5]} /><path d={`M${x - 17} ${y + 8}h34`} stroke="#ffe08a" strokeWidth="4" /></g></g>) })}
        <circle cx="200" cy="200" r="16" fill="#ffc629" />
      </g>
    </svg>
    <svg viewBox="0 0 1200 130" preserveAspectRatio="xMidYMin slice" className="absolute inset-x-0 top-0 h-[max(7rem,11vw)] w-full">
      {[0, 400, 800].map((x, k) => <g key={x} transform={`translate(${x} 0)`}><path d="M0 6Q200 130 400 6" fill="none" stroke="#00000066" strokeWidth="2" />
        {Array.from({ length: 11 }, (_, i) => { const t = (i + 0.5) / 11, bx = 400 * t, by = 12 * (t * t + (1 - t) * (1 - t)) / 2 + 2 * t * (1 - t) * 130 + 4, c = ['#FFC629', '#FF7A1A', '#FF5A6E', '#C08BFF'][(i + k) % 4]; return <g key={i}><circle cx={bx} cy={by + 5} r="11" fill={c} opacity=".22" /><circle cx={bx} cy={by + 5} r="5" fill={c} /></g> })}</g>)}
    </svg>
    <svg viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[max(9rem,18.4vw)] max-h-72 w-full opacity-90">
      {[{ x: 120, c: '#d7182a' }, { x: 510, c: '#7b2cbf' }, { x: 860, c: '#ff7a1a' }].map(({ x, c }) => (
        <g key={x} transform={`translate(${x} 92) scale(.62)`}>
          <path d="M140 0L290 80H-10z" fill={c} /><path d="M140 0L80 80H20zM140 0L170 80H110zM140 0L260 80H200z" fill="#fff4dc" />
          <path d="M0 80h280v120H0z" fill={c} /><path d="M40 80h40v120H40zM120 80h40v120h-40zM200 80h40v120h-40z" fill="#fff4dc" />
          <path d="M140 0v-22l22 8-22 8" fill="#ffc629" stroke="#ffc629" strokeWidth="3" />
        </g>))}
      <path d="M0 186h1200v40H0z" fill="#2a0b3c" />
    </svg>
  </div>
))

/** Hoa văn mặt trống đồng: vòng tròn đồng tâm, ngôi sao giữa và tia. Chỉ để trang trí. */
export function Drum({ className = '', color = '#f3c96a' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <g fill="none" stroke={color} strokeWidth="1.4">
        {[96, 88, 70, 64, 44, 38, 16].map((r) => <circle key={r} cx="100" cy="100" r={r} />)}
        <path d="M100 74a26 26 0 0 1 26 26M100 126a26 26 0 0 1-26-26" />
      </g>
      <g fill={color}>
        <path d="M100 22l3 16h-6zM100 178l3-16h-6zM22 100l16 3v-6zM178 100l-16 3v-6zM45 45l13 9-4 4zM155 155l-13-9 4-4zM155 45l-9 13-4-4zM45 155l9-13 4 4z" />
        <path d="M100 62l4 22 18-14-14 18 22 4-22 4 14 18-18-14-4 22-4-22-18 14 14-18-22-4 22-4-14-18 18 14z" />
        <circle cx="100" cy="100" r="6" />
      </g>
    </svg>
  )
}
