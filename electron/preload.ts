import { contextBridge, ipcRenderer } from 'electron'
import type { LibraryApi } from './types'

const api: LibraryApi = {
  listBooks: () => ipcRenderer.invoke('library:list'),
  importBooks: () => ipcRenderer.invoke('library:import'),
  readBook: id => ipcRenderer.invoke('library:read', id),
  pdfSize: id => ipcRenderer.invoke('library:pdf-size', id),
  readPdfRange: (id, begin, end) => ipcRenderer.invoke('library:pdf-range', id, begin, end),
  updateBook: (id, patch) => ipcRenderer.invoke('library:update', id, patch),
  readCover: id => ipcRenderer.invoke('library:cover', id),
  chooseCover: id => ipcRenderer.invoke('library:choose-cover', id),
  applyMetadata: (id, metadata, cover, force) => ipcRenderer.invoke('library:metadata', id, metadata, cover, force),
  setFullScreen: on => ipcRenderer.invoke('reader:fullscreen', on)
}
contextBridge.exposeInMainWorld('bookshelf', api)
