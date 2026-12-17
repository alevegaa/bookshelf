import { app, dialog, ipcMain, safeStorage, shell } from 'electron'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { WindowsUpdates } from './updates'
import type { UpdateStatus } from './types'
import type { Library } from './library'

const accessPage = 'https://github.com/settings/personal-access-tokens/new?name=BookShelf&target_name=alevegaa&contents=read'

export async function registerUpdates(
  library: Library, getWindow: () => BrowserWindow | null,
  assertRenderer: (event: IpcMainInvokeEvent) => void
) {
  const supported = app.isPackaged && process.platform === 'win32' && process.arch === 'x64'
  const unsupported: UpdateStatus = { phase: 'unsupported', automatic: false, connected: false }
  const updates = new WindowsUpdates({
    installed: app.getVersion(),
    directory: join(app.getPath('userData'), 'updates'),
    // Node's fetch runs outside the locked-down session used to render books.
    request: fetch,
    notify(state) {
      const window = getWindow()
      if (window && !window.isDestroyed()) window.webContents.send('updates:changed', state)
    },
    encrypt: async token => {
      if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('Encryption unavailable')
      return safeStorage.encryptStringAsync(token)
    },
    decrypt: async data => (await safeStorage.decryptStringAsync(data)).result
  })

  ipcMain.handle('updates:status', event => { assertRenderer(event); return supported ? updates.status : unsupported })
  if (!supported) return
  await updates.init()
  ipcMain.handle('updates:check', event => { assertRenderer(event); return updates.check() })
  ipcMain.handle('updates:automatic', (event, enabled: boolean) => { assertRenderer(event); return updates.setAutomatic(enabled) })
  ipcMain.handle('updates:access-page', event => { assertRenderer(event); return shell.openExternal(accessPage) })
  ipcMain.handle('updates:access', (event, token: string | null) => { assertRenderer(event); return updates.setAccess(token) })
  ipcMain.handle('updates:install', event => {
    assertRenderer(event)
    return updates.install(async version => {
      const result = await dialog.showMessageBox(getWindow()!, {
        type: 'question', buttons: ['Más tarde', 'Instalar y reiniciar'], defaultId: 0, cancelId: 0,
        message: '¿Actualizar BookShelf a la versión ' + version + '?',
        detail: 'Se cerrará la aplicación y se volverá a abrir después de la instalación. Se conservarán la biblioteca, el progreso y los ajustes.'
      })
      if (result.response !== 1) return false
      await library.waitForWrites()
      return true
    }, async file => {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(file, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' })
        child.once('error', reject)
        child.once('spawn', () => { child.unref(); resolve() })
      })
      app.quit()
    })
  })

  const autoCheck = () => {
    if (updates.status.automatic && !['ready', 'installing'].includes(updates.status.phase)) void updates.check()
  }
  setTimeout(autoCheck, 4000).unref()
  setInterval(autoCheck, 6 * 60 * 60 * 1000).unref()
}
