// Cho phép cài thành app và chơi khi mất mạng. Tệp có mã băm thì lấy từ bộ nhớ; tệp khác luôn ưu tiên bản mới trên mạng.
const CACHE = 'loto-v1', CORE = ['./', './icon.svg', './voice/mc.json', './voice/mc.mp3']
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const keep = (r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((k) => k.put(e.request, c))) } return r }
  const net = () => fetch(e.request).then(keep)
  e.respondWith(u.pathname.includes('/assets/') ? caches.match(e.request).then((r) => r ?? net()) : net().catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? caches.match('./') : Response.error())))
})
