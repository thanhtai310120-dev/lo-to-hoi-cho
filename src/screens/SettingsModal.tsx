import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { unlockAudio } from '../audio/engine'
import { mc } from '../audio/mc'
import { hasHttpTts, viVoices } from '../audio/tts'
import { sfx } from '../audio/sfx'
import { GameForm } from '../components/GameForm'
import { Block, Modal, Row, Segmented, Toggle } from '../components/ui'
import { GROUP_LABEL, GROUPS, usePrefs, type AudioGroup, type VoiceEngine } from '../store/settings'
import { useUI } from '../store/ui'

const TRY: Record<AudioGroup, () => void> = { music: () => {}, draw: () => { sfx.spin(700); setTimeout(sfx.reveal, 700) }, voice: () => void mc.repeat(45, 'coba'), fx: () => sfx.mark(), crowd: () => { sfx.applause(1.500) } }
export function SettingsModal() {
  const p = usePrefs(), [tab, setTab] = useState<'sound' | 'mc' | 'game' | 'look'>('sound'), [voices, setVoices] = useState(viVoices)
  useEffect(() => { if (typeof speechSynthesis === 'undefined') return; const f = () => setVoices(viVoices()); speechSynthesis.addEventListener('voiceschanged', f); return () => speechSynthesis.removeEventListener('voiceschanged', f) }, [])
  return (
    <Modal title="Cài đặt" onClose={() => useUI.getState().openSettings(false)}>
      <div className="sticky top-0 z-10 bg-panel pb-1 pt-3"><Segmented label="Nhóm cài đặt" value={tab} onChange={setTab} options={[{ v: 'sound', t: 'Âm thanh' }, { v: 'mc', t: 'MC' }, { v: 'game', t: 'Ván chơi' }, { v: 'look', t: 'Giao diện' }]} /></div>
      {tab === 'sound' && <div className="divide-y divide-line">
        <Row label="Tắt mọi âm thanh"><Toggle label="Tắt mọi âm thanh" on={p.muteAll} onChange={(muteAll) => p.set({ muteAll })} /></Row>
        {GROUPS.map((g) => (
          <div key={g} className={`py-3 ${p.muteAll ? 'opacity-50' : ''}`}>
            <div className="flex items-center justify-between"><span className="font-semibold">{GROUP_LABEL[g]}</span><Toggle label={GROUP_LABEL[g]} on={p.groups[g].on} onChange={(on) => p.setGroup(g, { on })} /></div>
            <div className="flex items-center gap-3">
              <input type="range" min={0} max={100} value={Math.round(p.groups[g].vol * 100)} disabled={!p.groups[g].on} aria-label={`Âm lượng ${GROUP_LABEL[g]}`} className="h-11 flex-1 accent-gold"
                onChange={(e) => p.setGroup(g, { vol: Number(e.target.value) / 100 })} onPointerUp={() => { unlockAudio(); TRY[g]() }} />
              <output className="w-11 text-right text-sm tabular-nums text-muted">{Math.round(p.groups[g].vol * 100)}%</output>
            </div>
          </div>))}
      </div>}
      {tab === 'mc' && <div className="divide-y divide-line">
        <Block label="Giọng đọc" hint={voices.length ? undefined : 'Thiết bị này chưa cài giọng tiếng Việt, game sẽ dùng giọng thu sẵn.'}>
          <select className="field" value={p.voiceEngine} onChange={(e) => p.set({ voiceEngine: e.target.value as VoiceEngine })} aria-label="Giọng đọc">
            <option value="auto">Tự chọn giọng tốt nhất</option><option value="clip">Giọng thu sẵn của game</option>
            <option value="webspeech" disabled={!voices.length}>Giọng của thiết bị{voices.length ? '' : ' (không có tiếng Việt)'}</option>
            {hasHttpTts && <option value="http">Dịch vụ giọng đọc riêng</option>}<option value="off">Không đọc, chỉ hiện phụ đề</option>
          </select>
          {p.voiceEngine === 'webspeech' && voices.length > 0 && <select className="field mt-2" value={p.webVoice} onChange={(e) => p.set({ webVoice: e.target.value })} aria-label="Giọng của thiết bị">{voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}</select>}
        </Block>
        <Block label="Cách hô số của Cô Ba Duyên"><Segmented label="Cách hô số" value={p.callStyle} onChange={(callStyle) => p.set({ callStyle })} options={[{ v: 'rhyme', t: 'Hô câu vần' }, { v: 'short', t: 'Chỉ đọc số' }]} /></Block>
        <div className="pt-4"><button className="btn btn-soft w-full" onClick={() => { unlockAudio(); void mc.call(1 + Math.floor(Math.random() * 90), p.game.persona, { quick: false, tense: false }) }}><Play size={18} /> Nghe thử MC</button></div>
      </div>}
      {tab === 'game' && <><p className="pt-3 text-sm text-muted text-pretty">Áp dụng cho các ván và phòng bạn tạo sau này. Ván đang chơi giữ nguyên luật cũ.</p><GameForm scope="online" value={p.game} onChange={p.setGame} /></>}
      {tab === 'look' && <div className="divide-y divide-line">
        <Block label="Khung cảnh"><Segmented label="Khung cảnh" value={p.theme} onChange={(theme) => p.set({ theme })} options={[{ v: 'night', t: 'Đêm hội' }, { v: 'day', t: 'Ban ngày' }]} /></Block>
        <Row label="Giảm chuyển động" hint="Bỏ đèn nháy, pháo giấy và hoạt ảnh lồng quay."><Toggle label="Giảm chuyển động" on={p.motion === 'less'} onChange={(v) => p.set({ motion: v ? 'less' : 'full' })} /></Row>
      </div>}
    </Modal>
  )
}
