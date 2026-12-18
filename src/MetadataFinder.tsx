import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, LoaderCircle, Search } from 'lucide-react'
import type { Book, BookPatch, MetadataMatch, MetadataResult } from '../electron/types'
import { bookQuery, isbn, metadataFields } from '../electron/metadata'

const names = { title: 'Título', author: 'Autor', genre: 'Género', additionalGenres: 'Otros géneros',
  publisher: 'Editorial', isbn: 'ISBN', pageCount: 'Páginas', publicationDate: 'Fecha de publicación',
  synopsis: 'Sinopsis', cover: 'Portada' }
type Option = keyof typeof names
type Props = { book: Book; close: () => void; apply: (patch: BookPatch) => void }

export function PreviewCover({ bytes }: { bytes: ArrayBuffer }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(new Blob([bytes], {type:'image/jpeg'}))
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [bytes])
  return url ? <img alt="Portada de Open Library" src={url}/> : null
}

const value = (v: unknown) => Array.isArray(v) ? v.join(', ') : String(v ?? '')
const options = (book: Book, result: MetadataResult): Option[] => {
  const fields: Option[] = metadataFields.filter(k => value(result[k]) && value(result[k]) !== value(book[k]))
  if (result.cover) fields.unshift('cover')
  return fields
}

function Compare({book, result, back, apply}: Pick<Props, 'book' | 'apply'> & {result: MetadataResult; back: () => void}) {
  const fields = options(book, result)
  const [selected, select] = useState<Option[]>(() => fields.filter(k => {
    if (k === 'cover') return !book.coverSource
    if (book.manualMetadata?.includes(k)) return false
    return !value(book[k]) || book[k] === 'Autor desconocido' || book[k] === 'Sin categoría' ||
      (k === 'title' && book.title === book.originalTitle)
  }))
  const accept = () => {
    const patch: BookPatch = { openLibraryId: result.edition }
    for (const k of selected) {
      if (k === 'cover') patch.metadataCover = result.cover
      else Object.assign(patch, { [k]: result[k] })
    }
    apply(patch)
  }
  return <>
    <div className="lookup-nav">
      <button onClick={back}><ArrowLeft size={15}/> Resultados</button>
      {fields.length > 0 && <button onClick={() => select(selected.length === fields.length ? [] : fields)}>
        {selected.length === fields.length ? 'Desmarcar todo' : 'Seleccionar todo'}
      </button>}
    </div>
    <div className="lookup-area">
      <h3>{result.title}</h3>
      <p>{[result.author, result.publisher, result.publicationDate, result.edition].filter(Boolean).join(' · ')}</p>
      {result.partial && <p className="lookup-note">Solo se pudieron consultar algunos datos de esta edición.</p>}
      {fields.length === 0 ? <p role="status">No hay datos nuevos para esta ficha.</p> :
        <p>Selecciona los cambios que quieres llevar al editor.</p>}
      <div className="comparison">{fields.map(k => <label key={k}>
        <input type="checkbox" aria-label={names[k]} checked={selected.includes(k)}
          onChange={event => select(event.target.checked ? [...selected, k] : selected.filter(field => field !== k))}/>
        <div><small>{names[k]}</small>
          {k === 'cover' ? <span className="cover-choice">
            <PreviewCover bytes={result.cover!}/>{book.coverSource ? 'Sustituir la portada actual' : 'Usar esta portada'}
          </span> : <>
            {!!value(book[k]) && <span className="old-value">{value(book[k])}</span>}
            <strong>{value(result[k])}</strong>
          </>}
        </div>
      </label>)}</div>
    </div>
    <div className="editor-actions">
      <button className="tool-btn" onClick={back}>Volver</button>
      <button className="primary-btn" disabled={!selected.length} onClick={accept}>
        <Check size={16}/> Usar selección ({selected.length})
      </button>
    </div>
  </>
}

