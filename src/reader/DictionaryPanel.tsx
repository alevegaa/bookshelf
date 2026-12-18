import { useState } from 'react'
import { ExternalLink, X } from 'lucide-react'
import type { DictionaryEntry } from '../../electron/types'
import { dictionaryWord } from '../../electron/readerTools'

export function DictionaryPanel({initial, close}: {initial: string; close: () => void}) {
  const [query, setQuery] = useState(initial)
  const [entry, setEntry] = useState<DictionaryEntry>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const word = dictionaryWord(query)
  const lookup = async () => {
    if (!word || loading) return
    setLoading(true)
    setEntry(undefined)
    setError('')
    try { setEntry(await window.bookshelf!.defineWord(word)) }
    catch { setError('No se pudo consultar Wikcionario. Comprueba la conexión e inténtalo de nuevo.') }
    finally { setLoading(false) }
  }
  return <aside className="reader-toc reader-side dictionary-panel" aria-label="Diccionario">
    <div className="setting-heading"><h3>Diccionario</h3>
      <button onClick={close} aria-label="Cerrar diccionario"><X size={17}/></button>
    </div>
    <form className="reader-search-form" onSubmit={event => {event.preventDefault(); void lookup()}}>
      <input aria-label="Palabra" placeholder="Escribe una palabra" autoFocus maxLength={70} value={query} disabled={loading}
        onChange={event => {setQuery(event.target.value); setEntry(undefined); setError('')}}/>
      <button className="reader-button" disabled={!word || loading}>{loading ? 'Buscando…' : 'Consultar'}</button>
    </form>
    <p>{query && !word ? 'Escribe una sola palabra de hasta 64 letras.' :
      'Al consultar se envía solo la palabra a Wikcionario en español.'}</p>
    {error && <p role="alert">{error}</p>}
    {entry && <div className="dictionary-results" role="status">
      <strong>{entry.word}</strong>
      {!entry.meanings.length && <p>No se encontraron definiciones en español. Prueba el singular o el infinitivo.</p>}
      <ol>{entry.meanings.map(({category,definition}, index) => <li key={index}>
        {category && <small>{category}</small>}{definition}
      </li>)}</ol>
      <button className="dictionary-source" onClick={() => void window.bookshelf!.openDictionarySource(entry.word)
        .catch(() => setError('No se pudo abrir la fuente en el navegador.'))}>
        Wikcionario · CC BY-SA 4.0 <ExternalLink size={13}/>
      </button>
    </div>}
  </aside>
}
