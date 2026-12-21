import { FolderInbox } from './folders'
import { exportOptions } from './catalogExport'
import { localDay } from './readingStats'
import { importFormats, type FolderCommand, type OrganizeCommand } from './types'
import { app, shell, BrowserWindow, dialog, ipcMain, session, Menu, nativeImage } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Library } from './library'
import { WindowsSpeech } from './windowsSpeech'
import { Dictionary } from './dictionary'
import { OpenLibrary } from './openLibrary'
import { registerReading } from './readingIpc'
import { registerUpdates } from './updateIpc'
import type { ExportOptions, CollectionDraft, ExtractedMetadata } from './types'

const devUrl = !app.isPackaged && process.env.VITE_DEV_SERVER_URL === 'http://127.0.0.1:5173' ? process.env.VITE_DEV_SERVER_URL : undefined
const rendererUrl = new URL(devUrl || pathToFileURL(join(__dirname, '../dist/index.html')).href).href
let mainWindow: BrowserWindow | null = null

function assertRenderer(event: IpcMainInvokeEvent) {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || event.senderFrame.url !== rendererUrl) {
    throw new Error('Origen IPC no autorizado')
  }
}

function createWindow(trackReading: (win: BrowserWindow) => void) {
  const win = new BrowserWindow({
    width: 1440, height: 960, minWidth: 800, minHeight: 620,
    backgroundColor: '#10141c', title: 'BookShelf', autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, webviewTag: false, allowRunningInsecureContent: false
    }
  })
  mainWindow = win
  trackReading(win)
  if (process.platform !== 'darwin') win.setMenuBarVisibility(false)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => { if (url !== rendererUrl) event.preventDefault() })
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  win.webContents.on('will-redirect', event => event.preventDefault())
  win.on('closed', () => { if (mainWindow === win) mainWindow = null })
  void win.loadURL(rendererUrl)
}

