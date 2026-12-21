import { emptyProfile, lifetime, parseProfile, type Profile } from './profile'
import { validVolume, validNumber, seriesKey } from './series'
import { convert } from './convert'
import { convertible, type OrganizeCommand } from './types'
import { parseOrganizer, emptyOrganizer } from './organizer'
import { combinePace, validPace, type Pace } from './pace'
import { addActivity, changeLearning, emptyLearning, parseLearning, unlinkBook, type LearningCommand, type StudyDay } from './learning'
import { catalogExport, exportOptions } from './catalogExport'
import { parseSmart, resolveCollections } from './collections'
import { measureAchievements, parseUnlocks, type AchievementSnapshot } from './achievements'
import { FileIndex } from './duplicates'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { basename, extname, join, relative, isAbsolute, sep, dirname } from 'node:path'
import { cp, copyFile, lstat, realpath, mkdir, open, readFile, rename, stat, unlink, writeFile, rm } from 'node:fs/promises'
import type { ExportOptions, Annotation, Book, BookPatch, BookQuote, ReadingJournal, Collection, CollectionDraft, ComicPage, DeleteBookResult, ExtractedMetadata, Format, ImportResult, Location, MarkLocation } from './types'
import { formats, isComic, journalLimits, emptyJournal, isBookRating } from './types'
import { detectGenres, genreCatalog, reuseGenreNames } from './genres'
import { editMetadata, fillMetadata, findISBN, sanitizeMetadata } from './metadata'
import type { MetadataResult } from './types'
import { comicImageMime, extractComic, isRar, MAX_COMIC_BYTES, MAX_COMIC_PAGE_BYTES } from './comic'
import { emptyHistory, localDay, parseHistory, validDay, validGoal, validPage, type ReadingDay, type ReadingHistory } from './readingStats'

const MAX_EPUB_BYTES = 100 * 1024 * 1024
const MAX_PDF_BYTES = 1024 * 1024 * 1024
const MAX_RANGE_BYTES = 4 * 1024 * 1024
const limitFor = (format: Format) => format === 'pdf' ? MAX_PDF_BYTES : isComic(format) ? MAX_COMIC_BYTES : MAX_EPUB_BYTES
const statuses = ['Pendiente', 'En lectura', 'Leído']
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id)

