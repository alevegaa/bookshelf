import type { AchievementSnapshot } from './achievements'
import type { StudyState } from './study'
import { contextBridge, ipcRenderer } from 'electron'
import type { LibraryApi, UpdateStatus } from './types'

const api: LibraryApi = {
  organize: command => ipcRenderer.invoke("organizer:change",command),
  folders: command => ipcRenderer.invoke("organizer:folders",command),
  getLearning: () => ipcRenderer.invoke('learning:get'),
  changeLearning: command => ipcRenderer.invoke('learning:change', command),
  setPurpose: purpose => ipcRenderer.invoke('learning:purpose', purpose),
  pinStudy: pin => ipcRenderer.invoke('study:pin', pin),
  getStudy: () => ipcRenderer.invoke('study:get'),
  studyCommand: command => ipcRenderer.invoke('study:command', command),
  onStudyChanged: listener => {
    const receive = (_event: Electron.IpcRendererEvent, state: StudyState | null) => listener(state)
    ipcRenderer.on('study:changed', receive)
    return () => { ipcRenderer.removeListener('study:changed', receive) }
  },
  getProfile: () => ipcRenderer.invoke('profile:get'),
  saveProfile: profile => ipcRenderer.invoke('profile:save', profile),
  getAchievements: () => ipcRenderer.invoke('achievements:get'),
  onAchievementsChanged: listener => {
    const receive = (_event: Electron.IpcRendererEvent, state: AchievementSnapshot) => listener(state)
    ipcRenderer.on('achievements:changed', receive)
    return () => { ipcRenderer.removeListener('achievements:changed', receive) }
  },
  getReadingHistory: () => ipcRenderer.invoke('reading:history'),
  setReadingGoal: (year, books) => ipcRenderer.invoke('reading:goal', year, books),
  showReadingPages: (id, pages, info) => ipcRenderer.invoke('reading:pages', id, pages, info),
  getUpdateStatus: () => ipcRenderer.invoke('updates:status'),
  onUpdateStatus: listener => {
    const receive = (_event: Electron.IpcRendererEvent, state: UpdateStatus) => listener(state)
    ipcRenderer.on('updates:changed', receive)
    return () => { ipcRenderer.removeListener('updates:changed', receive) }
  },
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  setAutomaticUpdates: enabled => ipcRenderer.invoke('updates:automatic', enabled),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  restoreBackup: () => ipcRenderer.invoke('library:restore'),
  exportCatalog: options => ipcRenderer.invoke('library:export-catalog', options),
  exportBackup: () => ipcRenderer.invoke('library:backup'),
  listCollections: () => ipcRenderer.invoke('library:collections'),
  saveCollection: (id, draft) => ipcRenderer.invoke('library:save-collection', id, draft),
  deleteCollection: id => ipcRenderer.invoke('library:delete-collection', id),
  setBookCollections: (id, collectionIds) => ipcRenderer.invoke('library:book-collections', id, collectionIds),
  deleteBook: id => ipcRenderer.invoke('library:delete-book', id),
  identicalCopies: () => ipcRenderer.invoke('library:copies'),
  listBooks: () => ipcRenderer.invoke('library:list'),
  importBooks: collectionId => ipcRenderer.invoke('library:import',collectionId),
  removeFromCollection: (id,bookIds) => ipcRenderer.invoke('library:remove-from-collection',id,bookIds),
  readComicPage: (id,page) => ipcRenderer.invoke('library:comic-page',id,page),
  readBook: id => ipcRenderer.invoke('library:read', id),
  pdfSize: id => ipcRenderer.invoke('library:pdf-size', id),
  readPdfRange: (id, begin, end) => ipcRenderer.invoke('library:pdf-range', id, begin, end),
  updateBook: (id, patch) => ipcRenderer.invoke('library:update', id, patch),
  readCover: id => ipcRenderer.invoke('library:cover', id),
  chooseCover: id => ipcRenderer.invoke('library:choose-cover', id),
  searchMetadata: query => ipcRenderer.invoke('metadata:search', query),
  metadataDetails: edition => ipcRenderer.invoke('metadata:details', edition),
  completeMetadata: id => ipcRenderer.invoke('metadata:complete', id),
  applyMetadata: (id, metadata, cover, force) => ipcRenderer.invoke('library:metadata', id, metadata, cover, force),
  ...(process.platform === 'win32' && {
    renderVoice: (text: string, name: string, lang: string) => ipcRenderer.invoke('reader:voice', text, name, lang),
    cancelVoice: () => ipcRenderer.invoke('reader:stop-voice')
  }),
  defineWord: word => ipcRenderer.invoke('reader:define', word),
  openDictionarySource: word => ipcRenderer.invoke('reader:source', word),
  setFullScreen: on => ipcRenderer.invoke('reader:fullscreen', on)
}
contextBridge.exposeInMainWorld('bookshelf', api)
