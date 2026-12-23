import { PERSONAS } from '../data/personas'
import { MAX_CARDS, MAX_CARDS_EACH } from '../engine/cards'
import type { GameSettings } from '../engine/types'
import { McFigure } from './art'
import { Block, Row, Segmented, Stepper, Toggle } from './ui'

interface Props { value: GameSettings; onChange: (p: Partial<GameSettings>) => void; scope: 'solo' | 'local' | 'online' }
export function GameForm({ value: s, onChange, scope }: Props) {
  return (
    <div className="divide-y divide-line">
      {scope === 'online' && <Row label="Cho mỗi người tự chọn số vé" hint={s.allowChoose ? `Mỗi người mua từ 1 đến ${MAX_CARDS_EACH} vé. Cả phòng tối đa ${MAX_CARDS} vé, vé nào cũng khác nhau.` : 'Ai cũng cầm số vé bằng nhau.'}><Toggle label="Cho mỗi người tự chọn số vé" on={s.allowChoose} onChange={(allowChoose) => onChange({ allowChoose, cardsPerPlayer: allowChoose ? MAX_CARDS_EACH : 1 })} /></Row>}
      {scope === 'online' && !s.allowChoose && <Row label="Số vé mỗi người" hint={`Cả phòng tối đa ${MAX_CARDS} vé.`}><Stepper label="Số vé mỗi người" value={s.cardsPerPlayer} min={1} max={MAX_CARDS_EACH} onChange={(cardsPerPlayer) => onChange({ cardsPerPlayer })} /></Row>}

      <Block label="Thắng khi nào?" hint="Mỗi hàng ngang có 5 số. Đủ hàng nào cũng được tính.">
        <Segmented label="Luật thắng" value={s.winRule} onChange={(winRule) => onChange({ winRule })}
          options={[{ v: 'one_row', t: 'Một hàng' }, { v: 'two_rows', t: 'Hai hàng' }, { v: 'three_rows', t: 'Ba hàng' }, { v: 'custom', t: 'Tùy chỉnh' }]} />
        {s.winRule === 'custom' && <div className="mt-3 flex flex-wrap items-center gap-3"><span>Phải đủ</span><Stepper label="Số hàng phải đủ" value={s.customRows} min={1} max={11} onChange={(customRows) => onChange({ customRows })} unit="hàng" /></div>}
      </Block>
      <Block label="Đánh dấu số" hint={s.markMode === 'auto' ? 'Máy tự đánh dấu và công bố người thắng ngay khi đủ.' : 'Tự dò, tự bấm vào số. Đủ rồi thì nhấn “Kinh”.'}>
        <Segmented label="Cách đánh dấu" value={s.markMode} onChange={(markMode) => onChange({ markMode })} options={[{ v: 'manual', t: 'Tự đánh dấu' }, { v: 'auto', t: 'Máy đánh dấu' }]} />
      </Block>
      <Block label="Ai gọi số?" hint={s.mcMode === 'ai' ? 'MC tự quay lồng và hô số liên tục.' : 'Người quản trò nhấn nút gọi từng số. Số vẫn do máy bốc ngẫu nhiên, MC vẫn hô giúp.'}>
        <Segmented label="Ai gọi số" value={s.mcMode} onChange={(mcMode) => onChange({ mcMode })} options={[{ v: 'ai', t: 'MC tự động' }, { v: 'host', t: 'Người quản trò' }]} />
      </Block>
      <Block label="Chọn MC">
        <div role="radiogroup" aria-label="Chọn MC" className="grid grid-cols-3 gap-2">
          {PERSONAS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={s.persona === p.id} onClick={() => onChange({ persona: p.id })}
              className={`flex flex-col items-center rounded-xl bg-panel2 px-2 pb-3 pt-2 ${s.persona === p.id ? 'ring-4 ring-gold' : ''}`}>
              <McFigure persona={p.id} speaking={false} className="h-20" /><span className="mt-1 font-extrabold text-sm">{p.name}</span>
              <span className="mt-1 hidden text-xs text-muted text-pretty sm:block">{p.blurb}</span>
            </button>))}
        </div>
        <p className="mt-2 text-sm text-muted sm:hidden">{PERSONAS.find((p) => p.id === s.persona)?.blurb}</p>
      </Block>
      <Block label="Tốc độ gọi số"><Segmented label="Tốc độ gọi số" value={s.drawSpeed} onChange={(drawSpeed) => onChange({ drawSpeed })} options={[{ v: 'slow', t: 'Thong thả' }, { v: 'normal', t: 'Vừa' }, { v: 'fast', t: 'Nhanh' }]} /></Block>
      {s.mcMode === 'ai' && <Row label="Nghỉ giữa các số"><Stepper label="Nghỉ giữa các số" value={s.restSeconds} min={1} max={20} unit="giây" onChange={(restSeconds) => onChange({ restSeconds })} /></Row>}
      {scope !== 'solo' && <Block label="Khi có người thắng"><Segmented label="Khi có người thắng" value={s.afterWin} onChange={(afterWin) => onChange({ afterWin })} options={[{ v: 'stop', t: 'Dừng ván' }, { v: 'continue', t: 'Chơi tiếp tìm người kế' }]} /></Block>}
      {scope === 'online' && <Row label="Âm thanh trong phòng" hint="Tắt thì cả phòng chơi im lặng, chỉ có phụ đề."><Toggle label="Âm thanh trong phòng" on={s.sound} onChange={(sound) => onChange({ sound })} /></Row>}
    </div>
  )
}
