import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, GraduationCap, Globe2, ImagePlus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import type { Book, BookPatch, Status, Collection } from '../electron/types'
import { isbn, otherGenres, validPublication } from '../electron/metadata'
import { localDay, validDay } from '../electron/readingStats'
import { BookReadings } from './statistics/History'
import { GenrePicker } from './GenrePicker'
import { BookCover } from './BookCover'
import { MetadataFinder, PreviewCover } from './MetadataFinder'
import './metadata.css'

type Props = {
  book: Book
  genres: string[]
  update: (patch: BookPatch) => Promise<void>
  study: () => void
  timed:boolean
  read: () => void
  close: () => void
  refresh: () => Promise<void>
  chooseCover: () => Promise<boolean>
  busy: boolean
  collections: Collection[]
  setCollections: (ids: string[]) => Promise<void>
  remove: () => Promise<void>
}

export function BookDetails({book, update, study, timed, read, close, refresh, chooseCover, busy, genres, collections, setCollections, remove}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mutating, setMutating] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState<BookPatch>({})
  const [finding, setFinding] = useState(false)
  const assigned = collections.filter(c => !c.smart && c.bookIds.includes(book.id)).map(c => c.id)
  const locked = busy || mutating
  const run = async (action: () => Promise<void>) => {
    setMutating(true)
    setError('')
    try { await action() }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.') }
    finally { setMutating(false) }
  }
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  const edit = (values: BookPatch) => {
    setDraft(old => ({ ...old, ...values }))
    setMessage('')
    setError('')
  }
  const current: Book = { ...book, ...draft, pageCount: draft.pageCount === null ? undefined : draft.pageCount ?? book.pageCount,
    finishedOn: draft.finishedOn === null ? undefined : draft.finishedOn ?? book.finishedOn }
  const {title, author, genre, status, pageCount} = current
  const today = localDay()
  const date = draft.finishedOn !== undefined ? draft.finishedOn ?? '' : book.finishedOn ?? (book.status === 'Leído' ? '' : today)
  const invalidDate = status === 'Leído' && !!date && (!validDay(date) || date > today)
  const discrepancy = !title.trim() || !author.trim() ? 'Indica el título y el autor.' :
    current.isbn?.trim() && !isbn(current.isbn) ? 'Comprueba el ISBN de 10 o 13 dígitos.' :
    current.publicationDate && !validPublication(current.publicationDate) ? 'Usa AAAA, AAAA-MM o AAAA-MM-DD para la publicación.' :
    pageCount !== undefined && (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 999999) ? 'Indica entre 1 y 999999 páginas.' :
    invalidDate ? 'Elige una fecha de finalización válida hasta hoy.' : ''
  const save = async () => {
    const patch = { ...draft }
    if (status !== 'Leído') delete patch.finishedOn
    if (patch.genre !== undefined && !patch.genre.trim()) patch.genre = 'Sin categoría'
    if (Object.keys(patch).length) await update(patch)
    setDraft({})
    setMessage('Cambios guardados')
  }
  const exit = () => { if (!locked) { if (finding) setFinding(false); else close() } }
  const dirty = Object.keys(draft).length > 0

  return <dialog ref={dialog} className="book-editor" aria-labelledby="book-editor-heading"
    onCancel={e => {e.preventDefault();exit()}} onClick={e => {if (e.target === e.currentTarget) exit()}}>
    <div className="editor-body">
      <aside className="editor-side">
        <div className="editor-cover">
          {draft.metadataCover ? <PreviewCover bytes={draft.metadataCover}/> : <BookCover book={book} detail/>}
        </div>
        <div className="editor-caption"><strong>{book.format.toUpperCase()}</strong>{book.progress}% leído</div>
        <button className="tool-btn lookup-start" onClick={() => setFinding(true)} disabled={locked || finding}>
          <Globe2 size={16}/> Buscar en Open Library
        </button>
        <button className="tool-btn" onClick={() => void run(async () => {
          const previous = draft.metadataCover
          if (!previous || window.confirm('¿Descartar la portada seleccionada y elegir una imagen del equipo?')) {
            const changed = await chooseCover()
            if (changed && previous) edit({metadataCover:undefined})
          }
        })} disabled={locked || finding}><ImagePlus size={16}/> Cambiar portada</button>
        <button className="tool-btn" onClick={() => {
          if (window.confirm('Se volverán a extraer los datos y la portada del archivo. Se sustituirán los campos detectados y se descartarán los cambios sin guardar.')) void run(refresh)
        }} disabled={locked || finding}><RefreshCw size={15}/> Extraer del archivo</button>
        {book.openLibraryId && <small>Open Library · {book.openLibraryId}</small>}
        <button className="editor-delete" disabled={locked || finding} onClick={() => {
          if (window.confirm('¿Eliminar «' + book.title + '» de la biblioteca? Se borrarán la copia local, su portada, progreso, marcadores, notas, estadísticas y ficha de lectura. El archivo original se conservará.')) void run(remove)
        }}><Trash2 size={15}/> Eliminar de la biblioteca</button>
      </aside>

      <section className="editor-main">
        <header><h2 id="book-editor-heading">{finding ? 'Open Library' : 'Detalles del libro'}</h2>
          <button autoFocus aria-label="Cerrar" onClick={exit} disabled={locked}><X size={20}/></button>
        </header>
        {finding ? <MetadataFinder book={{...current,
          coverSource: draft.metadataCover ? 'custom' : current.coverSource}}
          close={() => setFinding(false)} apply={values => {
            edit(values)
            setFinding(false)
            setMessage('Revisa la selección y guarda los cambios.')
          }}/> : <>
          <div className="editor-scroll">
            <fieldset className="editor-fields" disabled={locked}>
              <label>Título<input value={title} maxLength={300} onChange={e => edit({title:e.target.value})}/></label>
              <label>Autor<input value={author} maxLength={300} onChange={e => edit({author:e.target.value})}/></label>
              <label>Editorial<input value={current.publisher ?? ''} maxLength={300} placeholder="Nombre de la editorial"
                onChange={e => edit({publisher:e.target.value})}/></label>
              <label>ISBN<input value={current.isbn ?? ''} maxLength={32} placeholder="ISBN-10 o ISBN-13"
                onChange={e => edit({isbn:e.target.value})}/></label>
              <label>Fecha de publicación<input value={current.publicationDate ?? ''} maxLength={10} placeholder="AAAA, AAAA-MM o AAAA-MM-DD"
                onChange={e => edit({publicationDate:e.target.value})}/></label>
              <label>Número de páginas<input type="number" min={1} max={999999} step={1} value={pageCount ?? ''}
                onChange={e => edit({pageCount:e.target.value ? Number(e.target.value) : null})}/></label>
              <GenrePicker genres={genres} primary={genre} extra={otherGenres(genre, current.additionalGenres)} edit={edit}/>
              <label className="wide">Sinopsis<textarea aria-label="Sinopsis" rows={4} maxLength={8000} value={current.synopsis ?? ''}
                placeholder="Escribe una sinopsis o búscala en Open Library." onChange={e => edit({synopsis:e.target.value})}/></label>
              <label>Estado<select aria-label="Estado" value={status} onChange={e => edit({status:e.target.value as Status})}>
                <option>Pendiente</option><option>En lectura</option><option>Leído</option>
              </select></label>
              {status === 'Leído' && <label>Fecha de finalización<input type="date" min="1000-01-01" max={today} value={date}
                onChange={e => edit({finishedOn:e.target.value || null})}/></label>}
              {status === 'Leído' && !date && <p className="wide">Añade la fecha para incluirlo en las estadísticas de ese año.</p>}
            </fieldset>
            <BookReadings book={book} disabled={locked||!!discrepancy} timed={timed} read={read}
              change={(patch,open)=>void run(async()=>{
                if (dirty) await save()
                await update(patch)
                setMessage('Historial actualizado')
                open?.()
              })}/>
            <fieldset className="editor-collections" disabled={locked}><legend>Colecciones</legend>
              {collections.length ? <><div>{collections.map(c => <label key={c.id}>
                <input type="checkbox" disabled={!!c.smart} checked={c.bookIds.includes(book.id)} onChange={e => void run(() =>
                  setCollections(e.target.checked ? [...assigned,c.id] : assigned.filter(id => id !== c.id)))}/>{c.name}{c.smart && ' · Automática'}</label>)}</div>
                <small>La selección se guarda automáticamente.{collections.some(c=>c.smart) && ' Las colecciones inteligentes dependen de sus filtros.'}</small></> : <small>Crea una colección desde la barra lateral para agrupar este libro.</small>}
            </fieldset>
          </div>
          {error || discrepancy ? <p className="editor-message dialog-error" role="alert">{error || discrepancy}</p>
            : message && <p className="editor-message" role="status"><Check size={14}/>{message}</p>}
          <div className="editor-actions">
            <button className="tool-btn" disabled={locked || !!discrepancy} onClick={() => void run(save)}>
              <Save size={16}/> Guardar cambios{dirty && <i aria-hidden="true"/>}</button>
            <button className="tool-btn" disabled={locked || !!discrepancy} onClick={() => void run(async () => {await save();study()})}>
              <GraduationCap size={17}/> Estudiar
            </button>
            <button className="primary-btn" disabled={locked || !!discrepancy || timed}
              title={timed?'Termina el temporizador para leer por ocio':undefined} onClick={() => void run(async () => {await save();read()})}>
              <BookOpen size={17}/> {book.location ? 'Continuar lectura' : 'Leer ahora'}
            </button>
          </div>
        </>}
      </section>
    </div>
  </dialog>
}
