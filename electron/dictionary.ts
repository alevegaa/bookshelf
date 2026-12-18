import { Parser } from 'htmlparser2'
import { readBytes, userAgent } from './http'
import { dictionaryWord } from './readerTools'
import type { DictionaryEntry } from './types'

const unavailable = 'No se pudo consultar Wikcionario. Comprueba tu conexión e inténtalo de nuevo.'
const ignore = new Set(['script', 'style', 'sup', 'sub', 'table', 'ul', 'ol', 'noscript'])

// Wikcionario uses numbered dt/dd pairs within a language section. Consume the
// HTML as a stream of tokens, never as a document that can load remote resources.
export function spanishMeanings(html: string): DictionaryEntry['meanings'] {
  const meanings: DictionaryEntry['meanings'] = []
  let spanish = false, ignored = 0, numbered = false
  let category = '', tag = '', text = ''
  const parser = new Parser({
    onopentag(name, attrs) {
      if (ignore.has(name)) ignored++
      if (ignored) return
      if (name === 'h2') {
        spanish = attrs.id === 'Español'
        category = tag = ''
        numbered = false
      }
      if (!spanish || meanings.length >= 12) return
      if (/^(h[3-6]|dt|dd)$/.test(name)) {
        tag = name
        text = ''
      } else if (name === 'br') text += ' '
    },
    ontext(chunk) {
      if (!ignored && tag && text.length < 1024) text += chunk.slice(0, 1024)
    },
    onclosetag(name) {
      if (ignore.has(name)) { ignored--; return }
      if (ignored || !spanish || name !== tag) return
      const value = text.replace(/\s+/gu, ' ').trim()
      if (name === 'dt') numbered = /^\d+\b/.test(value)
      else {
        if (name !== 'dd') category = value.slice(0, 80)
        else if (numbered && value) meanings.push({category, definition: value.slice(0, 800)})
        numbered = false
      }
      tag = ''
    }
  })
  parser.end(html)
  return meanings
}

export class Dictionary {
  private cache = new Map<string, DictionaryEntry>()
  private busy = false
  constructor(private request: typeof fetch = fetch) {}

  source(input: unknown) {
    const word = dictionaryWord(input)
    if (!word || !this.cache.has(word)) throw new Error('Consulta la palabra antes de abrir la fuente.')
    return 'https://es.wiktionary.org/wiki/' + encodeURIComponent(word) + '#Español'
  }

  async lookup(input: unknown): Promise<DictionaryEntry> {
    const word = dictionaryWord(input)
    if (!word) throw new Error('Indica una sola palabra de hasta 64 letras.')
    const cached = this.cache.get(word)
    if (cached) return cached
    if (this.busy) throw new Error('Hay otra consulta en curso. Vuelve a intentarlo en unos segundos.')
    this.busy = true
    try {
      const url = new URL('https://es.wiktionary.org/w/api.php')
      url.search = new URLSearchParams({action:'parse', page:word, prop:'text', format:'json',
        formatversion:'2', redirects:'1', disableeditsection:'1'}).toString()
      const response = await this.request(url.href, {
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': userAgent, Accept: 'application/json' }
      })
      if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        await response.body?.cancel()
        throw new Error(unavailable)
      }
      const bytes = await readBytes(response, 2 * 1024 * 1024, unavailable)
      const data = JSON.parse(bytes.toString('utf8'))
      const html = data?.error?.code === 'missingtitle' ? '' : data?.parse?.text
      if (typeof html !== 'string') throw new Error(unavailable)
      const entry = {word, meanings: spanishMeanings(html)}
      if (this.cache.size >= 64) this.cache.delete(this.cache.keys().next().value!)
      this.cache.set(word, entry)
      return entry
    } catch { throw new Error(unavailable) }
    finally { this.busy = false }
  }
}
