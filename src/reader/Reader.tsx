import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Plus, BookOpen, ListTree } from 'lucide-react'
import type { Book, BookPatch } from '../../electron/types'
import { EpubReader } from './EpubReader'
import { PdfReader } from './PdfReader'
import './reader.css'

export type Theme = 'light' | 'sepia' | 'dark'
export type SavePosition = (patch: BookPatch) => void
export interface ReaderProps { book: Book; onPosition: SavePosition; onClose: () => void }

export function Reader({ book, onPosition, onClose }: ReaderProps) {
  const [data, setData] = useState<ArrayBuffer>()
  const [error, setError] = useState('')
  const [theme, setTheme] = useState<Theme>('sepia')
  const [scale, setScale] = useState(100)
  const [tocOpen, setTocOpen] = useState(false)
  const [progress, setProgress] = useState(book.progress)
  const navigate = useRef<(direction: -1 | 1) => void>(() => {})
  const callback = useRef(onPosition)
  callback.current = onPosition

  useEffect(() => {
    let active = true
    if (!window.bookshelf) {
      setError('Abre BookShelf como aplicación de escritorio para leer tus archivos.')
      return
    }
    window.bookshelf.readBook(book.id).then(value => {
      if (active) setData(value)
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'No se pudo abrir el libro') })
    return () => { active = false }
  }, [book.id])
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(event.target.tagName)) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        navigate.current(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  const save: SavePosition = patch => {
    if (patch.progress !== undefined) setProgress(patch.progress)
    callback.current(patch)
  }
  return <section className={'reader-shell theme-' + theme}>
    <header className="reader-top">
      <button className="reader-button" onClick={onClose}><ArrowLeft size={18}/> Biblioteca</button>
      <div className="reader-heading"><BookOpen size={18}/><div><strong>{book.title}</strong><small>{book.format.toUpperCase()} · {book.author}</small></div></div>
      <div className="reader-tools">
        {book.format === 'epub' && <button className={'reader-button ' + (tocOpen ? 'active' : '')} onClick={() => setTocOpen(value => !value)} aria-label="Índice" title="Índice"><ListTree size={18}/></button>}
        <div className="reader-zoom">
          <button onClick={() => setScale(value => Math.max(70, value - 10))} disabled={scale <= 70} aria-label="Reducir tamaño"><Minus size={17}/></button>
          <span>{scale}%</span>
          <button onClick={() => setScale(value => Math.min(200, value + 10))} disabled={scale >= 200} aria-label="Aumentar tamaño"><Plus size={17}/></button>
        </div>
        <select aria-label="Tema de lectura" value={theme} onChange={event => setTheme(event.target.value as Theme)}>
          <option value="light">Claro</option><option value="sepia">Sepia</option><option value="dark">Oscuro</option>
        </select>
      </div>
    </header>
    <div className="reader-body">
      {error ? <div className="reader-message" role="alert"><h2>No se pudo abrir el libro</h2><p>{error}</p><button className="reader-button" onClick={onClose}>Volver a la biblioteca</button></div> :
        !data ? <div className="reader-message" role="status">Abriendo libro…</div> :
        book.format === 'epub' ? <EpubReader book={book} data={data} theme={theme} scale={scale} tocOpen={tocOpen} navigate={navigate} onPosition={save}/> :
          <PdfReader book={book} data={data} scale={scale} navigate={navigate} onPosition={save}/>}
    </div>
    <footer className="reader-footer">
      <button className="reader-button" onClick={() => navigate.current(-1)}><ChevronLeft size={18}/> Anterior</button>
      <div className="reader-progress"><span className="reader-track"><i style={{width: progress + '%'}}/></span><strong>{progress}%</strong></div>
      <button className="reader-button" onClick={() => navigate.current(1)}>Siguiente <ChevronRight size={18}/></button>
    </footer>
  </section>
}
