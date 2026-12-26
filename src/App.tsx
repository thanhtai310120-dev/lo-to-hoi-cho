import { useEffect } from 'react'
import { audible, onAudioReady, unlockAudio } from './audio/engine'
import { startMusic, stopMusic } from './audio/music'
import { preloadVoice } from './audio/tts'
import { Page, Toasts } from './components/ui'
import { onlineConfigured } from './online/backend'
import { savedRoom, useOnline } from './online/store'
import { Lobby } from './screens/Lobby'
import { About, CreateRoom, Guide, HistoryPage, Home, JoinRoom, LocalSetup, Modes, SoloSetup } from './screens/Menu'
import { AccountPage } from './screens/Account'
import { Drum } from './components/art'
import { restoreAccount } from './online/account'
import { Play } from './screens/Play'
import { GameSetup, LocalGame, OnlineTable } from './games/ui/Pages'
import { SettingsModal } from './screens/SettingsModal'
import { localActions, onlineActions, useLocalView, useOnlineView } from './screens/view'
import { usePrefs } from './store/settings'
import { go, useUI } from './store/ui'

const LocalPlay = () => { const v = useLocalView(); useEffect(() => { if (!v) go('home') }, [v]); return v && <Play view={v} actions={localActions} /> }
function OnlineRoom() {
  const snap = useOnline((s) => s.snap), v = useOnlineView(), roomMuted = snap?.session.settings.sound === false
  useEffect(() => { if (!snap) { if (onlineConfigured && savedRoom()) void useOnline.getState().restore(); else go('home') } }, [snap])
  // Phòng chọn chơi im lặng: tắt tiếng trong lúc ở phòng, trả lại như cũ khi rời đi.
  useEffect(() => { if (!roomMuted) return; const was = usePrefs.getState().muteAll; usePrefs.getState().set({ muteAll: true }); return () => usePrefs.getState().set({ muteAll: was }) }, [roomMuted])
  if (!snap || !v) return <Page title="Đang vào phòng…"><p className="panel p-5 text-muted">Đang lấy lại trạng thái phòng.</p></Page>
  return snap.session.status === 'waiting' || snap.session.status === 'ready' ? <Lobby snap={snap} /> : <Play view={v} actions={onlineActions} />
}

export function App() {
  const { route, settingsOpen } = useUI(), { theme, motion } = usePrefs()
  const tet = ['g', 'gplay', 'table'].includes(route.page)
  useEffect(() => { document.documentElement.dataset.scene = theme; document.documentElement.classList.toggle('less-motion', motion === 'less') }, [theme, motion])
  // Trò chơi Tết dùng giao diện mâm sơn mài riêng.
  useEffect(() => { document.documentElement.classList.toggle('tet', tet) }, [tet])
  useEffect(() => {
    const f = () => unlockAudio()
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, f, { passive: true })
    // Tắt nhạc thì dừng hẳn bộ phát, không chạy ngầm tốn máy.
    const sync = () => { if (audible('music') && !document.hidden) startMusic(); else stopMusic() }
    onAudioReady(sync); const un = usePrefs.subscribe(sync); document.addEventListener('visibilitychange', sync)
    return () => { un(); document.removeEventListener('visibilitychange', sync); for (const e of ['pointerdown', 'keydown', 'touchend']) removeEventListener(e, f) }
  }, [])
  useEffect(() => { if (route.page !== 'home') preloadVoice() }, [route.page])
  useEffect(() => { void restoreAccount() }, [])
  return (
    <>
      <div className="fixed inset-0 -z-10 overflow-hidden" style={{ background: 'var(--sky)' }}><Drum className="absolute left-1/2 top-[-60px] w-[min(560px,120vw)] -translate-x-1/2 opacity-[.13]" /></div>
      <div key={route.page} className="enter">
        {route.page === 'home' && <Home />}{route.page === 'modes' && <Modes />}{route.page === 'solo' && <SoloSetup />}{route.page === 'local' && <LocalSetup />}
        {route.page === 'create' && <CreateRoom />}{route.page === 'join' && <JoinRoom key={route.code} code={route.code} />}{route.page === 'guide' && <Guide />}{route.page === 'about' && <About />}{route.page === 'history' && <HistoryPage />}{route.page === 'account' && <AccountPage />}{route.page === 'g' && <GameSetup key={route.game} game={route.game} />}
      </div>
      {route.page === 'play' && <LocalPlay />}{route.page === 'room' && <OnlineRoom />}{route.page === 'gplay' && <LocalGame />}{route.page === 'table' && <OnlineTable />}
      {settingsOpen && <SettingsModal />}
      <Toasts />
    </>
  )
}