export class Library {
  private organizer=emptyOrganizer()
  private files = new FileIndex()
  private books: Book[] = []
  private collections: Collection[] = []
  private readMs = 0
  private reading = emptyHistory()
  private learning = emptyLearning()
  private achievements = measureAchievements([], this.reading)
  private pending: Promise<unknown> = Promise.resolve()
  private readonly root: string
  constructor(root: string, private readonly onAchievements?: (state: AchievementSnapshot) => void) { this.root = root }
  private get catalog() { return join(this.root, 'catalog.json') }
  private file(book: Book) { return join(this.root, 'books', book.id + '.' + book.format) }
  private comicDirectory(book:Book){ return join(this.root,'comics',book.id) }
  async init() {
    await this.loadCatalog()
    await this.indexBooks()
  }
  private async indexBooks() {
    await this.files.scan(this.books, book => this.file(book))
    this.achievements = measureAchievements(this.books, this.reading, this.achievements.unlocked, b => this.files.identity(b), true)
    this.achievements.xp = Math.floor(this.readMs / 60000)
  }
  private async loadCatalog() {
    await mkdir(join(this.root, 'books'), { recursive: true })
    await mkdir(join(this.root, 'covers'), { recursive: true })
    await mkdir(join(this.root, 'comics'), { recursive: true })
    try {
      const data: unknown = JSON.parse(await readFile(this.catalog, 'utf8'))
      // Read the original array format as well as the new atomic catalog snapshot.
      const state = Array.isArray(data) ? { books: data, collections: [] } : data as { version?: number; readMs?: unknown; organizer?:unknown; books?: unknown; collections?: unknown; reading?: unknown; learning?: unknown; achievements?: unknown }
      if (!state || (!Array.isArray(data) && state.version !== 2) || !Array.isArray(state.books) || state.books.some(b => !b || !validId(b.id) || !formats.includes(b.format)) || !Array.isArray(state.collections)) {
        throw new Error('El catálogo no es válido')
      }
      this.organizer=parseOrganizer(state.organizer)
      const all=[...state.books,...this.organizer.trash.map(entry=>entry.book)]
      if(new Set(all.map(b=>b.id.toLowerCase())).size!==all.length || all.some(b=>!formats.includes(b.format)||
        (b.sourceFormat!==undefined&&(!convertible.includes(b.sourceFormat)||b.format!=='epub'))||
        (b.volume!=null&&!validVolume(b.volume))||(b.embeddedVolume!==undefined&&!validVolume(b.embeddedVolume)))){
        throw new Error('Datos de libro no válidos.')
      }
      const known = new Set(state.books.map(b => b.id))
      if (state.collections.some(c => !c || !validId(c.id) || typeof c.name !== 'string' || !c.name.trim() || !Array.isArray(c.bookIds) || c.bookIds.some((id: unknown) => !validId(id)))) {
        throw new Error('Las colecciones del catálogo no son válidas')
      }
      if (all.some(b => b.finishedOn !== undefined && (!validDay(b.finishedOn) || b.status !== 'Leído'))) {
        throw new Error('Fecha de finalización no válida.')
      }
      for (const book of all) {
        sanitizeMetadata(book)
        if (book.previousReads !== undefined && (!Array.isArray(book.previousReads) || book.previousReads.length>10000 ||
          book.previousReads.some((day:unknown)=>day!==null && !validDay(day)))) throw new Error('Historial de relecturas no válido.')
        if (!validPace(book.pace)) delete book.pace
        if (book.studyLocation !== undefined && !validPosition(book.studyLocation,book)) {
          throw new Error('La posición de estudio no es válida.')
        }
        if (book.lastReadAt === undefined) continue
        if (!Number.isSafeInteger(book.lastReadAt) || book.lastReadAt < 1 || isNaN(new Date(book.lastReadAt).getTime())) {
          delete book.lastReadAt
        }
      }
      const names = genreCatalog(state.books)
      for (const book of state.books) reuseGenreNames(book, names)
      this.reading = parseHistory(state.reading, state.books)
      this.readMs = lifetime(state.readMs, this.reading, this.organizer)
      this.learning = parseLearning(state.learning, state.books)
      this.books = state.books as Book[]
      this.achievements.unlocked = parseUnlocks(state.achievements)
      this.collections = (state.collections as Collection[]).map(c => c.smart !== undefined
        ? {id:c.id, name:c.name, bookIds:[], smart:parseSmart(c.smart)}
        : {id:c.id, name:c.name, bookIds:[...new Set(c.bookIds)].filter(id => known.has(id))})
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  exportCatalog(path: string, input: ExportOptions): Promise<string> {
    return this.queue(async () => {
      const options = exportOptions(input)
      if (extname(path).toLowerCase() !== '.' + options.format) throw new Error('Guarda el archivo con la extensión .' + options.format)
      const parent = await realpath(dirname(path))
      const rel = relative(await realpath(this.root), parent)
      if (!rel || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))) {
        throw new Error('Guarda el archivo fuera de la biblioteca de BookShelf.')
      }
      const data = catalogExport(this.books, this.listCollections(), this.reading, this.achievements.unlocked, options)
      const destination = join(parent, basename(path))
      const temp = join(parent, '.bookshelf-' + randomUUID() + '.tmp')
      try {
        await writeFile(temp, data, {encoding:'utf8', flag:'wx', mode:0o600})
        await rename(temp, destination)
        return destination
      } finally { await unlink(temp).catch(()=>{}) }
    })
  }
  // Keep the images out of catalog writes on each reader heartbeat.
  private async readProfile(folder: string) {
    const path = join(folder, 'profile.json')
    let info
    try { info = await lstat(path) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyProfile()
      throw error
    }
    if (!info.isFile() || info.size > 3300000) throw new Error('Archivo de perfil no válido.')
    return parseProfile(JSON.parse(await readFile(path, 'utf8')))
  }
  getProfile() { return this.queue(() => this.readProfile(this.root)) }
  saveProfile(input: Profile) {
    return this.queue(async () => {
      const profile = parseProfile(input)
      if (profile.featured.some(id => !this.achievements.unlocked[id])) throw new Error('Logro pendiente.')
      const temp = join(this.root, randomUUID()+'.tmp')
      try {
        await writeFile(temp, JSON.stringify(profile), {flag:'wx', mode:0o600})
        await rename(temp, join(this.root, 'profile.json'))
      } finally { await unlink(temp).catch(() => {}) }
      return profile
    })
  }
  private async copyProfile(source: string, destination: string) {
    const profile = await this.readProfile(source)
    await writeFile(join(destination,'profile.json'), JSON.stringify(profile), {flag:'wx', mode:0o600})
  }
  exportBackup(parent: string): Promise<string> {
    return this.queue(async () => {
      const rel = relative(this.root, parent)
      if (!rel || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))) throw new Error('Elige una carpeta fuera de la biblioteca.')
      const destination = join(parent, 'BookShelf-backup-' + randomUUID())
      await mkdir(destination, { mode: 0o700 })
      try {
        for (const name of ['books', 'covers', 'comics']) {
          await cp(join(this.root, name), join(destination, name), { recursive: true, errorOnExist: true, force: false, filter: async source => !(await import('node:fs/promises').then(fs => fs.lstat(source))).isSymbolicLink() })
        }
        await this.copyProfile(this.root, destination)
        await writeFile(join(destination, 'catalog.json'), this.serialize(), {flag: 'wx', mode: 0o600})
        return destination
      } catch (error) {
        await rm(destination, {recursive: true, force: true}).catch(() => {})
        throw error
      }
    })
  }
  restoreBackup(source: string): Promise<string> {
    return this.queue(async () => {
      const actual = await realpath(source)
      const root = await realpath(this.root)
      const inside = (a: string, b: string) => { const r = relative(a,b); return !r || (!isAbsolute(r) && r !== '..' && !r.startsWith('..'+sep)) }
      if (inside(root,actual) || inside(actual,root)) throw new Error('Selecciona una copia externa a la biblioteca actual.')
      const staging = join(dirname(root), 'library-restore-' + randomUUID())
      const previous = join(dirname(root), 'library-before-restore-' + randomUUID())
      const regular = async (path: string, directory = false) => {
        const info = await lstat(path)
        if (info.isSymbolicLink() || !(directory ? info.isDirectory() : info.isFile())) throw new Error('La copia contiene archivos o enlaces no válidos.')
        return info
      }
      await mkdir(staging)
      try {
        const catalog = join(actual,'catalog.json')
        if ((await regular(catalog)).size > 32*1024*1024) throw new Error('Catálogo demasiado grande.')
        await copyFile(catalog,join(staging,'catalog.json'),constants.COPYFILE_EXCL)
        const candidate = new Library(staging)
        await this.copyProfile(actual, staging)
        await candidate.loadCatalog()
        const ids = new Set<string>()
        for (const book of [...candidate.books,...candidate.organizer.trash.map(entry=>entry.book)]) {
          if (ids.has(book.id) || typeof book.title !== 'string' || typeof book.author !== 'string' || typeof book.genre !== 'string' || !statuses.includes(book.status) || typeof book.favorite !== 'boolean' || !Number.isFinite(book.progress) || book.progress < 0 || book.progress > 100) throw new Error('Datos de libro no válidos.')
          ids.add(book.id)
          const name = book.id+'.'+book.format
          await regular(join(actual,'books'),true)
          const input = join(actual,'books',name)
          const size = (await regular(input)).size
          if (!size || size > limitFor(book.format)) throw new Error('Tamaño de libro no válido.')
          await copyFile(input,candidate.file(book),constants.COPYFILE_EXCL)
          await regular(join(actual,'covers'),true)
          const cover = join(actual,'covers',book.id+'.cover')
          try {
            if ((await regular(cover)).size > 20*1024*1024) throw new Error('Portada demasiado grande.')
            await copyFile(cover,candidate.coverFile(book),constants.COPYFILE_EXCL)
          } catch(error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
          if (isComic(book.format)) {
            book.comicPages = await extractComic(candidate.file(book),candidate.comicDirectory(book))
          }
        }
        await candidate.indexBooks()
        await writeFile(candidate.catalog,candidate.serialize())
        await rename(root,previous)
        try { await rename(staging,root) }
        catch(error) { await rename(previous,root); throw error }
        this.organizer = candidate.organizer
        this.books = candidate.books
        this.files = candidate.files
        this.collections = candidate.collections
        this.readMs = candidate.readMs
        this.reading = candidate.reading
        this.learning = candidate.learning
        this.achievements = candidate.achievements
        return previous
      } finally { await rm(staging,{recursive:true,force:true}).catch(()=>{}) }
    })
  }
  getAchievements() { return structuredClone(this.achievements) }
  identicalCopies() { return this.files.copies(this.books) }
  list(): Book[] { return this.books.map(b => ({ ...b })) }
  private find(id: unknown): Book {
    if (!validId(id)) throw new Error('Identificador de libro no válido')
    const book = this.books.find(b => b.id === id)
    if (!book) throw new Error('El libro no está en la biblioteca')
    return book
  }
  async waitForWrites() {
    await this.pending
  }
  private queue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task)
    this.pending = next.catch(() => {})
    return next
  }
  private serialize(books = this.books, collections = this.collections, reading = this.reading, achievements = this.achievements.unlocked, learning = this.learning, organizer = this.organizer, readMs = this.readMs) {
    return JSON.stringify({ version: 2, readMs, books, collections, reading, achievements, learning, organizer })
  }
  private async save(next: Book[], collections = this.collections, reading = this.reading, learning = this.learning, organizer = this.organizer, readMs = this.readMs) {
    const state = measureAchievements(next, reading, this.achievements.unlocked, b => this.files.identity(b))
    state.xp = Math.floor(readMs / 60000)
    const temporary = this.catalog + '.' + randomUUID() + '.tmp'
    try {
      const json = this.serialize(next, collections, reading, state.unlocked, learning, organizer, readMs)
      if (Buffer.byteLength(json) > 32*1024*1024) throw new Error('El catálogo supera el tamaño admitido en las copias de seguridad.')
      await writeFile(temporary, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
      // Preserve the last committed catalog before replacing it.
      const backup = this.catalog + '.previous'
      const backupTemp = backup + '.' + randomUUID() + '.tmp'
      try {
        try {
          await copyFile(this.catalog, backupTemp, constants.COPYFILE_EXCL)
          await rename(backupTemp, backup)
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        }
      } finally { await unlink(backupTemp).catch(() => {}) }
      await rename(temporary, this.catalog)
    } finally { await unlink(temporary).catch(() => {}) }
    this.readMs = readMs
    this.organizer=organizer
    this.books = next
    this.collections = collections
    this.reading = reading
    this.learning = learning
    if (JSON.stringify(this.achievements) !== JSON.stringify(state)) {
      this.achievements = state
      // An unavailable window must never roll back an already committed import.
      try { this.onAchievements?.(this.getAchievements()) } catch { /* window closed */ }
    }
  }
  async getLearning() {
    await this.waitForWrites()
    return structuredClone(this.learning)
  }
  changeLearning(command: LearningCommand) {
    return this.queue(async () => {
      const next = changeLearning(this.learning, this.books, command)
      await this.save(this.books, this.collections, this.reading, next)
      return structuredClone(next)
    })
  }
  recordStudy(day:string, delta:Partial<StudyDay>) {
    return this.queue(() => this.save(this.books, this.collections, this.reading, addActivity(this.learning, day, delta)))
  }
  async getReadingHistory(): Promise<ReadingHistory> {
    await this.waitForWrites()
    return structuredClone(this.reading)
  }
  setReadingGoal(year: number, books: number | null): Promise<ReadingHistory> {
    return this.queue(async () => {
      if (!validGoal(year, books === null ? 1 : books) || year > new Date().getFullYear()) {
        throw new Error('Indica un objetivo de 1 a 9999 libros para un año válido.')
      }
      const goals = { ...this.reading.goals }
      if (books === null) delete goals[year]
      else goals[year] = books
      await this.save(this.books, this.collections, { ...this.reading, goals })
      return structuredClone(this.reading)
    })
  }
  validatePages(id: string, pages: string[]) {
    const book = this.find(id)
    if (!Array.isArray(pages) || pages.length > 2 || pages.some(key => !validPage(key, book))) {
      throw new Error('Páginas de lectura no válidas.')
    }
  }
  recordReading(id: string, day: string, entry: ReadingDay): Promise<void> {
    return this.queue(async () => {
      this.validatePages(id, entry.pages)
      if (!validDay(day) || !Number.isSafeInteger(entry.ms) || entry.ms <= 0 || entry.ms > 300000) {
        throw new Error('Intervalo de lectura no válido.')
      }
      const days = this.reading.byBook[id] ?? {}
      const previous = days[day] ?? { ms: 0, pages: [] }
      const ms = Math.min(26 * 3600000, previous.ms + entry.ms)
      const pages = [...new Set([...previous.pages, ...entry.pages])]
      const byBook = { ...this.reading.byBook, [id]: { ...days, [day]: { ms, pages } } }
      const credited = day <= localDay() ? ms - previous.ms : 0
      await this.save(this.books, this.collections, { ...this.reading, byBook }, this.learning,
        this.organizer, this.readMs + credited)
    })
  }
  listCollections(): Collection[] {
    return structuredClone(resolveCollections(this.collections, this.books))
  }
  private findCollection(id: unknown): Collection {
    const collection = this.collections.find(c => c.id === id)
    if (!validId(id) || !collection) throw new Error('La colección no existe')
    return collection
  }
  saveCollection(id: string | null, draft: CollectionDraft): Promise<Collection[]> {
    return this.queue(async () => {
      if (id !== null && !!this.findCollection(id).smart !== (draft?.smart !== undefined)) {
        throw new Error('No se puede cambiar el tipo de una colección existente.')
      }
      const name = typeof draft?.name === 'string' ? draft.name.trim() : ''
      if (!name || name.length > 80) throw new Error('Escribe un nombre de entre 1 y 80 caracteres.')
      if (this.collections.some(c => c.id !== id && c.name.normalize('NFC').toLocaleLowerCase('es') === name.normalize('NFC').toLocaleLowerCase('es'))) {
        throw new Error('Ya existe una colección con ese nombre.')
      }
      if (!Array.isArray(draft.bookIds)) throw new Error('La selección de libros no es válida.')
      const known = new Set(this.books.map(b => b.id))
      if (draft.bookIds.some(bookId => !validId(bookId) || !known.has(bookId))) throw new Error('Hay libros que ya no están en la biblioteca.')
      const collection: Collection = { id: id ?? randomUUID(), name, bookIds: [...new Set(draft.bookIds)] }
      if (draft.smart !== undefined) {
        collection.smart = parseSmart(draft.smart)
        collection.bookIds = []
      }
      await this.save(this.books, id === null ? [...this.collections, collection] : this.collections.map(c => c.id === id ? collection : c))
      return this.listCollections()
    })
  }
  deleteCollection(id: string): Promise<Collection[]> {
    return this.queue(async () => {
      this.findCollection(id)
      await this.save(this.books, this.collections.filter(c => c.id !== id))
      return this.listCollections()
    })
  }
  setBookCollections(id: string, collectionIds: string[]): Promise<Collection[]> {
    return this.queue(async () => {
      this.find(id)
      if (!Array.isArray(collectionIds)) throw new Error('La selección de colecciones no es válida.')
      const selected = new Set(collectionIds)
      for (const collectionId of selected) {
        if (this.findCollection(collectionId).smart) throw new Error('Las colecciones inteligentes solo se modifican mediante filtros.')
      }
      await this.save(this.books, this.collections.map(c => c.smart ? c : ({
        ...c, bookIds: selected.has(c.id) ? [...new Set([...c.bookIds, id])] : c.bookIds.filter(bookId => bookId !== id)
      })))
      return this.listCollections()
    })
  }
  removeFromCollection(id: string, bookIds:string[]): Promise<Collection[]> {
    return this.queue(async()=>{
      const collection=this.findCollection(id)
      if (collection.smart) throw new Error('Edita los filtros para cambiar esta colección inteligente.')
      if(!Array.isArray(bookIds))throw new Error('La selección de libros no es válida.')
      const selected=new Set(bookIds)
      for(const bookId of selected)this.find(bookId)
      await this.save(this.books,this.collections.map(c=>c.id===collection.id?{...c,bookIds:c.bookIds.filter(bookId=>!selected.has(bookId))}:c))
      return this.listCollections()
    })
  }
  private async eraseFiles(book:Book) {
      const warnings: string[] = []
      for (const [file, description] of [[this.file(book), 'la copia local del libro'], [this.coverFile(book), 'la portada'], [this.coverFile(book) + '.tmp', 'la portada temporal']]) {
        try { await unlink(file) } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') warnings.push('No se pudo borrar ' + description + ' del disco. El libro ya no está en la biblioteca.')
        }
      }
      if(isComic(book.format))try{await rm(this.comicDirectory(book),{recursive:true,force:true})}catch{warnings.push('No se pudieron borrar todas las páginas del cómic del disco.')}
      return warnings
  }
  deleteBook(id: string): Promise<DeleteBookResult> {
    return this.queue(async () => {
      const book = this.find(id)
      const byBook = { ...this.reading.byBook }
      const entry={
        book,removedAt:Date.now(),days:byBook[id],
        groups:this.collections.filter(c=>!c.smart&&c.bookIds.includes(id)).map(c=>c.id),
        links:this.learning.materials.filter(m=>m.bookId===id).map(m=>({id:m.id,source:m.kind==='card'?m.sourceId:''}))
      }
      delete byBook[id]
      const organizer={...this.organizer,trash:[entry,...this.organizer.trash]}
      await this.save(this.books.filter(b => b.id !== id),
        this.collections.map(c => ({ ...c, bookIds: c.bookIds.filter(bookId => bookId !== id) })),
        { ...this.reading, byBook }, unlinkBook(this.learning, id),organizer)
      this.files.remove(id)
      return { books: this.list(), collections: this.listCollections(), warnings:[] }
    })
  }
  organize(command?:OrganizeCommand) {
    return this.queue(async()=>{
      let warnings:string[]=[]
      const next={...this.organizer}
      if(command?.type==='restore'||command?.type==='purge'){
        const entry=next.trash.find(t=>t.book.id===command.id)
        if(!entry)throw new Error('El libro ya no está en la papelera.')
        const {book,days,groups,links}=entry
        next.trash=next.trash.filter(t=>t!==entry)
        if(command.type==='purge'){
          await this.save(this.books,this.collections,this.reading,this.learning,next)
          warnings=await this.eraseFiles(book)
        }else{
          const info=await lstat(this.file(book))
          if(!info.isFile()||!info.size)throw new Error('No se encuentra la copia local.')
          const collections=this.collections.map(c=>!c.smart&&groups.includes(c.id)?{...c,bookIds:[...c.bookIds,book.id]}:c)
          const reading=days?{...this.reading,byBook:{...this.reading.byBook,[book.id]:days}}:this.reading
          const sources=new Map(links.map(l=>[l.id,l.source]))
          const learning={...this.learning,materials:this.learning.materials.map(m=>{
            if(m.bookId||!sources.has(m.id))return m
            return m.kind==='card'?{...m,bookId:book.id,sourceId:sources.get(m.id)!}:{...m,bookId:book.id}
          })}
          await this.save([book,...this.books],collections,reading,learning,next)
          await this.indexBooks()
        }
      }else if(command){
        if(command.type==='wish'){
          const {title,author}=command
          if(typeof title!=='string'||!title.trim()||title.length>300||typeof author!=='string'||author.length>300)throw new Error('Revisa el título y el autor.')
          if(next.wishes.some(w=>seriesKey(w.title)===seriesKey(title)&&seriesKey(w.author)===seriesKey(author)))throw new Error('Este libro ya está en tu lista.')
          next.wishes=[{id:randomUUID(),title:title.trim(),author:author.trim()},...next.wishes]
        }else if(command.type==='forget'){
          next.wishes=next.wishes.filter(w=>w.id!==command.id)
        }else if(command.type==='total'){
          const {name,total}=command
          if(typeof name!=='string'||name.length>160||!seriesKey(name)||(total!==0&&!validNumber(total)))throw new Error('Indica un total entre 1 y 9999.')
          next.totals={...next.totals,[seriesKey(name)]:total}
          if(!total)delete next.totals[seriesKey(name)]
        }else throw new Error('Operación no válida.')
        await this.save(this.books,this.collections,this.reading,this.learning,next)
      }
      const {wishes,totals,trash}=this.organizer
      return structuredClone({wishes,totals,trash:trash.map(({book,removedAt})=>({book,removedAt})),warnings})
    })
  }
  import(paths: string[], collectionId?:string): Promise<ImportResult> {
    return this.queue(async () => {
      // Imports inside a smart collection join the library. Rules alone decide membership.
      const target = collectionId !== undefined && !this.findCollection(collectionId).smart ? collectionId : undefined
      const errors: string[] = []
      const duplicates: ImportResult['duplicates'] = []
      for (const path of paths) {
        const name = basename(path)
        let destination: string | undefined
        let converted: string | undefined
        let comicDir: string | undefined
        try {
          const extension=extname(name).slice(1).toLowerCase()
          const sourceFormat=convertible.find(f=>f===extension)
          const format = (sourceFormat?'epub':extension) as Format
          if (!formats.includes(format)) throw new Error('Formato no admitido')
          let input=path
          let info = await stat(path)
          if(sourceFormat){
            if(!info.isFile()||info.size>MAX_EPUB_BYTES)throw new Error('El archivo supera el límite de 100 MB o no es válido.')
            converted=join(this.root,'.convert-'+randomUUID()+'.tmp')
            await convert(path,sourceFormat,converted)
            input=converted
            info=await stat(input)
          }
          if (!info.isFile() || info.size === 0) throw new Error('El archivo está vacío o no es un archivo válido')
          if (info.size > limitFor(format)) throw new Error('El archivo supera el límite de '+(format === 'pdf' ? '1 GB para PDF' : isComic(format) ? '512 MB para cómics' : '100 MB para EPUB'))
          const handle = await open(input, 'r')
          const header = Buffer.alloc(1024)
          let bytesRead: number
          try { ({ bytesRead } = await handle.read(header, 0, header.length, 0)) } finally { await handle.close() }
          const prefix = header.subarray(0, bytesRead)
          if (format === 'pdf' ? !prefix.includes(Buffer.from('%PDF-')) : format === 'cbr' ? !isRar(prefix) : !(prefix[0] === 0x50 && prefix[1] === 0x4b)) {
            throw new Error('El contenido no coincide con la extensión')
          }
          const existing = await this.files.match(input, info.size, format, this.books, item => this.file(item))
          if (existing) {
            const collection = this.collections.find(item => item.id === target)
            const linked = !!collection && !collection.bookIds.includes(existing.id)
            if (collection && linked) {
              await this.save(this.books, this.collections.map(item => item.id === collection.id
                ? {...item, bookIds:[...item.bookIds, existing.id]} : item))
            }
            duplicates.push({name, bookId:existing.id, linked})
            continue
          }
          const book: Book = {
            id: randomUUID(), title: basename(name, extname(name)), originalTitle: basename(name, extname(name)), author: 'Autor desconocido',
            genre: isComic(format)?'Cómic y manga':'Sin categoría', format, status: 'Pendiente', progress: 0, favorite: false, addedAt: new Date().toISOString()
          }
          if(sourceFormat)book.sourceFormat=sourceFormat
          destination = this.file(book)
          await copyFile(input, destination, constants.COPYFILE_EXCL)
          const copied = await stat(destination)
          if (!copied.isFile() || !copied.size || copied.size > limitFor(format)) throw new Error('La copia supera el límite permitido')
          if(isComic(format)){comicDir=this.comicDirectory(book);book.comicPages=await extractComic(destination,comicDir)}
          const collections=target===undefined?this.collections:this.collections.map(c=>c.id===target?{...c,bookIds:[...c.bookIds,book.id]}:c)
          await this.save([book, ...this.books],collections)
          this.files.add(book, copied)
        } catch (error) {
          if (destination) await unlink(destination).catch(() => {})
          if (comicDir) await rm(comicDir,{recursive:true,force:true}).catch(()=>{})
          errors.push(name + ': ' + (error instanceof Error ? error.message : 'No se pudo importar'))
        } finally { if(converted)await unlink(converted).catch(()=>{}) }
      }
      return { books: this.list(), collections: this.listCollections(), errors, duplicates }
    })
  }
  async readComicPage(id:string,page:number):Promise<ComicPage>{
    const book=this.find(id)
    if(!isComic(book.format)||!Number.isSafeInteger(page)||page<1||page>(book.comicPages||0))throw new Error('La página del cómic no existe.')
    const path=join(this.comicDirectory(book),page+'.page')
    const info=await stat(path)
    if(!info.isFile()||!info.size||info.size>MAX_COMIC_PAGE_BYTES)throw new Error('La página del cómic no es válida.')
    const bytes=await readFile(path)
    const mime=comicImageMime(bytes)
    if(!mime||bytes.length>MAX_COMIC_PAGE_BYTES)throw new Error('Formato de imagen no compatible.')
    return {bytes:Uint8Array.from(bytes).buffer,mime}
  }
  async read(id: string): Promise<ArrayBuffer> {
    const book = this.find(id)
    if(isComic(book.format))throw new Error('El cómic debe abrirse página por página.')
    const path = this.file(book)
    const info = await stat(path)
    if (!info.isFile() || !info.size || info.size > MAX_EPUB_BYTES) throw new Error(book.format === 'pdf' ? 'Este PDF debe abrirse mediante lectura por bloques' : 'El EPUB supera el límite de 100 MB')
    return Uint8Array.from(await readFile(path)).buffer
  }
  // Large PDFs are read exclusively by ID and in bounded byte ranges.
  // Never send an entire hundreds-of-MB document over Electron IPC.
  async pdfSize(id: string): Promise<number> {
    const book = this.find(id)
    if (book.format !== 'pdf') throw new Error('El documento no es PDF')
    const info = await stat(this.file(book))
    if (!info.isFile() || !info.size || info.size > MAX_PDF_BYTES) throw new Error('PDF fuera del límite de 1 GB')
    return info.size
  }
  async readPdfRange(id: string, begin: number, end: number): Promise<ArrayBuffer> {
    if (!Number.isSafeInteger(begin) || !Number.isSafeInteger(end) || begin < 0 || end <= begin || end - begin > MAX_RANGE_BYTES) {
      throw new Error('Rango de lectura no válido')
    }
    const size = await this.pdfSize(id)
    if (end > size) throw new Error('Rango fuera del documento')
    const book = this.find(id)
    const handle = await open(this.file(book), 'r')
    const bytes = new Uint8Array(end - begin)
    try {
      let offset = 0
      while (offset < bytes.length) {
        const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, begin + offset)
        if (!bytesRead) throw new Error('Lectura incompleta del PDF')
        offset += bytesRead
      }
      return bytes.buffer
    } finally { await handle.close() }
  }
  private coverFile(book: Book) { return join(this.root, 'covers', book.id + '.cover') }
  private async writeCover(book: Book, bytes: Buffer, source: NonNullable<Book['coverSource']>) {
    if (bytes.length > 10 * 1024 * 1024 || !imageMime(bytes)) throw new Error('Elige una imagen JPG, PNG o WebP de hasta 10 MB.')
    const path = this.coverFile(book)
    await writeFile(path + '.tmp', bytes)
    await rename(path + '.tmp', path)
    book.coverSource = source
    book.coverVersion = (book.coverVersion || 0) + 1
  }
  async readCover(id: string): Promise<string | null> {
    const book = this.find(id)
    try {
      const info = await stat(this.coverFile(book))
      if (!info.isFile() || !info.size || info.size > 10 * 1024 * 1024) return null
      const bytes = await readFile(this.coverFile(book))
      const mime = imageMime(bytes)
      return mime && bytes.length <= 10 * 1024 * 1024 ? 'data:' + mime + ';base64,' + bytes.toString('base64') : null
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }
  customCover(id: string, path: string): Promise<Book> {
    return this.queue(async () => {
      const book = { ...this.find(id) }
      if ((await stat(path)).size > 10 * 1024 * 1024) throw new Error('La portada supera los 10 MB.')
      await this.writeCover(book, await readFile(path), 'custom')
      await this.save(this.books.map(b => b.id === id ? book : b))
      return { ...book }
    })
  }
  applyMetadata(id: string, metadata: ExtractedMetadata, cover: ArrayBuffer | null, force = false): Promise<Book> {
    return this.queue(async () => {
      const book = { ...this.find(id) }
      if (book.metadataScanned && !force) return book
      const title = typeof metadata?.title === 'string' ? metadata.title.trim().slice(0, 300) : ''
      const author = typeof metadata?.author === 'string' ? metadata.author.trim().slice(0, 300) : ''
      // Keep user-edited metadata. Existing titles resembling filenames can be improved.
      if (title && (force || (!book.manualMetadata?.includes('title') &&
        (book.title === book.originalTitle || (!book.originalTitle && /_/.test(book.title)))))) book.title = title
      if (author && (force || (!book.manualMetadata?.includes('author') && (!book.author || book.author === 'Autor desconocido')))) book.author = author
      const genres = detectGenres(Array.isArray(metadata?.subjects) ? metadata.subjects : [])
      const code = findISBN(metadata?.isbn, book.originalTitle)
      fillMetadata(book, { ...metadata, isbn: code }, genres, force)
      if (cover instanceof ArrayBuffer && cover.byteLength <= 10 * 1024 * 1024 && (book.coverSource !== 'custom' || force)) {
        const bytes = Buffer.from(cover)
        if (imageMime(bytes) && bytes.length <= 10 * 1024 * 1024) await this.writeCover(book, bytes, 'automatic')
      }
      if(metadata.embeddedVolume&&validVolume(metadata.embeddedVolume)){
        book.embeddedVolume={name:metadata.embeddedVolume.name.trim(),number:metadata.embeddedVolume.number}
      }
      book.metadataScanned = true
      await this.save(this.books.map(b => b.id === id ? book : b))
      return { ...book }
    })
  }
  metadataSnapshot(id: string): Book {
    return { ...this.find(id) }
  }
  // Resolve online requests outside the write queue. Merge into the newest book
  // so edits, reading progress and cover choices made during the lookup survive.
  applyOnlineMetadata(snapshot: Book, result: MetadataResult): Promise<Book | null> {
    return this.queue(async () => {
      const current = this.books.find(b => b.id === snapshot.id)
      if (!current || current.title !== snapshot.title || current.author !== snapshot.author ||
          current.isbn !== snapshot.isbn || current.openLibraryId !== snapshot.openLibraryId) return null
      const book = { ...current }
      if (!book.manualMetadata?.includes('title') && book.title === book.originalTitle && result.title) book.title = result.title
      if (!book.manualMetadata?.includes('author') && result.author && book.author === 'Autor desconocido') book.author = result.author
      const genres = result.genre ? [result.genre, ...(result.additionalGenres ?? [])] : []
      fillMetadata(book, result, genres)
      if (result.cover && book.coverSource !== 'custom' && book.coverVersion === snapshot.coverVersion) {
        await this.writeCover(book, Buffer.from(result.cover), 'openlibrary')
      }
      book.openLibraryId = result.edition
      await this.save(this.books.map(b => b.id === book.id ? book : b))
      return { ...book }
    })
  }
  update(id: string, patch: BookPatch, studying = false, sample?: Pace): Promise<Book> {
    return this.queue(async () => {
      const original = this.find(id)
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Datos no válidos')
      // A study session has a separate position and never finishes the leisure book.
      if (studying && patch.location) patch = {location:patch.location}
      const book = { ...original }
      if(patch.volume!==undefined){
        if(patch.volume==='auto')delete book.volume
        else if(patch.volume===null)book.volume=null
        else if(validVolume(patch.volume)){
          const {name,number,order}=patch.volume
          book.volume={name:name.trim(),number,order}
        }else throw new Error('Revisa la saga y el número de tomo.')
      }
      if (patch.readingAction !== undefined) {
        const action=patch.readingAction
        if (!action || Object.keys(patch).length!==1) throw new Error('Acción de lectura no válida.')
        const reads=[...(original.previousReads??[])]
        if (action.type==='restart' && !studying && original.status==='Leído') {
          reads.push(original.finishedOn??null)
          book.status='En lectura'
          book.progress=0
          delete book.finishedOn
          delete book.location
          book.lastReadAt=Date.now()
        } else if (action.type==='register' && validDay(action.date) && action.date<=localDay()) {
          reads.push(action.date)
        } else if (action.type==='remove' && Number.isSafeInteger(action.index) && action.index>=0 &&
          action.index<reads.length && reads[action.index]===action.date) {
          reads.splice(action.index,1)
        } else throw new Error('Comprueba la fecha y el estado de la lectura.')
        if (reads.length>10000) throw new Error('Se ha alcanzado el límite de lecturas de este título.')
        if (reads.length) book.previousReads=reads
        else delete book.previousReads
        await this.save(this.books.map(b => b.id===id?book:b))
        return {...book}
      }
      editMetadata(book, patch)
      if (patch.genre !== undefined || patch.additionalGenres !== undefined) reuseGenreNames(book, genreCatalog(this.books))
      if (typeof patch.favorite === 'boolean') book.favorite = patch.favorite
      if (typeof patch.progress === 'number' && Number.isFinite(patch.progress)) {
        book.progress = Math.max(0, Math.min(100, Math.round(patch.progress)))
      }
      // Reopening a finished book or turning back a page is not a manual reset.
      if (patch.status && statuses.includes(patch.status) && !(patch.location && original.status === 'Leído')) {
        book.status = patch.status
      }
      if (patch.finishedOn !== undefined && patch.finishedOn !== null) {
        if (book.status !== 'Leído' || !validDay(patch.finishedOn) || patch.finishedOn > localDay()) {
          throw new Error('Elige una fecha de finalización válida, hasta hoy.')
        }
        book.finishedOn = patch.finishedOn
      } else if (book.status !== 'Leído' || patch.finishedOn === null) {
        delete book.finishedOn
      } else if (original.status !== 'Leído') {
        book.finishedOn = localDay()
      }
      // A full journal edit and a quick quote capture are independent operations.
      // Merge quick captures into the latest catalog inside the serialized queue.
      if (patch.journal !== undefined && patch.appendQuote !== undefined) throw new Error('No se puede editar la ficha y añadir una frase a la vez.')
      if (patch.journal !== undefined) {
        const journal = validateJournal(patch.journal)
        if (journal.rating === null && journal.recommended === null && !journal.review && !journal.quotes.length) delete book.journal
        else book.journal = journal
      }
      if (patch.appendQuote !== undefined) {
        const quote = validateQuote(patch.appendQuote)
        const journal = book.journal || emptyJournal()
        if (!journal.quotes.some(item => item.id === quote.id)) {
          if (journal.quotes.length >= journalLimits.quotes) throw new Error('Has alcanzado el límite de frases de este libro.')
          book.journal = { ...journal, quotes: [...journal.quotes, quote] }
        }
      }
      if (Array.isArray(patch.annotations)) book.annotations = validateAnnotations(patch.annotations, book.format, book.comicPages)
      const position = patch.location as Location | undefined
      if (position && position.kind === book.format) {
        const key = studying ? 'studyLocation' : 'location'
        const saved = validPosition(position,book)
        if (saved) {
          book[key] = saved
          if (!studying) {
            book.lastReadAt = Date.now()
            if (sample && validPace(sample)) book.pace=combinePace(original.pace,sample)
          }
        }
      }
      if (patch.metadataCover !== undefined) {
        if (!(patch.metadataCover instanceof ArrayBuffer)) throw new Error('Portada no válida.')
        await this.writeCover(book, Buffer.from(patch.metadataCover), 'custom')
      }
      await this.save(this.books.map(b => b.id === id ? book : b))
      return { ...book }
    })
  }
}

