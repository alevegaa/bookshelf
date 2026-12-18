import { useEffect, useRef, useState } from 'react'
import { Globe2, LoaderCircle, X } from 'lucide-react'
import type { Book, LibraryApi } from '../electron/types'

const storageKey = 'bookshelf.metadata.automatic'
function preference() {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored === 'on' || stored === 'off') return stored
  } catch { /* Private sessions can still make an explicit choice. */ }
}

type Batch = { pending: string[]; matched: number; skipped: number; error?: string }
const empty = (): Batch => ({pending: [], matched: 0, skipped: 0})

export function useOnlineMetadata(api: LibraryApi | undefined, books: Book[], paused: boolean, replace: (book: Book) => void) {
  const [mode, setMode] = useState(preference)
  const [batch, setBatch] = useState<Batch>(empty)
  const [active, setActive] = useState('')
  const running = useRef(false)
  const reviewed = useRef(new Set<string>())
  const pending = batch.pending.length
  const stop = () => setBatch(empty())
  const configure = (enabled: boolean) => {
    const value = enabled ? 'on' : 'off'
    setMode(value)
    if (!enabled) stop()
    try { localStorage.setItem(storageKey, value) } catch { /* Use session preference. */ }
  }
  const enqueue = (ids: string[]) => {
    if (!ids.length) return
    setBatch(previous => ({ ...(previous.pending.length ? previous : empty()),
      pending: Array.from(new Set([...previous.pending, ...ids])), error: undefined }))
  }
  const imported = (result: Book[]) => {
    if (mode === 'off') return
    const before = new Set(books.map(b => b.id))
    enqueue(result.filter(b => !before.has(b.id)).map(b => b.id))
  }

  // Existing libraries are never uploaded or scanned en masse. Users can
  // request a short batch, or look up one specific edition in its editor.
  const candidates = books.filter(b => !b.openLibraryId && !reviewed.current.has(b.id) &&
    (!b.isbn || !b.publisher || !b.publicationDate || !b.synopsis || !b.pageCount || !b.coverSource)).slice(0, 10)
  const existing = () => enqueue(candidates.map(book => book.id))

  useEffect(() => {
    if (!api || mode !== 'on' || paused || running.current || !pending || batch.error) return
    const id = batch.pending[0]
    const book = books.find(b => b.id === id)
    if (!book || book.openLibraryId) {
      setBatch(previous => ({ ...previous, pending: previous.pending.filter(key => key !== id) }))
      return
    }
    // Wait for local identifiers before sending a query. Only one book at a time.
    if (!book.metadataScanned) return
    running.current = true
    setActive(book.title)
    void api.completeMetadata(id).then(result => {
      if (result) replace(result)
      reviewed.current.add(id)
      setBatch(previous => previous.pending.includes(id) ? {
        pending: previous.pending.filter(key => key !== id),
        matched: previous.matched + (result ? 1 : 0), skipped: previous.skipped + (result ? 0 : 1)
      } : previous)
    }).catch(() => {
      setBatch(previous => previous.pending.includes(id) ? {
        ...previous, error: 'La consulta se ha interrumpido. Los datos locales siguen disponibles.'
      } : previous)
    }).finally(() => { running.current = false; setActive('') })
  }, [api, batch, mode, books, pending, paused, replace, active])

  const retry = () => setBatch(previous => ({...previous, error: undefined}))
  return { mode, configure, imported, existing, count: candidates.length, batch, pending, active, stop, retry }
}

type Online = ReturnType<typeof useOnlineMetadata>
export function MetadataNotice({ online }: { online: Online }) {
  const { mode, configure, pending, active, stop, batch, retry } = online
  if (mode === 'off' || (!pending && !active && !batch.matched && !batch.skipped)) return null
  return <div className="metadata-notice">
    <Globe2 size={20}/>
    {!mode ? <>
      <div><strong>¿Completar las fichas al importar?</strong>
        <p>Open Library recibirá el ISBN o, si falta, el título y el autor. Los archivos se quedan en tu equipo.</p></div>
      <button className="tool-btn" onClick={() => configure(false)}>Solo local</button>
      <button className="primary-btn" onClick={() => configure(true)}>Activar</button>
    </> : batch.error ? <>
      <div role="alert">{batch.error}</div><button className="tool-btn" onClick={retry}>Reintentar</button>
      <button aria-label="Cancelar consultas" onClick={stop}><X size={16}/></button>
    </> : pending || active ? <>
      <div role="status"><strong>{active ? 'Consultando Open Library' : 'Preparando fichas'} · {pending} por consultar</strong>
        {active && <p>{active}</p>}</div>
      <button className="tool-btn" onClick={stop} disabled={!pending}>Detener tras este libro</button>
    </> : <>
      <div role="status"><strong>Open Library · {batch.matched} {batch.matched === 1 ? 'coincidencia' : 'coincidencias'}</strong>
        {!!batch.skipped && <p>Sin coincidencia clara en {batch.skipped} {batch.skipped === 1 ? 'libro' : 'libros'}. Puedes buscar la edición en Detalles.</p>}</div>
      <button aria-label="Cerrar resumen" onClick={stop}><X size={16}/></button>
    </>}
  </div>
}

export function MetadataSettings({ online }: { online: Online }) {
  const {mode, configure, existing, count, pending, active, batch, retry, stop} = online
  return <>
    <h3>Open Library</h3>
    <p>La extracción de los archivos siempre funciona en local. Activa las consultas en línea para completar los datos al importar libros nuevos.</p>
    <label className="metadata-switch"><input type="checkbox" checked={mode === 'on'}
      onChange={event => configure(event.target.checked)}/> Completar metadatos al importar</label>
    <p>Solo se consulta el ISBN o, si falta, el título y el autor. El título puede proceder del nombre del archivo. Los libros, las notas y el historial de lectura se quedan en tu equipo.</p>
    <h3>Libros que ya tienes</h3>
    <p>Busca datos que faltan en grupos de hasta diez libros. Se respetan tus correcciones y portadas personalizadas. Para elegir una edición concreta, abre los detalles del libro.</p>
    {batch.error && <p role="alert">{batch.error}</p>}
    {mode === 'on' && (pending || active ? <div className="metadata-progress">
      {batch.error ? <button className="tool-btn" onClick={retry}>Reintentar</button> :
        <span role="status"><LoaderCircle size={16}/> {pending} por consultar</span>}
      <button className="tool-btn" onClick={stop} disabled={!pending}>Detener tras este libro</button>
    </div> : <button className="tool-btn" disabled={!count} onClick={existing}><Globe2 size={16}/>
      {count ? 'Consultar ' + count + (count === 1 ? ' libro' : ' libros') : 'Sin fichas pendientes'}
    </button>)}
    {mode === 'on' && !pending && !!(batch.matched + batch.skipped) &&
      <p role="status">{batch.matched} con coincidencia · {batch.skipped} para revisar en Detalles.</p>}
    {mode !== 'on' && <p>Activa las consultas automáticas para completar varias fichas a la vez. La búsqueda individual siempre está disponible en Detalles.</p>}
  </>
}