export function MetadataFinder({book, close, apply}: Props) {
  const initial = bookQuery(book)
  const [byCode, setByCode] = useState('isbn' in initial)
  const [code, setCode] = useState('isbn' in initial ? initial.isbn : '')
  const [title, setTitle] = useState('title' in initial ? initial.title : book.title)
  const [author, setAuthor] = useState(book.author === 'Autor desconocido' ? '' : book.author)
  const [matches, setMatches] = useState<MetadataMatch[]>()
  const [details, setDetails] = useState<MetadataResult>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const invalid = byCode ? !isbn(code) : !title.trim()
  const run = async (choice?: MetadataMatch) => {
    const api = window.bookshelf
    if (!api || busy) return
    setBusy(choice ? 'Consultando la edición y la portada…' : 'Buscando en Open Library…')
    setError('')
    try {
      if (choice) setDetails(await api.metadataDetails(choice.edition))
      else {
        setMatches(undefined)
        setMatches(await api.searchMetadata(byCode ? { isbn: code } : { title, author }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message.split('Error: ').pop() || 'Error de búsqueda.' : 'No se pudo completar la búsqueda.')
    } finally { setBusy('') }
  }
  const reset = () => { setMatches(undefined); setError('') }
  if (details) return <Compare result={details} book={book} back={() => setDetails(undefined)} apply={apply}/>
  return <>
    <div className="lookup-nav">
      <button onClick={close}><ArrowLeft size={15}/> Volver a la ficha</button>
    </div>
    <div className="lookup-area">
      <div className="lookup-method">
        {['Título y autor', 'ISBN'].map((label, index) => <button key={label} aria-pressed={byCode === !!index}
          disabled={!!busy} onClick={() => {setByCode(!!index);reset()}}>{label}</button>)}
      </div>
      <form className="lookup-form" onSubmit={event => {event.preventDefault(); if (!invalid) void run()}}>
        <div className="editor-fields">
          {byCode ? <label className="wide">ISBN<input autoFocus maxLength={32} placeholder="ISBN-10 o ISBN-13" value={code}
            disabled={!!busy} onChange={e => {setCode(e.target.value);reset()}}/></label> : <>
            <label>Título<input autoFocus maxLength={300} value={title} disabled={!!busy}
              onChange={e => {setTitle(e.target.value);reset()}}/></label>
            <label>Autor (opcional)<input maxLength={300} value={author} disabled={!!busy}
              onChange={e => {setAuthor(e.target.value);reset()}}/></label>
          </>}
        </div>
        {byCode && code && invalid && <p role="alert">Comprueba los dígitos del ISBN.</p>}
        <p>Open Library recibirá los datos de búsqueda. El archivo se queda en tu equipo.</p>
        <button className="primary-btn" disabled={!!busy || invalid}><Search size={16}/> Buscar</button>
      </form>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {busy && <p role="status" className="lookup-busy"><LoaderCircle size={16}/>{busy}</p>}
      {!busy && matches && <div className="lookup-results">
        {!matches.length ? <p role="status">Sin coincidencias. Prueba otro título o busca por ISBN.</p> : <>
          <h3>Elige una edición</h3>
          {matches.map(item => <button key={item.edition} onClick={() => void run(item)}>
            <BookOpen size={19}/><span><strong>{item.title}</strong>
              <small>{[item.author, item.publisher, item.publicationDate].filter(Boolean).join(' · ')}</small>
              <small>{item.isbn ? 'ISBN ' + item.isbn : item.edition}</small>
            </span><ChevronRight size={17}/>
          </button>)}
          {!byCode && matches.some(m => m.editions > 1) && <p>Se muestra una edición por obra. Para localizar otra edición, busca su ISBN.</p>}
        </>}
      </div>}
      {!matches && !busy && !error && <p className="lookup-tip"><ArrowRight size={15}/> Si tienes el ISBN, úsalo para encontrar la edición exacta.</p>}
    </div>
  </>
}