function validPosition(position:Location, book:Book):Location|undefined {
  if (!position || position.kind!==book.format) return
  if (position.kind==='epub') {
    if (typeof position.cfi==='string' && position.cfi.startsWith('epubcfi(') && position.cfi.length<=8192) {
      return {kind:'epub',cfi:position.cfi}
    }
  } else if (Number.isSafeInteger(position.page) && position.page>=1 &&
    (position.kind==='pdf' || position.page<=(book.comicPages||0))) {
    return {kind:position.kind,page:position.page}
  }
}

function imageMime(bytes: Buffer): string | undefined {
  if (bytes.length < 12) return
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png'
  if (bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp'
}
function validateAnnotations(items: Annotation[], format: Format, comicPages?:number): Annotation[] {
  return items.slice(0, 3000).flatMap(item => {
    if (!item || !validId(item.id) || !['bookmark','note','highlight'].includes(item.kind) || item.location?.kind !== format) return []
    let location: MarkLocation
    const pos = item.location
    if (pos.kind === 'epub' && typeof pos.cfi === 'string' && pos.cfi.startsWith('epubcfi(') && pos.cfi.length <= 8192) location = {kind:'epub',cfi:pos.cfi}
    else if ((pos.kind === 'cbr' || pos.kind === 'cbz') && item.kind!=='highlight' && Number.isSafeInteger(pos.page) && pos.page>=1 && pos.page<=(comicPages||0)) location={kind:pos.kind,page:pos.page}
    else if (pos.kind === 'pdf' && Number.isSafeInteger(pos.page) && pos.page >= 1) {
      const rects = Array.isArray(pos.rects) ? pos.rects.slice(0, 200).filter(r => r && [r.x,r.y,r.width,r.height].every(n => Number.isFinite(n) && n >= 0 && n <= 1)).map(r => ({x:r.x,y:r.y,width:r.width,height:r.height})) : undefined
      location = {kind:'pdf',page:pos.page,rects}
    } else return []
    return [{id:item.id,kind:item.kind,location,
      topic:typeof item.topic==='string'?item.topic.trim().slice(0,80):undefined,
      study:item.study===true?true:undefined,text:typeof item.text === 'string' ? item.text.slice(0,4000):undefined,note:typeof item.note === 'string'?item.note.slice(0,4000):undefined,color: ['yellow','green','blue','pink'].includes(item.color || '')?item.color:'yellow',createdAt:typeof item.createdAt==='string'?item.createdAt.slice(0,40):new Date().toISOString()}]
  })
}

function validateQuote(value: unknown): BookQuote {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('La frase no es válida.')
  const quote = value as Partial<BookQuote>
  if (!validId(quote.id) || typeof quote.text !== 'string' || !quote.text.trim() || quote.text.length > journalLimits.quote || typeof quote.reference !== 'string' || quote.reference.length > journalLimits.reference) {
    throw new Error('Comprueba el texto y la referencia de la frase.')
  }
  return { id: quote.id, text: quote.text.trim(), reference: quote.reference.trim() }
}
function validateJournal(value: unknown): ReadingJournal {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('La ficha de lectura no es válida.')
  const journal = value as Partial<ReadingJournal>
  if (journal.rating !== null && !isBookRating(journal.rating)) throw new Error('Elige de media en media estrella, entre 0,5 y 5, o deja el libro sin valorar.')
  if (journal.recommended !== null && typeof journal.recommended !== 'boolean') throw new Error('La recomendación no es válida.')
  if (typeof journal.review !== 'string' || journal.review.length > journalLimits.review) throw new Error('La reseña es demasiado larga o no es válida.')
  if (!Array.isArray(journal.quotes) || journal.quotes.length > journalLimits.quotes) throw new Error('La lista de frases no es válida.')
  const quotes = journal.quotes.map(validateQuote)
  if (new Set(quotes.map(quote => quote.id)).size !== quotes.length) throw new Error('Hay frases con identificadores repetidos.')
  return { rating: journal.rating, recommended: journal.recommended, review: journal.review.trim(), quotes }
}
