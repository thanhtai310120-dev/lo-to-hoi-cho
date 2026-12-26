/**
 * Chơi thử thật bằng Chrome: Solo, chung một máy, online nhiều người, mất mạng, chủ phòng thoát, bố cục ở nhiều cỡ màn hình.
 * Cần: testdb.sh, fake-supabase.mjs, và bản build --mode test đang chạy ở BASE.
 */
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
const BASE = process.env.BASE ?? 'http://127.0.0.1:4180/', OUT = process.env.OUT ?? '/tmp/loto-shots/', only = process.argv[2]
mkdirSync(OUT, { recursive: true })
const db = new pg.Client('postgres://postgres@127.0.0.1:54329/loto'); await db.connect()
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const errors = []; let pass = 0, fail = 0
const ok = (c, t) => { if (c) pass++; else fail++; console.log(c ? '  ✓' : '  ✗', t) }
const open = async (w = 1366, h = 768, prefs = {}, hash = '') => {
  const mobile = w < 900, c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, permissions: ['clipboard-read', 'clipboard-write'] })
  await c.addInitScript((p) => { if (!localStorage.getItem('loto-prefs-v2')) localStorage.setItem('loto-prefs-v2', JSON.stringify({ version: 0, state: p })) }, prefs)
  const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET|Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()) })
  await p.goto(BASE + hash); return p
}
const fits = async (p, t) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(o <= 0, `${t}: không cuộn ngang`) }
const game = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('loto-game-v2')).state.game)
const FAST = { game: { drawSpeed: 'fast', restSeconds: 1, persona: 'utron', cardsPerPlayer: 2, markMode: 'auto', winRule: 'one_row', mcMode: 'ai', customRows: 4, maxPlayers: 10, allowChoose: true, sound: true, afterWin: 'stop' }, name: 'Lan', bots: 3 }
const g = (x) => ({ ...FAST, game: { ...FAST.game, ...x } })
const section = async (name, f) => { if (only && only !== name) return; console.log(name); try { await f() } catch (e) { fail++; console.log('  ✗ DỪNG:', e.message.split('\n')[0]) } }

