import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Search, Plus, LayoutGrid, List, Heart, Clock3, Check, Upload, MoreHorizontal, Library, X, BookMarked } from 'lucide-react'
import type { Book, BookPatch, Status } from '../electron/types'
import { Reader } from './reader/Reader'

const filters = ['Todos', 'En lectura', 'Pendiente', 'Leído', 'Favoritos'] as const
type Filter = typeof filters[number]
const colors = ['#647b8d', '#876b91', '#9b7952', '#587b72', '#91494c', '#596c9a']
const coverColor = (book: Book) => colors[book.id.charCodeAt(0) % colors.length]

export default function App() {
  const [books, setBooks] = useState<Book[]>([])
  const [filter, setFilter] = useState<Filter>('Todos')
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [selectedId, setSelectedId] = useState<string>()
  const [readingId, setReadingId] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const selected = books.find(b => b.id === selectedId)
  const reading = books.find(b => b.id === readingId)
  const api = window.bookshelf

  useEffect(() => {
    let active = true
    if (!api) { setLoading(false); return }
    api.listBooks().then(result => { if (active) setBooks(result) }).catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'No se pudo cargar la biblioteca.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api])
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !readingId) { event.preventDefault(); searchRef.current?.focus() }
      if (event.key === 'Escape' && !readingId) setSelectedId(undefined)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [readingId])

  const genres = useMemo(() => Array.from(new Set(books.map(b => b.genre))).sort((a,b) => a.localeCompare(b)), [books])
  const visible = useMemo(() => books.filter(book => {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const matches = normalize(book.title + ' ' + book.author + ' ' + book.genre).includes(normalize(query))
    return matches && (!genre || genre === book.genre) && (filter === 'Todos' || (filter === 'Favoritos' ? book.favorite : book.status === filter))
  }), [books, filter, query, genre])
  const counts = { all: books.length, reading: books.filter(b => b.status === 'En lectura').length, done: books.filter(b => b.status === 'Leído').length }

  const importFiles = async () => {
    if (!api || importing) return
    setImporting(true)
    setError('')
    try {
      const result = await api.importBooks()
      setBooks(result.books)
      setFilter('Todos')
      setGenre('')
      setQuery('')
      if (result.errors.length) setError(result.errors.join('\n'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron importar los libros.')
    } finally { setImporting(false) }
  }
  const update = async (id: string, patch: BookPatch) => {
    if (!api) return
    try {
      const result = await api.updateBook(id, patch)
      setBooks(prev => prev.map(b => b.id === id ? result : b))
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.') }
  }
  const startReading = (book: Book) => {
    setSelectedId(undefined)
    setReadingId(book.id)
    setError('')
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><span>Book<span className="brand-light">Shelf</span></span></div>
      <div className="side-label">BIBLIOTECA</div>
      <nav>
        {filters.map((item, index) => {
          const Icon = [Library, BookOpen, Clock3, Check, Heart][index]
          const label = ['Todos los libros', 'En lectura', 'Por leer', 'Leídos', 'Favoritos'][index]
          const count = [counts.all, counts.reading, books.filter(b=>b.status==='Pendiente').length, counts.done, books.filter(b=>b.favorite).length][index]
          return <button key={item} title={label} className={'nav-item ' + (filter === item ? 'active' : '')} onClick={() => setFilter(item)}><Icon size={17}/> {label}<span>{count}</span></button>
        })}
      </nav>
      <div className="sidebar-bottom"><div className="storage-icon"><BookOpen size={17}/></div><div><strong>Tu biblioteca</strong><small>Almacenamiento local</small></div><span className="online-dot"/></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb">Mi biblioteca <span>/</span> <b>{filter}</b></div><div className="top-actions"><div className="search"><Search size={16}/><input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar libros, autores..."/><kbd>Ctrl K</kbd></div></div></header>
      <section className="content">
        <div className="welcome"><div><h1>Tu biblioteca<span>.</span></h1><p>Organiza tus libros y continúa donde lo dejaste.</p></div><button className="primary-btn" disabled={!api || importing} onClick={() => void importFiles()}><Plus size={17}/> {importing ? 'Importando…' : 'Añadir libros'}</button></div>
        {!api && <p className="library-notice">Esta es la vista previa web. Abre BookShelf con <code>npm run desktop</code> para importar y leer libros.</p>}
        {error && <div className="library-notice error" role="alert"><span>{error}</span><button aria-label="Cerrar aviso" onClick={()=>setError('')}><X size={17}/></button></div>}
        <div className="stats">
          <div className="stat-card"><div className="stat-icon blue"><Library size={18}/></div><div><small>EN TU BIBLIOTECA</small><strong>{counts.all}<i> libros</i></strong></div></div>
          <div className="stat-card"><div className="stat-icon amber"><BookOpen size={18}/></div><div><small>EN PROGRESO</small><strong>{counts.reading}<i> libros</i></strong></div></div>
          <div className="stat-card"><div className="stat-icon green"><Check size={18}/></div><div><small>COMPLETADOS</small><strong>{counts.done}<i> libros</i></strong></div></div>
        </div>
        <div className="section-head"><div><h2>Tu colección</h2><p>{visible.length} títulos en esta vista</p></div><div className="collection-tools"><select aria-label="Filtrar por género" className="tool-btn" value={genre} onChange={event=>setGenre(event.target.value)}><option value="">Todos los géneros</option>{genres.map(item=><option key={item}>{item}</option>)}</select><div className="view-toggle"><button title="Cuadrícula" aria-label="Cuadrícula" className={view === 'grid' ? 'chosen' : ''} onClick={() => setView('grid')}><LayoutGrid size={16}/></button><button title="Lista" aria-label="Lista" className={view === 'list' ? 'chosen' : ''} onClick={() => setView('list')}><List size={16}/></button></div></div></div>
        {loading ? <div className="empty" role="status">Cargando biblioteca…</div> : visible.length ? <div className={view === 'grid' ? 'book-grid' : 'book-list'}>{visible.map(book => <article className={view === 'grid' ? 'book-card' : 'book-row'} key={book.id} onDoubleClick={()=>startReading(book)}>
          <button className="cover-wrap cover-button" aria-label={'Detalles de ' + book.title} onClick={()=>setSelectedId(book.id)}>
            <div className="book-cover" style={{ background: 'linear-gradient(145deg, ' + coverColor(book) + ', #18232b)' }}><div className="cover-shine"/><div className="cover-brand">{book.format.toUpperCase()}</div><div className="cover-title">{book.title}</div><div className="cover-author">{book.author}</div></div>
          </button>
          <div className="book-info"><div className="book-title" title={book.title}>{book.title}</div><div className="book-author">{book.author}</div><div className="book-meta"><span className={'status '+(book.status === 'Leído' ? 'done' : book.status === 'En lectura' ? 'reading' : '')}>{book.status}</span><span>{book.format.toUpperCase()}</span></div>{book.progress > 0 && <div className="progress" title={book.progress + '%'}><span style={{width: book.progress+'%'}}/></div>}<button className="read-card" onClick={()=>startReading(book)}><BookOpen size={14}/> {book.location ? 'Continuar lectura' : 'Leer'}</button></div>
          <button className={'card-favorite ' + (book.favorite ? 'is-favorite' : '')} aria-label={book.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} onClick={()=>void update(book.id,{favorite:!book.favorite})}><Heart size={16} fill={book.favorite ? 'currentColor':'none'}/></button>
          <button className="more-btn" title="Detalles" aria-label="Detalles" onClick={() => setSelectedId(book.id)}><MoreHorizontal size={17}/></button>
        </article>)}</div> : <div className="empty"><BookMarked size={38}/><h3>{books.length ? 'No hay libros que coincidan' : 'Tu biblioteca está vacía'}</h3><p>{books.length ? 'Prueba otra búsqueda o cambia el filtro.' : 'Importa tus archivos EPUB o PDF para empezar a leer.'}</p>{!books.length && <button className="primary-btn" disabled={!api || importing} onClick={() => void importFiles()}><Upload size={16}/> Importar libros</button>}</div>}
      </section>
    </main>
    {selected && <div className="modal-backdrop" onClick={() => setSelectedId(undefined)}><div className="detail-modal" role="dialog" aria-modal="true" aria-label="Detalles del libro" onClick={event => event.stopPropagation()}>
      <button className="modal-close" aria-label="Cerrar" onClick={() => setSelectedId(undefined)}>×</button>
      <div className="modal-cover" style={{background: coverColor(selected)}}>{selected.title}</div>
      <div className="modal-copy"><h2>{selected.title}</h2><p>{selected.author} · {selected.format.toUpperCase()}</p>
        <label>Título<input key={selected.id+'title'} defaultValue={selected.title} onBlur={event=>void update(selected.id,{title:event.target.value})}/></label>
        <label>Autor<input key={selected.id+'author'} defaultValue={selected.author} onBlur={event=>void update(selected.id,{author:event.target.value})}/></label>
        <label>Género<input key={selected.id+'genre'} defaultValue={selected.genre} onBlur={event=>void update(selected.id,{genre:event.target.value})}/></label>
        <label>Estado<select value={selected.status} onChange={event => {const status = event.target.value as Status; void update(selected.id,{status})}}><option>Pendiente</option><option>En lectura</option><option>Leído</option></select></label>
        <p>Progreso guardado: {selected.progress}%</p>
        <button className="primary-btn full" onClick={()=>startReading(selected)}><BookOpen size={17}/> {selected.location ? 'Continuar lectura' : 'Leer ahora'}</button>
      </div>
    </div></div>}
    {reading && <Reader key={reading.id} book={reading} onClose={()=>setReadingId(undefined)} onPosition={patch=>{void update(reading.id,patch)}}/>}
    {reading && error && <div className="reader-save-error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Cerrar aviso"><X size={15}/></button></div>}
  </div>
}
