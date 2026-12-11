import { app, BrowserWindow, ipcMain, net } from 'electron'
import { join } from 'path'

const BILI_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://www.bilibili.com',
  Origin: 'https://www.bilibili.com'
}

// Bilibili web APIs reject browser fetch from file:// origin and need
// Referer; route all API calls through main-process net.fetch so the
// renderer never touches credentials or headers directly.
ipcMain.handle('bili-fetch', async (_e, url) => {
  try {
    const res = await net.fetch(url, { headers: BILI_HEADERS })
    const text = await res.text()
    return { ok: res.ok, status: res.status, text }
  } catch (err) {
    return { ok: false, status: 0, text: '', error: String(err) }
  }
})

// Danmaku segment endpoint returns protobuf; fetch as base64 for the renderer.
ipcMain.handle('bili-fetch-binary', async (_e, url) => {
  try {
    const res = await net.fetch(url, { headers: BILI_HEADERS })
    const buf = Buffer.from(await res.arrayBuffer())
    return { ok: res.ok, status: res.status, base64: buf.toString('base64') }
  } catch (err) {
    return { ok: false, status: 0, base64: '', error: String(err) }
  }
})

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    title: '哔哩轻看',
    backgroundColor: '#f5f7fa',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
  return win
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