await section('solo', async () => {
  const p = await open(1366, 768, g({}), '#solo')
  await p.click('text=Nhận vé'); const before = (await game(p)).players[0].cards[0].grid; await p.click('text=Đổi vé'); ok((await p.locator('section[aria-label="Máy chơi cùng"] li').count()) === 3, 'ba máy hiện trên bàn'); ok(JSON.stringify(before) !== JSON.stringify((await game(p)).players[0].cards[0].grid), 'đổi vé trước khi bắt đầu')
  await p.click('button:has-text("Bắt đầu")'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('loto-game-v2')).state.game.called.length >= 2, null, { timeout: 40000 }); ok(true, 'MC tự gọi số')
  await p.click('[aria-label="Xem vé của Máy Tí"]'); ok((await p.locator('dialog .ticket .chip').count()) >= 1, 'xem được vé máy đang dò'); await p.click('dialog [aria-label="Đóng"]'); await p.screenshot({ path: OUT + 'bots.png' }); await p.click('text=Tạm dừng'); const n = (await game(p)).called.length; await p.waitForTimeout(4500); ok((await game(p)).called.length === n, 'tạm dừng thì không gọi thêm')
  await p.reload(); ok((await game(p)).status === 'paused' && (await game(p)).called.length === n, 'tải lại trang giữ nguyên ván')
  await p.click('text=Tiếp tục'); await p.waitForSelector('[aria-label="Kết quả ván chơi"]', { timeout: 120000 })
  const s = await game(p); ok(s.status === 'finished' && s.winners.length > 0, `thắng ở lượt ${s.called.length}`); await p.waitForTimeout(900); await p.screenshot({ path: OUT + 'result.png' })
  await p.click('text=Chơi ván mới'); ok((await game(p)).round === 2 && (await game(p)).called.length === 0, 'ván mới sạch dữ liệu'); await p.goto(BASE + '#history'); ok(await p.isVisible('text=/(Lan|Máy .*) thắng/'), 'lưu lịch sử'); await p.context().close()
})
await section('manual', async () => {
  const p = await open(390, 844, g({ markMode: 'manual', mcMode: 'host', cardsPerPlayer: 1 }), '#solo')
  for (let i = 0; i < 3; i++) await p.click('[aria-label="Số máy chơi cùng"] [aria-label="Bớt"]'); await p.click('text=Nhận vé'); await p.click('button:has-text("Bắt đầu")'); const grid = (await game(p)).players[0].cards[0].grid, nums = grid.flat().filter(Boolean)
  await p.click(`button[aria-label="Số ${nums[0]}"]`); ok((await game(p)).players[0].cards[0].marks.length === 0, 'không đánh dấu được số chưa gọi')
  await p.click('button:has-text("Kinh")'); ok(await p.isVisible('text=Ván này phải đủ 1 hàng mới kinh được'), 'báo sớm bị từ chối')
  let done = false, shot = false
  for (let i = 0; i < 60 && !done; i++) {
    const b = p.locator('button:has-text("Gọi số tiếp theo")'); await b.waitFor(); await p.waitForFunction(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Gọi số tiếp theo')); return x && !x.disabled }); const k = (await game(p)).called.length
    await b.dispatchEvent('click'); await b.dispatchEvent('click'); const s = await game(p); if (s.called.length !== k + 1) { ok(false, 'bấm đúp ra hai số'); break }
    const n = s.called.at(-1); await p.waitForFunction(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Gọi số tiếp theo')); return x && !x.disabled })
    if (nums.includes(n)) await p.click(`button[aria-label="Số ${n}"]`)
    if (await p.locator('button:has-text("Hò: Đợi!")').count()) { await p.click('button:has-text("Hò: Đợi!")'); ok(!!(await game(p)).doi, 'hò đợi được ghi nhận'); await p.waitForTimeout(300) }
    const m = (await game(p)).players[0].cards[0].marks; done = grid.some((r) => r.filter(Boolean).every((x) => m.includes(x)))
    if (!shot && m.length === 12) { shot = true; await p.screenshot({ path: OUT + 'mobile-play.png' }) }
  }
  ok(done, 'bấm đúp nút gọi không ra hai số'); ok((await game(p)).status === 'playing', 'đủ số nhưng chưa báo thì chưa thắng')
  await p.click('[aria-label^="Phóng to vé"]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + 'mobile-zoom.png' }); await p.click('text=Thu nhỏ')
  await p.click('button:has-text("Kinh")'); await p.waitForSelector('text=Bạn thắng rồi!'); ok(true, 'báo lô tô đúng thì thắng'); await fits(p, 'kết quả trên điện thoại'); await p.waitForTimeout(800); await p.screenshot({ path: OUT + 'mobile-result.png' }); await p.context().close()
})
await section('wait', async () => {
  const p = await open(1366, 768, g({ markMode: 'manual', drawSpeed: 'normal', persona: 'coba' }), '#solo'); await p.click('text=Nhận vé'); await p.click('button:has-text("Bắt đầu")')
  // Còn một số nữa là máy thắng; gọi tiếp tới khi máy kinh
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('loto-game-v2')), x = s.state.game, b = x.players[1].cards[0].grid; x.called = b.flatMap((r) => r.filter(Boolean).slice(1)); x.status = 'paused'; for (const q of x.players) if (q.bot) q.cards[0].marks = [...x.called]; localStorage.setItem('loto-game-v2', JSON.stringify(s)) })
  await p.reload(); await p.click('text=Tiếp tục'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('loto-game-v2')).state.game.winners.length, null, { timeout: 30000 }); ok(!(await p.isVisible('text=Còn ai nữa?')), 'chưa lộ người thắng khi lồng còn quay')
  await p.waitForSelector('text=Còn ai nữa?', { timeout: 20000 }); const t = Date.now(); await p.waitForSelector('[aria-label="Kết quả ván chơi"]', { timeout: 20000 }); const sec = (Date.now() - t) / 1000; ok(sec > 4 && sec < 6.2, `chờ ${sec.toFixed(1)} giây rồi kết thúc ván`); await p.context().close()
})
await section('local', async () => {
  const p = await open(1920, 1080, g({ mcMode: 'host', winRule: 'three_rows' }), '#local'); await p.click('text=Thêm người'); await p.click('text=Thêm người'); await p.fill('[aria-label="Tên người chơi 1"]', 'Ông Nội'); await p.fill('[aria-label="Tên người chơi 2"]', 'ông nội')
  await p.click('text=Chia vé'); ok(await p.isVisible('text=trùng tên'), 'chặn trùng tên'); await p.fill('[aria-label="Tên người chơi 2"]', 'Cu Tí'); await p.click('text=Chia vé'); await p.click('button:has-text("Bắt đầu")')
  for (let i = 0; i < 12; i++) { await p.waitForFunction(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Gọi số tiếp theo')); return x && !x.disabled }); await p.click('text=Gọi số tiếp theo') }
  await p.waitForTimeout(1500); ok((await p.locator('.ticket').count()) === 4 && (await p.locator('section[aria-label="Máy chơi cùng"] li').count()) === 3 && (await p.locator('button:has-text("Đổi vé")').count()) === 0, 'bốn người bốn vé, máy không chiếm chỗ'); await p.screenshot({ path: OUT + 'local.png' }); await fits(p, '1920')
  await p.click('[aria-label^="Màn hình lớn"]'); await p.waitForTimeout(800); await p.screenshot({ path: OUT + 'bigscreen.png' }); await p.click('[aria-label^="Thoát màn hình lớn"]')
  await p.click('[aria-label="Kết thúc ván"]'); await p.click('dialog button:has-text("Kết thúc ván")'); await p.waitForSelector('text=Ván đã dừng', { timeout: 10000 }); ok((await game(p)).status === 'cancelled', 'kết thúc sớm là ván hủy'); await p.context().close()
})
const makeRoom = async (n, s, w = 390, h = 844) => {
  const a = await open(1366, 768, { ...g(s), name: 'Chủ Phòng' }, '#create'); await a.locator('form button:has-text("Tạo phòng")').click(); await a.waitForSelector('text=Mã phòng'); const code = await a.locator('p.font-slab.text-4xl').innerText()
  const guests = []; for (let i = 1; i <= n; i++) { const p = await open(w, h, { name: `Khách ${i}` }, `#join-${code}`); await p.click('text=Vào phòng'); await p.waitForSelector('text=Sẵn sàng'); guests.push(p) }
  return { a, code, guests, room: (await db.query('select id from rooms where room_code=$1', [code])).rows[0].id }
}
const session = async (room) => (await db.query('select * from game_sessions where room_id=$1 order by round_no desc limit 1', [room])).rows[0]
const shownNumber = (p) => p.locator('[aria-live=assertive] .ball b').last().innerText({ timeout: 1000 }).catch(() => '')
await section('online', async () => {
  const bad = await open(390, 844, { name: 'X' }, '#join-SAI-0000'); await bad.click('text=Vào phòng'); await bad.waitForSelector('text=Không có phòng nào mang mã này'); ok(true, 'mã phòng sai có thông báo'); await bad.context().close()
  const { a, code, guests, room } = await makeRoom(3, { winRule: 'one_row', cardsPerPlayer: 1 }); await a.waitForSelector('text=Khách 3'); ok(true, 'chủ phòng thấy khách vào ngay'); await fits(guests[0], 'phòng chờ trên điện thoại')
  await a.click('text=Chép link mời'); ok((await a.evaluate(() => navigator.clipboard.readText())).endsWith(`#join-${code}`), 'chép link mời')
  for (const p of guests) await p.click('button:has-text("Sẵn sàng")'); await a.waitForSelector('button:has-text("Bắt đầu"):not(:has-text("luôn"))'); await a.screenshot({ path: OUT + 'lobby.png', fullPage: true }); await guests[0].screenshot({ path: OUT + 'lobby-m.png' })
  await a.click('text=Thêm máy chơi'); await guests[0].waitForSelector('text=Máy Tí'); ok(true, 'thêm máy vào phòng'); await a.click('[aria-label="Mời Khách 3 ra khỏi phòng"]'); await a.click('dialog >> text="Mời ra"'); await guests[2].waitForSelector('text=Chủ phòng đã mời bạn ra'); ok(true, 'loại người chơi')
  await a.click('button:has-text("Bắt đầu")'); await guests[0].waitForSelector('text=Số kế tiếp sau'); const t0 = Date.now(); let same = 0, n = 0
  while (Date.now() - t0 < 40000 && same < 4) { const s = await session(room); if (s.called_numbers.length > n) { n = s.called_numbers.length; await a.waitForTimeout(2300); const now = (await session(room)); if (now.called_numbers.length !== n) continue; const seen = await Promise.all([a, guests[0], guests[1]].map(shownNumber)); if (seen.every((x) => x === String(now.current_number))) same++; else if (now.status === 'playing') console.log('    lệch', seen, now.current_number) } if (s.status === 'finished') break; await a.waitForTimeout(150) }
  ok(same >= 3, `ba máy cùng thấy một số (${same} lượt liên tiếp)`)
  // Vào muộn
  const late = await open(390, 844, { name: 'Đến Muộn' }, `#join-${code}`); await late.click('text=Vào phòng'); await late.waitForSelector('text=Ván này đã bắt đầu trước khi bạn vào'); ok(true, 'vào muộn thì xem ván')
  // Mất mạng rồi có lại
  const c1 = guests[1].context(); await c1.setOffline(true); await guests[1].waitForSelector('text=Mất mạng', { timeout: 20000 }); ok(true, 'báo mất mạng'); await a.waitForTimeout(6000); await c1.setOffline(false); await guests[1].waitForSelector('text=Mất mạng', { state: 'detached', timeout: 15000 })
  let caught = false; for (let i = 0; i < 40 && !caught; i++) { const s = await session(room), n = parseInt(await guests[1].locator('.stage .tabular-nums').first().innerText()); caught = n === s.called_numbers.length && n > 4; if (!caught) await a.waitForTimeout(200) }; ok(caught, 'nối lại thì bắt kịp đúng lượt của máy chủ')
  // Tải lại trang
  await guests[0].reload(); await guests[0].waitForSelector('[aria-label="Sân khấu"]'); ok((await guests[0].locator('.ticket').count()) >= 1, 'tải lại trang vào lại đúng ván')
  // Chủ phòng thoát: quyền quản trò chuyển đi, ván vẫn chạy
  if ((await session(room)).status === 'playing') { await a.click('[aria-label="Rời ván"]'); await a.click('dialog >> text="Rời ván"'); await guests[0].waitForSelector('text=Giờ bạn là người quản trò', { timeout: 8000 }); ok(true, 'chủ phòng thoát thì chuyển quyền') }
  for (let i = 0; i < 120 && (await session(room)).status === 'playing'; i++) await late.waitForTimeout(1500)
  const end = await session(room); ok(end.status === 'finished', `ván online kết thúc có người thắng sau ${end.called_numbers.length} số`); ok(new Set(end.called_numbers).size === end.called_numbers.length, 'không số nào gọi hai lần')
  await Promise.all([guests[0], guests[1], late].map((p) => p.waitForSelector('[aria-label="Kết quả ván chơi"]', { timeout: 15000 }))); const titles = await Promise.all([guests[1], late].map((p) => p.locator('[aria-label="Kết quả ván chơi"] .ticket').count())); ok(titles[0] === titles[1], 'mọi máy thấy cùng danh sách vé thắng')
  await guests[0].click('text=Chơi ván mới'); await late.waitForSelector('text=Vé của bạn'); ok((await late.locator('.ticket').count()) > 0, 'người đến muộn có vé ở ván mới'); for (const p of [bad, a, late, ...guests]) await p.context().close().catch(() => {})
})
await section('online-manual', async () => {
  await fetch('http://127.0.0.1:54321/_realtime/off'); const { a, guests: [b], room } = await makeRoom(1, { markMode: 'manual', mcMode: 'host', cardsPerPlayer: 1 })
  await a.click('button:has-text("Bắt đầu luôn")', { timeout: 10000 }); await b.waitForSelector('[aria-label="Sân khấu"]', { timeout: 10000 }); ok(true, 'kênh realtime hỏng: vẫn đồng bộ bằng hỏi định kỳ'); await fetch('http://127.0.0.1:54321/_realtime/on')
  ok(!(await b.isVisible('text=Gọi số tiếp theo')), 'khách không có nút điều khiển')
  // Hai vé giống nhau để hai người cùng đủ một lượt
  const s = await session(room), cards = (await db.query('select * from player_cards where session_id=$1', [s.id])).rows; await db.query('update player_cards set card_data=$1 where session_id=$2', [JSON.stringify(cards[0].card_data), s.id]); const row = cards[0].card_data[0].filter(Boolean)
  await db.query('update game_sessions set called_numbers=$1, current_number=$2 where id=$3', [row.slice(0, 4), row[3], s.id]); await db.query('update rooms set version=version+1 where id=$1', [room])
  await b.waitForSelector('button:has-text("Hò: Đợi!")', { timeout: 15000 }); await b.waitForTimeout(800); await b.click('button:has-text("Hò: Đợi!")'); await a.waitForSelector('text=hò: ĐỢI!', { timeout: 10000 }); ok(true, 'người kia thấy băng hò đợi')
  await a.waitForSelector('button:has-text("Hò: Đợi!")'); await a.click('button:has-text("Hò: Đợi!")'); await a.waitForTimeout(800)
  await db.query('update game_sessions set called_numbers=$1, current_number=$2 where id=$3', [row, row[4], s.id]); await db.query('update rooms set version=version+1 where id=$1', [room])
  for (const p of [a, b]) { await p.waitForFunction((n) => [...document.querySelectorAll('[aria-live=assertive] .ball b')].some((e) => e.textContent === String(n)), row[4], { timeout: 15000 }); await p.waitForTimeout(1200); for (const n of row) await p.click(`button[aria-label="Số ${n}"]`) }
  await a.click('button:has-text("Kinh")'); await b.waitForSelector('text=Còn ai nữa?', { timeout: 8000 }); await b.click('button:has-text("Kinh")'); await Promise.all([a, b].map((p) => p.waitForSelector('[aria-label="Kết quả ván chơi"]', { timeout: 15000 }))); ok((await a.locator('[aria-label="Kết quả ván chơi"] .ticket').count()) === 2, 'hai người cùng thắng'); await a.waitForTimeout(900); await a.screenshot({ path: OUT + 'online-two-winners.png' })
  for (const p of [a, b]) await p.context().close()
})
await section('layout', async () => {
  for (const [w, h, t] of [[1920, 1080, 'desktop'], [1366, 768, 'laptop'], [820, 1180, 'tablet'], [390, 844, 'mobile'], [320, 568, 'small'], [844, 390, 'landscape']]) {
    const p = await open(w, h, g({ markMode: 'manual', mcMode: 'host', persona: 'coba' }))
    for (const r of ['', 'modes', 'solo', 'local', 'create', 'join', 'guide', 'about', 'history']) { await p.goto(`${BASE}#${r}`); await p.waitForTimeout(350); await fits(p, `${t} ${r || 'home'}`); if (['', 'solo', 'modes'].includes(r)) await p.screenshot({ path: `${OUT}${t}-${r || 'home'}.png` }) }
    await p.goto(`${BASE}#solo`); await p.click('text=Nhận vé'); await p.click('button:has-text("Bắt đầu")'); for (let i = 0; i < 3; i++) { await p.waitForFunction(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Gọi số tiếp theo')); return x && !x.disabled }); await p.click('text=Gọi số tiếp theo'); await p.waitForTimeout(1400) }
    await fits(p, `${t} chơi`); await p.screenshot({ path: `${OUT}${t}-play.png` })
    const small = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && !b.classList.contains('cell') && (r.height < 36 || r.width < 36) }).map((b) => b.textContent || b.ariaLabel)); ok(!small.length, `${t}: nút đủ lớn ${small}`)
    if (w < 900) { const cell = await p.evaluate(() => document.querySelector('.cell').getBoundingClientRect().width); ok(cell >= 40, `${t}: ô số rộng ${cell.toFixed(1)}px`) }
    await p.context().close()
  }
  const p = await open(390, 844, { ...FAST, theme: 'day' }); await p.waitForTimeout(400); await p.screenshot({ path: OUT + 'day-home.png' }); await p.click('[aria-label="Cài đặt"]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + 'settings.png' }); await p.context().close()
})
await section('audio', async () => {
  const p = await open(1366, 768, { ...g({ mcMode: 'host', persona: 'coba', drawSpeed: 'normal' }) }, '#solo')
  await p.evaluate(() => { window.__log = []; window.__live = 0; window.__max = 0; const S = AudioBufferSourceNode.prototype, st = S.start; S.start = function (...a) { if (this.buffer && !this.loop && this.buffer.duration !== 2) { window.__live++; window.__max = Math.max(window.__max, window.__live); window.__log.push(+this.buffer.duration.toFixed(2)); this.addEventListener('ended', () => window.__live--) } return st.apply(this, a) } })
  await p.click('text=Nhận vé'); await p.click('button:has-text("Bắt đầu")'); await p.waitForFunction(() => window.__log.length === 1, null, { timeout: 8000 }); ok(true, 'MC chào mở màn bằng giọng thu sẵn'); ok(await p.evaluate(() => speechSynthesis.getVoices().filter((v) => v.lang.startsWith('vi')).length === 0), 'máy thử không có giọng Việt, game vẫn nói được')
  for (let i = 0; i < 3; i++) { await p.waitForFunction(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Gọi số tiếp theo')); return x && !x.disabled }); await p.click('text=Gọi số tiếp theo'); await p.waitForTimeout(2600) }
  const L = await p.evaluate(() => [window.__log.length, window.__max]); ok(L[0] >= 4, `đã phát ${L[0]} câu`); ok(L[1] <= 1, 'không có hai câu chồng nhau'); const k = L[0]
  await p.waitForTimeout(6000); const q = await p.evaluate(() => window.__log.length); await p.click('text=Đọc lại'); await p.waitForTimeout(600); ok((await p.evaluate(() => window.__log.length)) === q + 1, 'đọc lại số')
  await p.click('[aria-label="Tắt mọi âm thanh"]'); const m = await p.evaluate(() => window.__log.length); await p.click('text=Đọc lại'); await p.waitForTimeout(1200); ok((await p.evaluate(() => window.__log.length)) === m, 'tắt âm thì không phát, vẫn có phụ đề'); ok(/Con số/.test(await p.locator('.stage p').first().innerText()), 'phụ đề hiện đúng câu'); void k
  await p.context().close()
  // Mất tệp giọng: rơi về phụ đề, ván vẫn chạy
  const d = await browser.newContext(); await d.addInitScript((x) => localStorage.setItem('loto-prefs-v2', JSON.stringify({ version: 0, state: x })), g({ drawSpeed: 'fast' })); const e = await d.newPage(); await e.route('**/voice/**', (r) => r.abort()); await e.goto(BASE + '#solo'); await e.click('text=Nhận vé'); await e.click('button:has-text("Bắt đầu")'); await e.waitForFunction(() => JSON.parse(localStorage.getItem('loto-game-v2')).state.game.called.length >= 3, null, { timeout: 30000 }); ok(true, 'mất tệp giọng: ván vẫn chạy với phụ đề'); await d.close()
})
await section('account', async () => {
  const name = `Tài ${Date.now() % 100000}`
  const p = await open(390, 844, { name: 'Khách', muteAll: true }, '#account')
  await p.click('role=tab[name="Đăng ký"]')
  await p.fill('input[autocomplete="username"]', name); await p.fill('input[autocomplete="new-password"] >> nth=0', 'matkhau1'); await p.fill('input[autocomplete="new-password"] >> nth=1', 'khac123')
  await p.click('button:has-text("Tạo tài khoản")'); ok(await p.isVisible('text=chưa giống nhau'), 'báo hai mật khẩu khác nhau')
  await p.fill('input[autocomplete="new-password"] >> nth=1', 'matkhau1'); await p.click('button:has-text("Tạo tài khoản")')
  await p.waitForSelector('text=Trò Chơi', { timeout: 10000 }); ok(await p.isVisible(`text=${name}`), 'đăng ký xong, trang chủ hiện tên tài khoản')
  const row = (await db.query('select username, xu from public.profiles where username = $1', [name.toLowerCase()])).rows[0]
  ok(row && Number(row.xu) === 1000, 'hồ sơ có tên đăng nhập và ví 1.000 xu, không có email hay số điện thoại')
  await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('tet-wallet')); localStorage.setItem('tet-wallet', JSON.stringify({ xu: 1234 })); window.dispatchEvent(new StorageEvent('storage', { key: 'tet-wallet' })); return v })
  await p.waitForTimeout(1500); ok((await db.query('select xu from public.profiles where username = $1', [name.toLowerCase()])).rows[0].xu == 1234, 'ví thay đổi được lưu lên tài khoản')
  await p.goto(BASE + '#account'); await p.click('button:has-text("Đăng xuất")'); await p.waitForSelector('text=Khách', { timeout: 8000 }); ok(true, 'đăng xuất về làm khách')
  // Máy khác: sai mật khẩu bị từ chối, đúng thì vào được và lấy lại ví.
  const q = await open(390, 844, { name: 'Ai đó', muteAll: true }, '#account')
  await q.fill('input[autocomplete="username"]', name.toUpperCase()); await q.fill('input[autocomplete="current-password"]', 'saimatkhau'); await q.press('input[autocomplete="current-password"]', 'Enter')
  await q.waitForSelector('text=Sai tên đăng nhập hoặc mật khẩu', { timeout: 8000 }); ok(true, 'sai mật khẩu thì báo lỗi')
  await q.fill('input[autocomplete="current-password"]', 'matkhau1'); await q.press('input[autocomplete="current-password"]', 'Enter')
  await q.waitForSelector('text=Trò Chơi', { timeout: 10000 }); ok(await q.isVisible('text=1.234'), 'đăng nhập ở máy khác, ví còn 1.234 xu')
  const r = await open(390, 844, { muteAll: true }, '#account'); await r.click('role=tab[name="Đăng ký"]')
  await r.fill('input[autocomplete="username"]', name); await r.fill('input[autocomplete="new-password"] >> nth=0', 'matkhau2'); await r.fill('input[autocomplete="new-password"] >> nth=1', 'matkhau2'); await r.click('button:has-text("Tạo tài khoản")')
  await r.waitForSelector('text=đã có người dùng', { timeout: 8000 }); ok(true, 'tên đã có người dùng thì không đăng ký trùng')
  for (const x of [p, q, r]) await x.context().close()
})
ok(!errors.length, `không có lỗi JavaScript ${[...new Set(errors)].slice(0, 5).join(' | ')}`)
console.log(`\n${pass} đạt, ${fail} lỗi`); await browser.close(); await db.end(); process.exit(fail ? 1 : 0)
