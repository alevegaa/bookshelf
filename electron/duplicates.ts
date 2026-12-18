import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat } from 'node:fs/promises'
import type { Book } from './types'

type Stamp = { size: number; modified: number; digest?: string }

// Index only managed files. A catalog or an imported backup cannot supply a
// trusted digest. Most files have distinct sizes and never need to be hashed.
export class FileIndex {
  private entries = new Map<string, Stamp>()

  async scan(books: Book[], pathOf: (book: Book) => string) {
    this.entries.clear()
    const buckets = new Map<string, Book[]>()
    for (const book of books) {
      const info = await lstat(pathOf(book)).catch(() => undefined)
      if (!info?.isFile() || !info.size) continue
      this.add(book, info)
      const key = book.format + ':' + info.size
      const group = buckets.get(key) ?? []
      group.push(book)
      buckets.set(key, group)
    }
    for (const group of buckets.values()) {
      if (group.length < 2) continue
      for (const book of group) await this.digest(book, pathOf(book))
    }
  }

  add(book: Book, info: {size: number; mtimeMs: number}) {
    this.entries.set(book.id, {size:info.size, modified:info.mtimeMs})
  }

  remove(id: string) { this.entries.delete(id) }

  private async digest(book: Book, path: string) {
    try {
      const info = await lstat(path)
      if (!info.isFile() || !info.size) return
      const previous = this.entries.get(book.id)
      if (previous?.digest && previous.size === info.size && previous.modified === info.mtimeMs) return previous.digest
      const digest = await hashFile(path)
      this.entries.set(book.id, {size:info.size, modified:info.mtimeMs, digest})
      return digest
    } catch { return undefined } // An inaccessible copy must not prevent recovery by reimport.
  }

  async match(path: string, size: number, format: Book['format'], books: Book[], pathOf: (b: Book) => string) {
    const candidates = books.filter(book => book.format === format && this.entries.get(book.id)?.size === size)
    if (!candidates.length) return
    const input = await hashFile(path)
    for (const book of candidates) {
      if (await this.digest(book, pathOf(book)) === input) return book
    }
  }

  identity(book: Book) {
    return book.format + ':' + (this.entries.get(book.id)?.digest ?? book.id)
  }

  copies(books: Book[]) {
    const groups = new Map<string, string[]>()
    for (const book of books) {
      const key = this.identity(book)
      const ids = groups.get(key) ?? []
      ids.push(book.id)
      groups.set(key, ids)
    }
    return [...groups.values()].filter(ids => ids.length > 1)
  }
}

async function hashFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path, {highWaterMark: 256 * 1024})) hash.update(chunk)
  return hash.digest('hex')
}
