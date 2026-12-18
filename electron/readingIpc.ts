import { dialog, ipcMain, powerMonitor, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import type { Library } from './library'
import type { BookPatch } from './types'
import type { LearningCommand, Purpose } from './learning'
import { PaceMeter, type Pace, type PageMeasure } from './pace'
import { ReadingSession } from './readingSession'
import { StudyClock, type StudyCommand } from './study'
import { floatingTimer } from './floating'

export function registerReading(library: Library, assertRenderer: (event: IpcMainInvokeEvent) => void, rendererUrl:string) {
  let warned = false
  let purpose:Purpose = 'reading'
  const failed = () => {
    if (warned) return
    warned = true
    dialog.showErrorBox('Actividad', 'No se pudo guardar parte de la sesión. Comprueba el espacio disponible en el disco.')
  }
  const pace=new PaceMeter()
  let pending:{id:string; sample:Pace}|undefined
  const clearPace=()=>{pace.reset(); pending=undefined}
  const session = new ReadingSession((id,day,entry)=>{
    if (purpose==='reading') pace.elapsed(id,entry.ms)
    const task = purpose==='reading' ? library.recordReading(id,day,entry) : library.recordStudy(day,{studyMs:entry.ms})
    void task.catch(failed)
  })

  // Timed activity exclusively owns the meter while a Pomodoro is active.
  const clock:StudyClock = new StudyClock((_blocked,at)=>session.block(running(),at),
    (day,delta)=>{void library.recordStudy(day,delta).catch(failed)})
  function running() {return !!clock.state && clock.state.phase!=='done'}
  let window:BrowserWindow|undefined
  let alarm:NodeJS.Timeout|undefined
  let suspended=false, locked=false
  const focus = () => session.focus(!!window && !suspended && !locked && window.isVisible() && window.isFocused() && !window.isMinimized())
  const pause = () => session.focus(false)
  const floating = floatingTimer(rendererUrl,()=>window,()=>clock.state,updateStudy,notify)
  function snapshot() {return clock.state && {...clock.state,pinned:floating.pinned}}
  function notify() {
    if (window && !window.isDestroyed()) window.webContents.send('study:changed',snapshot())
  }
  function updateStudy(command?:StudyCommand) {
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
        floating.sync()
        notify()
      }
    }
  }
  const checkpoint = () => {updateStudy();session.flush()}
  ipcMain.handle('learning:purpose',(event,next:Purpose)=>{
    assertRenderer(event)
    if (!['reading','study','practice'].includes(next)) throw new Error('Modo no válido.')
    if (purpose===next) return
    pause()
    clearPace()
    if (purpose==='practice') session.show('',[])
    purpose=next
    if (purpose==='practice') session.show('practice',['practice'])
    focus()
  })
  ipcMain.handle('learning:get',event=>{
    assertRenderer(event)
    checkpoint()
    return library.getLearning()
  })
  ipcMain.handle('learning:change',(event,cmd:LearningCommand)=>{
    assertRenderer(event)
    return library.changeLearning(cmd)
  })
  ipcMain.handle('library:update',(event,id:string,patch:BookPatch)=>{
    assertRenderer(event)
    const sample=patch?.location && pending?.id===id ? pending.sample : undefined
    if (patch?.location) pending=undefined
    return library.update(id,patch,purpose!=='reading'||running(),sample)
  })
  ipcMain.handle('study:get', event => {
    assertRenderer(event)
    updateStudy()
    return snapshot()
  })
  ipcMain.handle('study:command', (event, command: StudyCommand) => {
    assertRenderer(event)
    updateStudy(command)
  })
  ipcMain.handle('study:pin',(event,pin:boolean)=>{
    assertRenderer(event)
    if (pin===true) return floating.pin()
    if (pin===false) floating.close()
  })
  ipcMain.handle('reading:history', event => {
    assertRenderer(event)
    return library.getReadingHistory()
  })
  ipcMain.handle('reading:goal', (event, year: number, books: number | null) => {
    assertRenderer(event)
    return library.setReadingGoal(year, books)
  })
  ipcMain.handle('reading:pages', (event, id: string, pages: string[], info?:PageMeasure) => {
    assertRenderer(event)
    library.validatePages(id, pages)
    if (purpose!=='practice') session.show(id, pages)
    if (purpose!=='reading' || running()) return clearPace()
    const sample=pace.report(id,pages,info)
    if (info?.turn==='close') clearPace()
    if (sample) pending={id,sample}
  })

  return (win:BrowserWindow)=>{
    window = win
    let closing = false
    const suspend = () => { suspended = true; updateStudy({type:'pause'}); pause() }
    const resume = () => { suspended = false; focus() }
    const lock = () => { locked = true; updateStudy({type:'pause'}); pause() }
    const unlock = () => { locked = false; focus() }
    const clear = () => {session.show('', []); clearPace(); purpose='reading'}
    const tick = setInterval(checkpoint,30000)
    powerMonitor.on('suspend', suspend).on('resume', resume)
      .on('lock-screen', lock).on('unlock-screen', unlock)
    win.on('focus', focus).on('show', focus).on('restore', focus)
      .on('blur', pause).on('hide', pause).on('minimize', pause)
    win.webContents.on('before-input-event', () => session.interact())
    win.webContents.on('before-mouse-event', () => session.interact())
    win.webContents.on('did-start-loading', clear).on('render-process-gone', clear)
    focus()
    win.on('close', event => {
      if (closing) return
      event.preventDefault()
      closing = true
      clear()
      updateStudy({type:'stop'})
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
