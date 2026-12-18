import { dialog, ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import type { Library } from './library'
import { ReadingSession } from './readingSession'
import { StudyClock, type StudyCommand } from './study'

export function registerReading(library: Library, assertRenderer: (event: IpcMainInvokeEvent) => void) {
  let warned = false
  const session = new ReadingSession((id, day, entry) => {
    void library.recordReading(id, day, entry).catch(() => {
      if (warned) return
      warned = true
      dialog.showErrorBox('Estadísticas de lectura', 'No se pudo guardar parte de la sesión. Comprueba el espacio disponible en el disco.')
    })
  })

  const clock = new StudyClock((blocked, at) => session.block(blocked, at))
  let window: BrowserWindow | undefined
  let alarm: NodeJS.Timeout | undefined
  const updateStudy = (command?: StudyCommand) => {
    const previous = clock.state
    try {
      clock.update(command)
    } finally {
      if (clock.state !== previous) {
        clearTimeout(alarm)
        const deadline = clock.state?.deadline
        if (deadline != null) {
          const wake = () => {
            if (Date.now() < deadline) alarm = setTimeout(wake, deadline - Date.now())
            else updateStudy()
          }
          alarm = setTimeout(wake, deadline - Date.now())
        }
        if (window && !window.isDestroyed()) window.webContents.send('study:changed', clock.state)
      }
    }
  }
  ipcMain.handle('study:get', event => {
    assertRenderer(event)
    updateStudy()
    return clock.state
  })
  ipcMain.handle('study:command', (event, command: StudyCommand) => {
    assertRenderer(event)
    updateStudy(command)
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
    window = win
    let suspended = false, locked = false, closing = false
    const focus = () => session.focus(!suspended && !locked && win.isVisible() && win.isFocused() && !win.isMinimized())
    const pause = () => session.focus(false)
    const suspend = () => { suspended = true; updateStudy({type:'pause'}); pause() }
    const resume = () => { suspended = false; focus() }
    const lock = () => { locked = true; updateStudy({type:'pause'}); pause() }
    const unlock = () => { locked = false; focus() }
    const clear = () => session.show('', [])
    const tick = setInterval(() => { updateStudy(); session.flush() }, 30000)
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
      window = undefined
      updateStudy({type:'stop'})
      clearInterval(tick)
      pause()
      clear()
      powerMonitor.off('suspend', suspend).off('resume', resume)
        .off('lock-screen', lock).off('unlock-screen', unlock)
    })
  }
}
