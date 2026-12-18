import { genreKey, genreName } from './genres'
import type { Book, BookPatch, Edition, MetadataField, MetadataMatch, MetadataQuery } from './types'
import { validDay } from './readingStats'

export const metadataFields = ['title', 'author', 'genre', 'additionalGenres', 'isbn', 'publisher',
  'publicationDate', 'pageCount', 'synopsis'] as const

export function isbn(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  const digits = value.trim().replace(/^(?:urn:)?isbn(?:-1[03])?:?\s*/i, '').replace(/[\s‐‑–-]/g, '').toUpperCase()
  if (/^\d{9}[\dX]$/.test(digits) && digits !== '0000000000') {
    const sum = [...digits].reduce((n, d, i) => n + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
    if (sum % 11 === 0) return digits
  }
  if (/^97[89]\d{10}$/.test(digits) && check13(digits.slice(0, 12)) === Number(digits[12])) return digits
}

function check13(prefix: string) {
  const total = [...prefix].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0)
  return (10 - total % 10) % 10
}

export function asISBN13(valid: string) {
  if (valid.length === 13) return valid
  const prefix = '978' + valid.slice(0, 9)
  return prefix + check13(prefix)
}

// Only consider ISBN-sized sequences with a valid check digit. Prefer the 13-digit form.
export function findISBN(...values: unknown[]): string | undefined {
  let short: string | undefined
  for (const raw of values) {
    if (typeof raw !== 'string' || /^urn:uuid:/i.test(raw)) continue
    for (const [part] of raw.slice(0, 5000).matchAll(/(?<!\d)(?:97[89][\s‐‑–-]*)?(?:\d[\s‐‑–-]*){9}[\dXx](?!\d)/g)) {
      const match = isbn(part)
      if (match?.length === 13) return match
      if (match) short ??= match
    }
  }
  return short
}

export function validPublication(value: string) {
  if (/^[1-9]\d{3}(-(?:0[1-9]|1[0-2]))?$/.test(value)) return true
  return validDay(value)
}

export function publicationDate(raw: unknown) {
  if (typeof raw !== 'string') return
  const value = raw.trim().replace(/T\d{2}:.*$/, '')
  if (validPublication(value)) return value
  // Preserve the precision of source dates instead of inventing a day in January.
  const parts = value.toLowerCase().replace(/[,\.]/g, '').replace(/ de /g, ' ').split(/\s+/)
  const year = parts.pop()
  if (!year || !/^[1-9]\d{3}$/.test(year)) return
  const months = ['jan ene', 'feb', 'mar', 'apr abr', 'may', 'jun', 'jul', 'aug ago', 'sep', 'oct', 'nov', 'dec dic']
  const index = parts.findIndex(part => /^[a-z]{3,}$/.test(part))
  const month = months.findIndex(names => names.split(' ').includes(parts[index]?.slice(0, 3)))
  if (month < 0) return year
  const date = year + '-' + String(month + 1).padStart(2, '0')
  const day = parts.find(part => /^\d{1,2}$/.test(part))
  if (!day) return date
  const full = date + '-' + day.padStart(2, '0')
  return validDay(full) ? full : undefined
}

export function cleanText(value: unknown, limit = 300) {
  return typeof value === 'string' ? value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').trim().slice(0, limit) : ''
}

export function description(value: unknown) {
  return cleanText(value, 20000).replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]{1,500}>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, 8000)
}

export function otherGenres(primary: string, values: unknown) {
  const seen = new Set([genreKey(primary), 'sin categoría'])
  const result: string[] = []
  if (Array.isArray(values)) for (const v of values) {
    const name = genreName(cleanText(v, 80))
    if (!name || seen.has(genreKey(name))) continue
    seen.add(genreKey(name))
    result.push(name)
    if (result.length === 10) break
  }
  return result
}

export function editionFields(input: Edition): Edition {
  const pageCount = input.pageCount
  return {
    isbn: isbn(input.isbn), publisher: cleanText(input.publisher) || undefined,
    synopsis: cleanText(input.synopsis, 8000) || undefined,
    publicationDate: publicationDate(input.publicationDate),
    pageCount: typeof pageCount === 'number' && Number.isSafeInteger(pageCount) && pageCount > 0 && pageCount <= 999999 ? pageCount : undefined
  }
}

