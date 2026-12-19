import { BrowserWindow, ipcMain, screen, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import type { StudyCommand, StudyState } from './study'

export function floatingTimer(rendererUrl:string, main:()=>BrowserWindow|undefined, state:()=>StudyState|null,
  command:(cmd:StudyCommand)=>void, changed:()=>void) {
  let win:BrowserWindow|undefined
  const url = rendererUrl + '#timer'
  function authorize(event:IpcMainInvokeEvent) {
    if (!win || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame || event.senderFrame.url!==url) {
      throw new Error('Origen del temporizador no válido.')
    }
  }
  ipcMain.handle('float:get',event=>{authorize(event);return state()})
  ipcMain.handle('float:action',(event,action:unknown)=>{
    authorize(event)
    if (action==='return') {
      close()
      const host=main()
      if (host?.isMinimized()) host.restore()
      host?.show()
      host?.focus()
    } else if (action==='pause' || action==='resume' || action==='skip') command({type:action})
    else throw new Error('Acción no válida.')
  })
  function close() {
    win?.destroy()
  }
  async function pin() {
    if (win || !main() || !state()) return
    const area = screen.getDisplayMatching(main()!.getBounds()).workArea
    const width=172, height=198
    const panel = new BrowserWindow({
      width,height,minWidth:width,minHeight:height,
      x:area.x+Math.max(0,area.width-width-18),y:area.y+Math.max(0,area.height-height-18),
      title:'Temporizador de estudio',frame:false,transparent:true,backgroundColor:'#00000000',
      resizable:false,alwaysOnTop:true,skipTaskbar:true,show:false,hasShadow:false,
      webPreferences:{preload:join(__dirname,'floatPreload.js'),sandbox:true,contextIsolation:true,
        nodeIntegration:false,webSecurity:true,backgroundThrottling:false}
    })
    win=panel
    if (process.platform !== 'darwin') panel.setMenuBarVisibility(false)
    panel.setAlwaysOnTop(true,'floating')
    panel.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    panel.webContents.on('will-navigate',e=>e.preventDefault())
    panel.webContents.on('will-redirect',e=>e.preventDefault())
    panel.webContents.on('render-process-gone',()=>panel.destroy())
    panel.once('closed',()=>{win=undefined;changed()})
    try {
      // Order the transparent panel on screen without taking keyboard focus.
      // macOS may defer rendering a completely hidden secondary window.
      if (process.platform === 'darwin') panel.showInactive()
      await panel.loadURL(url)
      if (!panel.isDestroyed()) {
        if (process.platform !== 'darwin') panel.showInactive()
        changed()
      }
    } catch (error) {
      if (!panel.isDestroyed()) panel.destroy()
      throw error
    }
  }
  return {pin,close, get pinned(){return !!win},
    sync(){
      if (!state()) close()
      else if (win && !win.isDestroyed()) win.webContents.send('float:state',state())
    }}
}
