import { contextBridge } from 'electron'

// A deliberately small, isolated bridge. Filesystem and database operations will be
// exposed here through validated IPC handlers in the next milestone.
contextBridge.exposeInMainWorld('bookshelf', {
  platform: process.platform,
  version: '0.1.0'
})