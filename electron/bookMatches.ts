import { asISBN13, isbn } from './metadata'
import type { Book } from './types'

type MatchGroup = { reason: 'Archivos idénticos' | 'Mismo ISBN' | 'Mismo título y autor'; books: Book[] }
const fold = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es')

// Bibliographic matches can be distinct editions or formats. Only the file
// index decides whether to prevent an import. These groups are for review.
export function bookMatches(books: Book[], copies: string[][]) {
  const byId = new Map(books.map(book => [book.id, book]))
  const byCode = new Map<string, Book[]>()
  const byTitle = new Map<string, Book[]>()
  const add = (map: Map<string, Book[]>, key: string, book: Book) => {
    const group = map.get(key) ?? []
    group.push(book)
    map.set(key, group)
  }
  for (const book of books) {
    const code = isbn(book.isbn)
    if (code) add(byCode, asISBN13(code), book)
    const title = fold(book.title), author = fold(book.author)
    if (title && author && author !== 'autor desconocido') add(byTitle, JSON.stringify([title, author]), book)
  }
  const matches: MatchGroup[] = []
  const seen = new Set<string>()
  const include = (reason: MatchGroup['reason'], group: Book[]) => {
    if (group.length < 2) return
    const key = group.map(book => book.id).sort().join(',')
    if (!seen.has(key)) matches.push({reason, books:group})
    seen.add(key)
  }
  for (const ids of copies) {
    include('Archivos idénticos', ids.map(id => byId.get(id)).filter((b): b is Book => !!b))
  }
  for (const group of byCode.values()) include('Mismo ISBN', group)
  for (const group of byTitle.values()) include('Mismo título y autor', group)
  return matches
}
