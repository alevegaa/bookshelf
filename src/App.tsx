import { useMemo, useRef, useState } from 'react'
import { BookOpen, Search, Plus, LayoutGrid, List, Heart, Clock3, Check, BookMarked, Settings, ChevronDown, SlidersHorizontal, Upload, MoreHorizontal, Library, Sparkles } from 'lucide-react'

type Book = { id: number; title: string; author: string; genre: string; status: 'Pendiente' | 'En lectura' | 'Leído'; color: string; cover: string; progress: number; favorite?: boolean }
const initialBooks: Book[] = [
  { id: 1, title: 'Dune', author: 'Frank Herbert', genre: 'Ciencia ficción', status: 'En lectura', color: '#c58a43', cover: 'DUNE', progress: 38, favorite: true },
  { id: 2, title: '1984', author: 'George Orwell', genre: 'Distopía', status: 'Leído', color: '#9e4445', cover: '1984', progress: 100 },
  { id: 3, title: 'El nombre del viento', author: 'Patrick Rothfuss', genre: 'Fantasía', status: 'Pendiente', color: '#587b72', cover: 'EL NOMBRE\nDEL VIENTO', progress: 0 },
  { id: 4, title: 'Fundación', author: 'Isaac Asimov', genre: 'Ciencia ficción', status: 'Pendiente', color: '#596c9a', cover: 'FUNDACIÓN', progress: 0 },
  { id: 5, title: 'Clean Code', author: 'Robert C. Martin', genre: 'Tecnología', status: 'En lectura', color: '#667b87', cover: 'CLEAN\nCODE', progress: 62 },
  { id: 6, title: 'La sombra del viento', author: 'Carlos Ruiz Zafón', genre: 'Misterio', status: 'Leído', color: '#795c51', cover: 'LA SOMBRA\nDEL VIENTO', progress: 100, favorite: true },
  { id: 7, title: 'Neuromante', author: 'William Gibson', genre: 'Ciencia ficción', status: 'Pendiente', color: '#77618d', cover: 'NEUROMANTE', progress: 0 },
  { id: 8, title: 'Sapiens', author: 'Yuval Noah Harari', genre: 'Ensayo', status: 'Pendiente', color: '#9b7952', cover: 'SAPIENS', progress: 0 }
]
const filters = ['Todos', 'En lectura', 'Pendiente', 'Leído', 'Favoritos'] as const

