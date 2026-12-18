import type { Book, MetadataMatch, MetadataQuery, MetadataResult } from './types'
import { asISBN13, bestMatch, bookQuery, cleanText, description, findISBN, isbn, publicationDate } from './metadata'
import { detectGenres } from './genres'

type RecordData = Record<string, unknown>
type Source = { match: MetadataMatch; work?: string; cover?: number }
const fields = ['key', 'title', 'author_name', 'subject', 'cover_i', 'editions', 'editions.key',
  'editions.title', 'editions.isbn', 'editions.cover_i', 'editions.publisher', 'editions.publish_date'].join(',')
const object = (v: unknown): RecordData => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as RecordData : {}
const array = (v: unknown): unknown[] => Array.isArray(v) ? v.slice(0, 100) : []
const strings = (v: unknown) => array(v).map(s => cleanText(s)).filter(Boolean)
const positive = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : undefined
const text = (v: unknown) => description(typeof v === 'string' ? v : object(v).value)
const root = 'https://openlibrary.org/'
const covers = 'https://covers.openlibrary.org/'
const unavailable = 'No se pudo consultar Open Library. Comprueba la conexión e inténtalo de nuevo.'
const rateLimit = 'Open Library ha limitado las consultas. Vuelve a intentarlo en unos minutos.'

function parseSources(response: RecordData, code?: string) {
  const sources: Source[] = []
  for (const raw of array(response.docs)) {
    const doc = object(raw)
    const editions = object(doc.editions)
    const work = cleanText(doc.key).match(/^(?:\/works\/)?(OL\d{1,12}W)$/)?.[1]
    const author = cleanText(strings(doc.author_name).join(', ')) || undefined
    const [genre, ...additionalGenres] = detectGenres(strings(doc.subject))
    for (const rawEdition of array(editions.docs)) {
      const row = object(rawEdition)
      const edition = cleanText(row.key).match(/^(?:\/books\/)?(OL\d{1,12}M)$/)?.[1]
      const title = cleanText(row.title) || cleanText(doc.title)
      if (!title || !edition || sources.some(item => item.match.edition === edition)) continue
      // Only select identifiers from this edition. The work may span hundreds of translations.
      const codes = strings(row.isbn)
      if (code && !codes.map(isbn).some(id => id && asISBN13(id) === asISBN13(code))) continue
      const identifier = code ? asISBN13(code) : findISBN(...codes)
      const match: MetadataMatch = {
        edition, title, author, isbn: identifier, genre, additionalGenres,
        publisher: strings(row.publisher)[0], publicationDate: publicationDate(strings(row.publish_date)[0]),
        editions: positive(editions.numFound) ?? 1
      }
      sources.push({ match, work, cover: positive(row.cover_i) ?? positive(doc.cover_i) })
      if (sources.length === 6) return sources
    }
  }
  return sources
}

async function readBytes(response: Response, max: number) {
  if (!response.body || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel()
    throw new Error(unavailable)
  }
  const reader = response.body.getReader()
  const buffers: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > max) throw new Error(unavailable)
      buffers.push(value)
    }
    return Buffer.concat(buffers)
  } finally { await reader.cancel().catch(() => {}) }
}

