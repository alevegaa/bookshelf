import { randomUUID } from 'node:crypto'
import { basename, extname, join } from 'node:path'
import { copyFile, mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import type { Book, BookPatch, Format, ImportResult, Location } from './types'

const MAX_BYTES = 100 * 1024 * 1024
const statuses = ['Pendiente', 'En lectura', 'Leído']
const formats = ['epub', 'pdf']
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id)

export class Library {
  private books: Book[] = []
  private pending: Promise<unknown> = Promise.resolve()
  private readonly root: string
  constructor(root: string) { this.root = root }
  private get catalog() { return join(this.root, 'catalog.json') }
  private file(book: Book) { return join(this.root, 'books', book.id + '.' + book.format) }
  async init() {
    await mkdir(join(this.root, 'books'), { recursive: true })
    try {
      const data: unknown = JSON.parse(await readFile(this.catalog, 'utf8'))
      if (!Array.isArray(data) || data.some(b => !b || !validId(b.id) || !formats.includes(b.format))) {
        throw new Error('El catálogo no es válido')
      }
      this.books = data as Book[]
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  list(): Book[] { return this.books.map(b => ({ ...b })) }
  private find(id: unknown): Book {
    if (!validId(id)) throw new Error('Identificador de libro no válido')
    const book = this.books.find(b => b.id === id)
    if (!book) throw new Error('El libro no está en la biblioteca')
    return book
  }
  private queue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task)
    this.pending = next.catch(() => {})
    return next
  }
  private async save(next: Book[]) {
    const temporary = this.catalog + '.tmp'
    await writeFile(temporary, JSON.stringify(next, null, 2), 'utf8')
    await rename(temporary, this.catalog)
    this.books = next
  }
  import(paths: string[]): Promise<ImportResult> {
    return this.queue(async () => {
      const errors: string[] = []
      for (const path of paths) {
        const name = basename(path)
        let destination: string | undefined
        try {
          const format = extname(name).slice(1).toLowerCase() as Format
          if (!formats.includes(format)) throw new Error('Formato no admitido')
          const info = await stat(path)
          if (!info.isFile() || info.size === 0 || info.size > MAX_BYTES) throw new Error('El archivo está vacío o supera los 100 MB')
          const handle = await open(path, 'r')
          const header = Buffer.alloc(1024)
          let bytesRead: number
          try { ({ bytesRead } = await handle.read(header, 0, header.length, 0)) } finally { await handle.close() }
          const prefix = header.subarray(0, bytesRead)
          if (format === 'pdf' ? !prefix.includes(Buffer.from('%PDF-')) : !(prefix[0] === 0x50 && prefix[1] === 0x4b)) {
            throw new Error('El contenido no coincide con la extensión')
          }
          const book: Book = {
            id: randomUUID(), title: basename(name, extname(name)), author: 'Autor desconocido',
            genre: 'Sin categoría', format, status: 'Pendiente', progress: 0, favorite: false, addedAt: new Date().toISOString()
          }
          destination = this.file(book)
          await copyFile(path, destination)
          await this.save([book, ...this.books])
        } catch (error) {
          if (destination) await unlink(destination).catch(() => {})
          errors.push(name + ': ' + (error instanceof Error ? error.message : 'No se pudo importar'))
        }
      }
      return { books: this.list(), errors }
    })
  }
  async read(id: string): Promise<ArrayBuffer> {
    const book = this.find(id)
    const path = this.file(book)
    const info = await stat(path)
    if (info.size > MAX_BYTES) throw new Error('El libro supera el límite de tamaño')
    return Uint8Array.from(await readFile(path)).buffer
  }
  update(id: string, patch: BookPatch): Promise<Book> {
    return this.queue(async () => {
      const original = this.find(id)
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Datos no válidos')
      const book = { ...original }
      for (const key of ['title', 'author', 'genre'] as const) {
        const value = patch[key]
        if (typeof value === 'string' && value.trim()) book[key] = value.trim().slice(0, 300)
      }
      if (typeof patch.favorite === 'boolean') book.favorite = patch.favorite
      if (typeof patch.progress === 'number' && Number.isFinite(patch.progress)) {
        book.progress = Math.max(0, Math.min(100, Math.round(patch.progress)))
      }
      if (patch.status && statuses.includes(patch.status)) book.status = patch.status
      const position = patch.location as Location | undefined
      if (position && position.kind === book.format) {
        if (position.kind === 'pdf' && Number.isSafeInteger(position.page) && position.page >= 1) book.location = { kind: 'pdf', page: position.page }
        if (position.kind === 'epub' && typeof position.cfi === 'string' && position.cfi.startsWith('epubcfi(') && position.cfi.length <= 8192) book.location = { kind: 'epub', cfi: position.cfi }
      }
      await this.save(this.books.map(b => b.id === id ? book : b))
      return { ...book }
    })
  }
}
