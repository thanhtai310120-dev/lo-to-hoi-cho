// Vỏ Windows/macOS/Linux: mở bản build trong cửa sổ riêng, chạy được khi không có mạng.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron')
const path = require('node:path'), { pathToFileURL } = require('node:url')
const ROOT = path.join(__dirname, 'web')
protocol.registerSchemesAsPrivileged([{ scheme: 'loto', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
if (!app.requestSingleInstanceLock()) app.quit()
let win
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.whenReady().then(() => {
  protocol.handle('loto', (q) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(q.url).pathname).replace(/\/$/, '/index.html')))
    return file.startsWith(ROOT + path.sep) ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 403 })
  })
  Menu.setApplicationMenu(null)
  win = new BrowserWindow({ width: 1366, height: 820, minWidth: 360, minHeight: 560, backgroundColor: '#1b1042', title: 'Lô Tô – Hội Chợ Việt Nam', icon: path.join(ROOT, 'icon-512.png'), webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('loto://game/')) e.preventDefault() })
  win.webContents.on('before-input-event', (_, k) => { if (k.type === 'keyDown' && k.key === 'F11') win.setFullScreen(!win.isFullScreen()) })
  void win.loadURL('loto://game/')
})
app.on('window-all-closed', () => app.quit())