async function start() {
  const library = new Library(join(app.getPath('userData'), 'library'), state => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('achievements:changed', state)
  })
  await library.init()
  const folders=new FolderInbox(app.getPath('userData'),library)
  ipcMain.handle('organizer:folders',async(event,command:FolderCommand)=>{
    assertRenderer(event)
    if(command.type!=='choose')return folders.run(command)
    const result=await dialog.showOpenDialog(mainWindow!,{properties:['openDirectory'],title:'Detectar libros en esta carpeta'})
    return folders.run(command,result.canceled?undefined:result.filePaths[0])
  })
  ipcMain.handle('organizer:change',async(event,command?:OrganizeCommand)=>{
    assertRenderer(event)
    if(command?.type==='purge'){
      const choice=await dialog.showMessageBox(mainWindow!,{type:'warning',buttons:['Cancelar','Eliminar definitivamente'],
        defaultId:0,cancelId:0,message:'¿Eliminar definitivamente este libro de la papelera?',
        detail:'Se borrarán la copia de BookShelf, sus anotaciones y su progreso. El archivo original se conservará.'})
      if(choice.response!==1)return library.organize()
    }
    return library.organize(command)
  })
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }
    ]))
  } else {
    Menu.setApplicationMenu(null)
  }
  // Books are untrusted local documents. Prevent remote HTTP(S) requests from
  // their contents; only the Vite development origin is allowed in development.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    const allowed = !!devUrl && new URL(details.url).origin === new URL(devUrl).origin
    callback({ cancel: !allowed })
  })
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.on('will-download', event => event.preventDefault())
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  ipcMain.handle('app:version', event => { assertRenderer(event); return app.getVersion() })
  ipcMain.handle('library:restore', async event => {
    assertRenderer(event)
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openDirectory'] })
    if (result.canceled) return null
    const confirmation = await dialog.showMessageBox(mainWindow!, { type:'warning', buttons:['Cancelar','Restaurar'], defaultId:0, cancelId:0, message:'¿Reemplazar la biblioteca actual?', detail:'Se conservará la biblioteca anterior en una carpeta independiente.' })
    if (confirmation.response !== 1) return null
    return library.restoreBackup(result.filePaths[0])
  })
  ipcMain.handle('library:export-catalog', async (event, input: ExportOptions) => {
    assertRenderer(event)
    const options = exportOptions(input)
    const result = await dialog.showSaveDialog(mainWindow!, {
      title:'Exportar biblioteca', defaultPath:'BookShelf-' + localDay() + '.' + options.format,
      filters:[{name:options.format.toUpperCase(), extensions:[options.format]}],
      properties:['showOverwriteConfirmation','createDirectory'],
    })
    if (result.canceled || !result.filePath) return null
    return library.exportCatalog(result.filePath,options)
  })
  ipcMain.handle('library:backup', async event => {
    assertRenderer(event)
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openDirectory', 'createDirectory'] })
    return result.canceled ? null : library.exportBackup(result.filePaths[0])
  })
  ipcMain.handle('library:collections', event => { assertRenderer(event); return library.listCollections() })
  ipcMain.handle('library:save-collection', (event, id: string | null, draft: CollectionDraft) => { assertRenderer(event); return library.saveCollection(id, draft) })
  ipcMain.handle('library:delete-collection', (event, id: string) => { assertRenderer(event); return library.deleteCollection(id) })
  ipcMain.handle('library:book-collections', (event, id: string, collectionIds: string[]) => { assertRenderer(event); return library.setBookCollections(id, collectionIds) })
  ipcMain.handle('library:delete-book', (event, id: string) => { assertRenderer(event); return library.deleteBook(id) })
  ipcMain.handle('library:list', event => { assertRenderer(event); return library.list() })
  ipcMain.handle('profile:get', event => { assertRenderer(event); return library.getProfile() })
  ipcMain.handle('profile:save', (event, profile) => { assertRenderer(event); return library.saveProfile(profile) })
  ipcMain.handle('achievements:get', event => { assertRenderer(event); return library.getAchievements() })
  ipcMain.handle('library:copies', event => { assertRenderer(event); return library.identicalCopies() })
  ipcMain.handle('library:import', async (event,collectionId?:string) => {
    assertRenderer(event)
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Libros electrónicos', extensions: importFormats }]
    })
    return result.canceled ? { books: library.list(), collections: library.listCollections(), errors: [], duplicates: [] } : library.import(result.filePaths, collectionId)
  })
  ipcMain.handle('library:remove-from-collection',(event,id:string,bookIds:string[])=>{assertRenderer(event);return library.removeFromCollection(id,bookIds)})
  ipcMain.handle('library:comic-page',(event,id:string,page:number)=>{assertRenderer(event);return library.readComicPage(id,page)})
  ipcMain.handle('library:read', (event, id: string) => { assertRenderer(event); return library.read(id) })
  ipcMain.handle('library:pdf-size', (event, id: string) => { assertRenderer(event); return library.pdfSize(id) })
  ipcMain.handle('library:pdf-range', (event, id: string, begin: number, end: number) => { assertRenderer(event); return library.readPdfRange(id, begin, end) })
  ipcMain.handle('library:cover', (event, id: string) => { assertRenderer(event); return library.readCover(id) })
  ipcMain.handle('library:choose-cover', async (event, id: string) => {
    assertRenderer(event)
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openFile'], filters: [{name:'Imágenes',extensions:['jpg','jpeg','png','webp']}] })
    return result.canceled ? library.list().find(b=>b.id===id) : library.customCover(id, result.filePaths[0])
  })
  const source = new OpenLibrary()
  ipcMain.handle('metadata:search', (event, query) => { assertRenderer(event); return source.search(query) })
  ipcMain.handle('metadata:details', (event, edition) => { assertRenderer(event); return source.details(edition) })
  ipcMain.handle('metadata:complete', async (event, id) => {
    assertRenderer(event)
    const snapshot = library.metadataSnapshot(id)
    const result = await source.automatic(snapshot)
    if (!result) return null
    if (result.cover) {
      // Preserve a sharper, embedded cover. PDF previews are just the first page.
      const size = nativeImage.createFromBuffer(Buffer.from(result.cover)).getSize()
      if (!size.width || !size.height) delete result.cover
      else if (snapshot.coverSource && snapshot.format !== 'pdf') {
        const previous = await library.readCover(id)
        if (previous) {
          const old = nativeImage.createFromDataURL(previous).getSize()
          if (old.width * old.height >= size.width * size.height) delete result.cover
        }
      }
    }
    return library.applyOnlineMetadata(snapshot, result)
  })
  ipcMain.handle('library:metadata', (event, id: string, metadata: ExtractedMetadata, cover: ArrayBuffer | null, force?: boolean) => { assertRenderer(event); return library.applyMetadata(id,metadata,cover,force===true) })
  const speech = new WindowsSpeech(join(app.isPackaged ? process.resourcesPath : __dirname, 'BookShelfSpeech.exe'))
  ipcMain.handle('reader:voice', (event, text, name, lang) => {
    assertRenderer(event)
    return speech.render(text, name, lang)
  })
  ipcMain.handle('reader:stop-voice', event => { assertRenderer(event); speech.cancel() })
  app.on('browser-window-created', (_event, win) => win.once('closed', () => {if (!mainWindow || mainWindow===win) speech.cancel()}))
  const dictionary = new Dictionary()
  ipcMain.handle('reader:define', (event, word) => { assertRenderer(event); return dictionary.lookup(word) })
  ipcMain.handle('reader:source', async (event, word) => {
    assertRenderer(event)
    await shell.openExternal(dictionary.source(word))
  })
  ipcMain.handle('reader:fullscreen', (event, on: boolean) => { assertRenderer(event); mainWindow!.setFullScreen(on===true) })
  await registerUpdates(library, () => mainWindow, assertRenderer)
  const trackReading = registerReading(library, assertRenderer, rendererUrl)
  createWindow(trackReading)
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(trackReading) })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus() } })
  app.whenReady().then(start).catch(error => {
  dialog.showErrorBox('No se pudo iniciar BookShelf', error instanceof Error ? error.message : String(error))
    app.quit()
  })
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