export default function App() {
  const [books, setBooks] = useState(initialBooks)
  const [filter, setFilter] = useState<string>('Todos')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [selected, setSelected] = useState<Book | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const visible = useMemo(() => books.filter(b => {
    const matches = (b.title + b.author + b.genre).toLowerCase().includes(query.toLowerCase())
    return matches && (filter === 'Todos' || (filter === 'Favoritos' ? b.favorite : b.status === filter))
  }), [books, filter, query])
  const counts = { all: books.length, reading: books.filter(b => b.status === 'En lectura').length, done: books.filter(b => b.status === 'Leído').length }
  const importFiles = (files: FileList | null) => {
    if (!files) return
    const additions: Book[] = Array.from(files).filter(f => /\.(epub|pdf)$/i.test(f.name)).map((f, i) => ({
      id: Date.now() + i, title: f.name.replace(/\.(epub|pdf)$/i, ''), author: 'Autor desconocido',
      genre: f.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Sin categoría',
      status: 'Pendiente', color: ['#647b8d', '#876b91', '#9b7952', '#587b72'][i % 4],
      cover: f.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'EPUB', progress: 0
    }))
    setBooks(prev => [...additions, ...prev])
    setFilter('Todos')
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><span>Book<span className="brand-light">Shelf</span></span></div>
      <div className="side-label">BIBLIOTECA</div>
      <nav>
        <button className={filter === 'Todos' ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('Todos')}><Library size={17}/> Todos los libros <span>{counts.all}</span></button>
        <button className={filter === 'En lectura' ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('En lectura')}><BookOpen size={17}/> En lectura <span>{counts.reading}</span></button>
        <button className={filter === 'Pendiente' ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('Pendiente')}><Clock3 size={17}/> Por leer</button>
        <button className={filter === 'Leído' ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('Leído')}><Check size={17}/> Leídos <span>{counts.done}</span></button>
        <button className={filter === 'Favoritos' ? 'nav-item active' : 'nav-item'} onClick={() => setFilter('Favoritos')}><Heart size={17}/> Favoritos</button>
      </nav>
      <div className="side-divider"/>
      <div className="side-label">TU ESPACIO</div>
      <button className="nav-item muted" onClick={() => setFilter('Todos')}><BookMarked size={17}/> Colecciones</button>
      <button className="nav-item muted"><Sparkles size={17}/> Estadísticas</button>
      <div className="sidebar-bottom"><div className="storage-icon"><BookOpen size={17}/></div><div><strong>Tu biblioteca</strong><small>Almacenamiento local</small></div><span className="online-dot"/></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb">Mi biblioteca <span>/</span> <b>{filter}</b></div><div className="top-actions"><div className="search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar libros, autores..."/><kbd>⌘ K</kbd></div><button className="avatar">A</button></div></header>
      <section className="content">
        <div className="welcome"><div><div className="eyebrow"><span/> TU RINCÓN DE LECTURA</div><h1>Tu biblioteca<span>.</span></h1><p>Todos tus mundos, reunidos en un solo lugar.</p></div><button className="primary-btn" onClick={() => fileInput.current?.click()}><Plus size={17}/> Añadir libros</button><input ref={fileInput} type="file" accept=".epub,.pdf" multiple hidden onChange={e => importFiles(e.target.files)}/></div>
        <div className="stats">
          <div className="stat-card"><div className="stat-icon blue"><Library size={18}/></div><div><small>EN TU BIBLIOTECA</small><strong>{counts.all}<i> libros</i></strong></div><span className="stat-note">Colección total</span></div>
          <div className="stat-card"><div className="stat-icon amber"><BookOpen size={18}/></div><div><small>EN PROGRESO</small><strong>{counts.reading}<i> libros</i></strong></div><span className="stat-note">Sigues leyendo</span></div>
          <div className="stat-card"><div className="stat-icon green"><Check size={18}/></div><div><small>COMPLETADOS</small><strong>{counts.done}<i> libros</i></strong></div><span className="stat-note">Lecturas terminadas</span></div>
        </div>
        <div className="section-head"><div><h2>Tu colección</h2><p>{visible.length} títulos en esta vista</p></div><div className="collection-tools"><button className="tool-btn"><SlidersHorizontal size={15}/> Filtrar <ChevronDown size={14}/></button><div className="view-toggle"><button className={view === 'grid' ? 'chosen' : ''} onClick={() => setView('grid')}><LayoutGrid size={16}/></button><button className={view === 'list' ? 'chosen' : ''} onClick={() => setView('list')}><List size={16}/></button></div></div></div>
        {visible.length ? <div className={view === 'grid' ? 'book-grid' : 'book-list'}>{visible.map(book => <article className={view === 'grid' ? 'book-card' : 'book-row'} key={book.id} onClick={() => setSelected(book)}>
          <div className="cover-wrap"><div className="book-cover" style={{ background: `linear-gradient(145deg, ${book.color}, #18232b)` }}><div className="cover-shine"/><div className="cover-brand">BIBLIOTECA PERSONAL</div><div className="cover-title">{book.cover.split('\n').map((line, i) => <span key={i}>{line}</span>)}</div><div className="cover-author">{book.author}</div><div className="cover-bottom">B · S</div></div>{book.favorite && <span className="favorite"><Heart size={13} fill="currentColor"/></span>}</div>
          <div className="book-info"><div className="book-title">{book.title}</div><div className="book-author">{book.author}</div><div className="book-meta"><span className={'status '+(book.status === 'Leído' ? 'done' : book.status === 'En lectura' ? 'reading' : '')}>{book.status}</span><span>{book.genre}</span></div>{book.progress > 0 && book.progress < 100 && <div className="progress"><span style={{width: book.progress+'%'}}/></div>}</div><button className="more-btn" onClick={e => {e.stopPropagation(); setSelected(book)}}><MoreHorizontal size={17}/></button>
        </article>)}</div> : <div className="empty"><BookOpen size={30}/><h3>No hay libros aquí todavía</h3><p>Prueba otra búsqueda o añade un EPUB o PDF a tu biblioteca.</p><button className="primary-btn" onClick={() => fileInput.current?.click()}><Upload size={16}/> Importar libros</button></div>}
      </section>
    </main>
    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><div className="detail-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)}>×</button><div className="modal-cover" style={{background: selected.color}}>{selected.cover.replace('\n',' ')}</div><div className="modal-copy"><small>DETALLES DEL LIBRO</small><h2>{selected.title}</h2><p>{selected.author}</p><label>Estado de lectura</label><select value={selected.status} onChange={e => {const status = e.target.value as Book['status']; setSelected({...selected,status}); setBooks(bs => bs.map(b => b.id === selected.id ? {...b,status,progress: status === 'Leído' ? 100 : status === 'Pendiente' ? 0 : Math.max(1,b.progress)} : b))}}><option>Pendiente</option><option>En lectura</option><option>Leído</option></select><label>Progreso · {selected.progress}%</label><input type="range" min="0" max="100" value={selected.progress} onChange={e => {const progress = Number(e.target.value); const status = progress === 100 ? 'Leído' : progress > 0 ? 'En lectura' : 'Pendiente'; setSelected({...selected,progress,status}); setBooks(bs => bs.map(b => b.id === selected.id ? {...b,progress,status} : b))}}/><button className="primary-btn full" onClick={() => setSelected(null)}>Guardar cambios</button></div></div></div>}
  </div>
}