export function sanitizeMetadata(book: Book) {
  book.genre = genreName(cleanText(book.genre)) || 'Sin categoría'
  for (const [k, value] of Object.entries(editionFields(book))) {
    if (value === undefined) delete book[k as keyof Edition]
    else Object.assign(book, { [k]: value })
  }
  if (book.additionalGenres !== undefined) book.additionalGenres = otherGenres(book.genre, book.additionalGenres)
  if (book.manualMetadata !== undefined) {
    book.manualMetadata = metadataFields.filter(key => Array.isArray(book.manualMetadata) && book.manualMetadata.includes(key))
  }
  if (typeof book.openLibraryId !== 'string' || !/^OL\d{1,12}M$/.test(book.openLibraryId)) delete book.openLibraryId
}

// A cleared field is also a manual choice. Background lookups must leave it empty.
export function editMetadata(book: Book, patch: BookPatch) {
  const manual = new Set<MetadataField>(book.manualMetadata)
  for (const k of metadataFields) {
    if (patch[k] === undefined) continue
    manual.add(k)
    if (k === 'additionalGenres') {
      book.additionalGenres = otherGenres(book.genre, patch.additionalGenres)
    } else if (k === 'pageCount') {
      const value = patch.pageCount
      if (value === null) delete book.pageCount
      else if (value && Number.isInteger(value) && value >= 1 && value <= 999999) book.pageCount = value
      else throw new Error('Indica un número entero de páginas entre 1 y 999999.')
    } else {
      const value = cleanText(patch[k], k === 'synopsis' ? 8000 : 300)
      if (typeof patch[k] !== 'string') throw new Error('Campo bibliográfico no válido.')
      if (k === 'author' || k === 'title' || k === 'genre') {
        if (value) book[k] = k === 'genre' ? genreName(value) : value
      } else if (!value) delete book[k]
      else if (k === 'isbn') {
        if (!isbn(value)) throw new Error('El ISBN no es válido.')
        book.isbn = isbn(value)
      } else if (k === 'publicationDate') {
        if (!validPublication(value)) throw new Error('Fecha de publicación no válida.')
        book.publicationDate = value
      } else book[k] = value
    }
  }
  if (patch.genre !== undefined && book.additionalGenres) book.additionalGenres = otherGenres(book.genre, book.additionalGenres)
  if (manual.size) book.manualMetadata = [...manual]
  if (typeof patch.openLibraryId === 'string' && /^OL\d{1,12}M$/.test(patch.openLibraryId)) book.openLibraryId = patch.openLibraryId
}

export function fillMetadata(book: Book, incoming: Edition, genres: string[], force = false) {
  const maySet = (field: MetadataField) => force || !book.manualMetadata?.includes(field)
  for (const [key, value] of Object.entries(editionFields(incoming))) {
    if (value !== undefined && maySet(key as MetadataField) && (force || !book[key as keyof Edition])) {
      Object.assign(book, { [key]: value })
    }
  }
  if (genres.length && maySet('genre') && (force || book.genre === 'Sin categoría')) book.genre = genreName(genres[0])
  if (genres.length && maySet('additionalGenres') && (force || !book.additionalGenres?.length)) {
    const extra = otherGenres(book.genre, genres)
    if (extra.length || force) book.additionalGenres = extra
  }
}

export function bookQuery(book: Book): MetadataQuery {
  const code = isbn(book.isbn) ?? findISBN(book.title)
  if (code) return { isbn: code }
  const title = book.title.replace(/_/g, ' ').replace(/\s+/g,' ').trim()
  const author = book.author && book.author !== 'Autor desconocido' ? book.author : undefined
  return { title, author }
}

const normalize = (s?: string) => (s ?? '').toLocaleLowerCase('es').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()

export function bestMatch(query: MetadataQuery, results: MetadataMatch[]) {
  const matches = results.filter(result => {
    if ('isbn' in query) return !!result.isbn && asISBN13(query.isbn) === asISBN13(result.isbn)
    if (normalize(query.title) !== normalize(result.title)) return false
    if (!query.author) return normalize(query.title).length >= 5
    return normalize(query.author).split(' ').sort().join(' ') === normalize(result.author).split(' ').sort().join(' ')
  })
  return matches.length === 1 ? matches[0] : undefined
}
