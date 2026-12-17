import { dialog, ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import type { Library } from './library'
import { ReadingSession } from './readingSession'

export function registerReading(library: Library, assertRenderer: (event: IpcMainInvokeEvent) => void) {
  let warned = false
  const session = new ReadingSession((id, day, entry) => {
    void library.recordReading(id, day, entry).catch(() => {
      if (warned) return
      warned = true
      dialog.showErrorBox('Estadísticas de lectura', 'No se pudo guardar parte de la sesión. Comprueba el espacio disponible en el disco.')
    })
  })

  ipcMain.handle('reading:history', event => {
    assertRenderer(event)
    return library.getReadingHistory()
  })
  ipcMain.handle('reading:goal', (event, year: number, books: number | null) => {
    assertRenderer(event)
    return library.setReadingGoal(year, books)
  })
  ipcMain.handle('reading:pages', (event, id: string, pages: string[]) => {
    assertRenderer(event)
    library.validatePages(id, pages)
    session.show(id, pages)
  })

  return (win: BrowserWindow) => {
    let suspended = false, locked = false, closing = false
    const focus = () => session.focus(!suspended && !locked && win.isVisible() && win.isFocused() && !win.isMinimized())
    const pause = () => session.focus(false)
    const suspend = () => { suspended = true; pause() }
    const resume = () => { suspended = false; focus() }
    const lock = () => { locked = true; pause() }
    const unlock = () => { locked = false; focus() }
    const clear = () => session.show('', [])
    const tick = setInterval(() => session.flush(), 30000)
    powerMonitor.on('suspend', suspend).on('resume', resume)
      .on('lock-screen', lock).on('unlock-screen', unlock)
    win.on('focus', focus).on('show', focus).on('restore', focus)
      .on('blur', pause).on('hide', pause).on('minimize', pause)
    win.webContents.on('before-input-event', () => session.interact())
    win.webContents.on('before-mouse-event', () => session.interact())
    win.webContents.on('did-start-loading', clear).on('render-process-gone', clear)
    focus()
    // Flush before the window disappears, even when quitting directly from the reader.
    win.on('close', event => {
      if (closing) return
      event.preventDefault()
      closing = true
      clear()
      void library.waitForWrites().then(() => { if (!win.isDestroyed()) win.close() })
    })
    win.on('closed', () => {
      clearInterval(tick)
      pause()
      clear()
      powerMonitor.off('suspend', suspend).off('resume', resume)
        .off('lock-screen', lock).off('unlock-screen', unlock)
    })
  }
}
