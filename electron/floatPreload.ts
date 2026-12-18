import { contextBridge, ipcRenderer } from 'electron'
import type { FloatAPI, StudyState } from './study'

// This window never receives the library bridge or access to book files.
const api:FloatAPI = {
  get:()=>ipcRenderer.invoke('float:get'),
  action:action=>ipcRenderer.invoke('float:action',action),
  subscribe:listener=>{
    const receive = (_event:Electron.IpcRendererEvent,state:StudyState)=>listener(state)
    ipcRenderer.on('float:state',receive)
    return ()=>{ipcRenderer.off('float:state',receive)}
  }
}
contextBridge.exposeInMainWorld('studyFloat',api)
