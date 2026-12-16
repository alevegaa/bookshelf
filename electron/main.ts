import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1440, height: 960, minWidth: 800, minHeight: 620,
    backgroundColor: '#10141c',
    title: 'BookShelf',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL)
  else win.loadFile(join(__dirname, '../dist/index.html'))
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })