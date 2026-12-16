import { contextBridge, ipcRenderer } from 'electron'
import type { LibraryApi } from './types'

const api: LibraryApi = {
  listBooks: () => ipcRenderer.invoke('library:list'),
  importBooks: () => ipcRenderer.invoke('library:import'),
  readBook: id => ipcRenderer.invoke('library:read', id),
  updateBook: (id, patch) => ipcRenderer.invoke('library:update', id, patch)
}
contextBridge.exposeInMainWorld('bookshelf', api)