function coverRedirect(location: string, from: string) {
  const url = new URL(location, from)
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return
  if (url.hostname === 'covers.openlibrary.org' && url.pathname.startsWith('/b/')) return url.href
  if (url.hostname === 'archive.org' && url.pathname.startsWith('/download/')) return url.href
  if (/^ia\d+(?:\.[a-z0-9-]+)?\.archive\.org$/.test(url.hostname) &&
      (url.pathname === '/view_archive.php' || /^\/\d+\/items\//.test(url.pathname))) return url.href
}

// The renderer never chooses a network host or URL. Lookups use the main process,
// separate from Electron's blocked network session for books and reader frames.
export class OpenLibrary {
  private next = 0
  private blockedUntil = 0
  private results = new Map<string, Source>()
  private cache = new Map<string, { until: number; value: RecordData }>()
  constructor(private request: typeof fetch = fetch, private interval = 1100) {}

  private async get(url: string, image = false) {
    if (Date.now() < this.blockedUntil) throw new Error(rateLimit)
    const now = Date.now()
    const slot = Math.max(now, this.next)
    this.next = slot + this.interval
    if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now))
    if (Date.now() < this.blockedUntil) throw new Error(rateLimit)
    const signal = AbortSignal.timeout(image ? 18000 : 12000)
    for (let i = 0; i < 5; i++) {
      const response = await this.request(url, {
        signal, credentials: 'omit', redirect: 'manual',
        headers: { 'User-Agent': 'BookShelf/1.4.0 (+https://github.com/alevegaa/bookshelf)',
          Accept: image ? 'image/jpeg' : 'application/json' }
      })
      if (response.status === 200) {
        const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
        if (mime !== (image ? 'image/jpeg' : 'application/json')) {
          await response.body?.cancel()
          throw new Error(unavailable)
        }
        return readBytes(response, image ? 10 * 1024 * 1024 : 2 * 1024 * 1024)
      }
      await response.body?.cancel()
      if (response.status === 429) {
        this.blockedUntil = Date.now() + Math.max(60, Number(response.headers.get('retry-after')) || 0) * 1000
        throw new Error(rateLimit)
      }
      const location = response.headers.get('location')
      const next = image && response.status >= 300 && response.status < 400 && location && coverRedirect(location, url)
      if (!next) throw new Error(unavailable)
      url = next
    }
    throw new Error(unavailable)
  }

  private async json(path: string) {
    const entry = this.cache.get(path)
    if (entry && entry.until > Date.now()) return entry.value
    try {
      const bytes = await this.get(root + path)
      const value = object(JSON.parse(bytes.toString('utf8')))
      if (this.cache.size >= 36) this.cache.delete(this.cache.keys().next().value!)
      this.cache.set(path, { until: Date.now() + 1800000, value })
      return value
    } catch { throw new Error(this.blockedUntil > Date.now() ? rateLimit : unavailable) }
  }

  async search(query: MetadataQuery) {
    const params = new URLSearchParams()
    if (!query || typeof query !== 'object') throw new Error('Búsqueda no válida.')
    let code: string | undefined
    if ('isbn' in query) {
      code = isbn(query.isbn)
      if (!code) throw new Error('El ISBN no es válido.')
      params.set('q', 'isbn:' + code)
    } else {
      const title = cleanText(query.title)
      const author = cleanText(query.author)
      if (!title) throw new Error('Escribe el título del libro.')
      params.set('title', title)
      if (author) params.set('author', author)
    }
    params.set('lang', 'es')
    params.set('limit', '6')
    params.set('fields', fields)
    const data = await this.json('search.json?' + params)
    if (!Array.isArray(data.docs)) throw new Error(unavailable)
    const rows = parseSources(data, code)
    for (const row of rows) {
      if (this.results.size >= 80) this.results.delete(this.results.keys().next().value!)
      this.results.set(row.match.edition, row)
    }
    return rows.map(row => ({ ...row.match }))
  }

  async details(edition: string, includeCover = true): Promise<MetadataResult> {
    const source = this.results.get(edition)
    if (!source) throw new Error('Vuelve a buscar el libro para consultar esta edición.')
    const { match, work } = source
    const result: MetadataResult = { ...match }
    const key = match.isbn ? 'ISBN:' + match.isbn : 'OLID:' + edition
    const [volume, parent] = await Promise.all([
      this.json('api/books?bibkeys=' + key + '&jscmd=details&format=json')
        .then(data => object(object(data[key]).details)).catch(() => undefined),
      work ? this.json('works/' + work + '.json').catch(() => undefined) : undefined
    ])
    const record = volume?.key === '/books/' + edition ? volume : undefined
    const original = parent?.key === '/works/' + work ? parent : undefined
    if (!record || (work && !original && !text(record.description))) result.partial = true
    if (record) {
      result.publisher = strings(record.publishers)[0] || result.publisher
      result.publicationDate = publicationDate(record.publish_date) ?? result.publicationDate
      const pages = positive(record.number_of_pages)
      if (pages && pages <= 999999) result.pageCount = pages
      result.isbn ??= findISBN(...strings(record.isbn_13), ...strings(record.isbn_10))
    }
    result.synopsis = text(record?.description) || text(original?.description) || undefined
    const genres = detectGenres([...strings(record?.subjects), ...strings(original?.subjects)])
    if (genres.length) {
      const combined = [...new Set([...genres, match.genre, ...(match.additionalGenres ?? [])].filter((v): v is string => !!v))]
      result.genre = combined[0]
      result.additionalGenres = combined.slice(1, 6)
    }
    const cover = array(record?.covers).map(positive).find(Boolean) ?? source.cover
    if (includeCover && cover) {
      try {
        const bytes = await this.get(covers + 'b/id/' + cover + '-L.jpg?default=false', true)
        if (bytes.length < 12 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
          bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new Error('Portada no válida.')
        result.cover = Uint8Array.from(bytes).buffer
      } catch { result.partial = true }
    }
    return result
  }

  async automatic(book: Book) {
    const query = bookQuery(book)
    const match = bestMatch(query, await this.search(query))
    if (!match) return
    const multiple = !('isbn' in query) && match.editions > 1
    const result = await this.details(match.edition, book.coverSource !== 'custom' && (!multiple || !book.coverSource))
    // The title can identify the work without identifying a particular printing.
    if (multiple) {
      delete result.isbn
      delete result.publisher
      delete result.publicationDate
      delete result.pageCount
    }
    return result
  }
}
