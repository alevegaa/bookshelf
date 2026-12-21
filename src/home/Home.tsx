import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookMarked, BookOpen, Check, ChevronLeft, ChevronRight, Clock3, Flame,
  Heart, History, MoreHorizontal, Plus, Shuffle } from 'lucide-react'
import type { Book, LibraryApi } from '../../electron/types'
import { homeSections, randomBook, type HomeActivity } from '../../electron/home'
import { emptyHistory, summarize } from '../../electron/readingStats'
import { BookCover } from '../BookCover'
import { ReadingGoal } from '../statistics/ReadingGoal'
import { count, duration } from '../statistics/format'
import { useReadingHistory } from '../statistics/useReadingHistory'
import './home.css'

type BookActions = {
  read: (book: Book) => void
  details: (id: string) => void
  toggleFavorite: (book: Book) => void
}
type Props = BookActions & {
  books: Book[]
  api?: LibraryApi
  reading: boolean
  importing: boolean
  addBooks: () => void
  browse: (filter: 'Todos' | 'Pendiente' | 'Favoritos') => void
  statistics: () => void
}

function BookTools({ book, actions }: { book: Book; actions: BookActions }) {
  const title = book.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'
  return <>
    <button className="home-icon home-heart" onClick={() => actions.toggleFavorite(book)} title={title}
      aria-label={title + ' · ' + book.title} aria-pressed={book.favorite}>
      <Heart size={16} fill={book.favorite ? 'currentColor' : 'none'}/>
    </button>
    <button className="home-icon" onClick={() => actions.details(book.id)}
      title="Detalles" aria-label={'Detalles de ' + book.title}><MoreHorizontal size={17}/></button>
  </>
}

function Featured({ books, actions, reading }: { books: Book[]; actions: BookActions; reading: boolean }) {
  const [selected, setSelected] = useState<string>()
  useEffect(() => { if (reading) setSelected(undefined) }, [reading])
  const index = Math.max(0, books.findIndex(book => book.id === selected))
  const book = books[index]
  const resume = book.status === 'En lectura'
  const heading = resume ? 'Continuar leyendo' : book.status === 'Pendiente' ? 'Tu próxima lectura' : 'Volver a leer'
  const move = (step: number) => setSelected(books[(index + step + books.length) % books.length].id)
  const position = book.location
  return <section className="home-feature" aria-label={heading}>
    <div className="feature-copy">
      <div className="feature-heading">
        <h2><BookMarked size={16}/> {heading}</h2>
        {books.length > 1 && <div className="feature-pager">
          <button className="home-icon" aria-label="Libro anterior" onClick={() => move(-1)}><ChevronLeft size={16}/></button>
          <span>{index + 1} / {books.length}</span>
          <button className="home-icon" aria-label="Libro siguiente" onClick={() => move(1)}><ChevronRight size={16}/></button>
        </div>}
      </div>
      <div className="feature-info" aria-live="polite">
        <h3 title={book.title}>{book.title}</h3>
        <p title={book.author}>{book.author}</p>
        {resume ? <div className="feature-progress">
          <div className="progress"><span style={{width: book.progress + '%'}}/></div>
          <div><span>{book.progress}% leído</span>
            <span>{position && position.kind !== 'epub' ? 'Página ' + position.page : (book.sourceFormat??book.format).toUpperCase()}</span></div>
        </div> : <div className="feature-format">{(book.sourceFormat??book.format).toUpperCase()} · {book.genre}</div>}
      </div>
      <div className="feature-buttons">
        <button className="primary-btn" onClick={() => actions.read(book)}>
          <BookOpen size={16}/> {resume ? 'Continuar lectura' : book.location ? 'Abrir libro' : 'Empezar a leer'}
        </button>
        <BookTools book={book} actions={actions}/>
      </div>
    </div>
    <button key={book.id} className="feature-art" aria-label={'Leer ' + book.title} onClick={() => actions.read(book)}>
      <BookCover book={book}/>
    </button>
  </section>
}

function Shelf({ title, books, actions, browse, empty }: {
  title: string; books: Book[]; actions: BookActions; browse: () => void; empty?: string
}) {
  const rail = useRef<HTMLElement>(null)
  const [size, setSize] = useState(4)
  const [offset, setOffset] = useState(0)
  // Mount only visible covers. A library may contain thousands of local images.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize(Math.max(2, Math.min(6, Math.floor((entry.contentRect.width + 16) / 140))))
    })
    observer.observe(rail.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { setOffset(0) }, [books[0]?.id])
  const end = Math.max(0, books.length - size)
  const start = Math.min(end, offset)
  return <section className="home-shelf" ref={rail} aria-label={title}>
    <header>
      <h2>{title}</h2>
      {!!books.length && <div className="shelf-links">
        <button className="home-link" aria-label={'Ver todos · ' + title} onClick={browse}>Ver todos <ArrowRight size={14}/></button>
        {end > 0 && <>
          <button className="home-icon" aria-label={'Anteriores · ' + title} disabled={!start}
            onClick={() => setOffset(Math.max(0, start - size))}><ChevronLeft size={16}/></button>
          <button className="home-icon" aria-label={'Siguientes · ' + title} disabled={start === end}
            onClick={() => setOffset(Math.min(end, start + size))}><ChevronRight size={16}/></button>
        </>}
      </div>}
    </header>
    {books.length ? <div className="home-books" style={{ gridTemplateColumns: 'repeat(' + size + ', minmax(0,1fr))' }}>
      {books.slice(start, start + size).map(book => <article key={book.id}>
        <button className="shelf-book" title={book.title + ' · ' + book.author}
          aria-label={'Leer ' + book.title} onClick={() => actions.read(book)}>
          <BookCover book={book}/>
          <strong>{book.title}</strong>
          <span>{book.author}</span>
        </button>
        <div className="shelf-tools"><BookTools book={book} actions={actions}/></div>
      </article>)}
    </div> : <p className="shelf-empty">{empty}</p>}
  </section>
}

function RandomPick({ books, read }: Pick<Props, 'books' | 'read'>) {
  const [choice, setChoice] = useState(() => randomBook(books)?.id)
  const book = books.find(b => b.id === choice) ?? books[0]
  return <section className="home-panel random-pick" aria-label="Selección aleatoria">
    <header><h2><Shuffle size={17}/> Selección aleatoria</h2></header>
    <button className="random-book" onClick={() => read(book)} aria-label={'Leer ' + book.title}>
      <BookCover key={book.id} book={book}/>
      <div aria-live="polite">
        <strong title={book.title}>{book.title}</strong>
        <span title={book.author}>{book.author}</span>
        <small>{(book.sourceFormat??book.format).toUpperCase()} · {book.status}</small>
      </div>
    </button>
    <div className="random-actions">
      <button className="tool-btn" onClick={() => read(book)}><BookOpen size={15}/> Abrir libro</button>
      {books.length > 1 && <button className="home-link" onClick={() => setChoice(randomBook(books, book.id)?.id)}>
        <Shuffle size={14}/> Elegir otro
      </button>}
    </div>
  </section>
}

function dateLabel(day: string, today: string) {
  if (day === today) return 'Hoy'
  if (Date.parse(today) - Date.parse(day) === 86400000) return 'Ayer'
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return new Date(day + 'T12:00:00').toLocaleDateString('es-ES',
    { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' })
}

function Activity({ items, today, read }: {items: HomeActivity[]; today: string; read: Props['read']}) {
  return <section className="home-panel home-activity">
    <h2><History size={17}/> Actividad reciente</h2>
    {!items.length ? <p>Aquí verás lo que has leído cada día y los libros que termines.</p> :
      <ol>{items.map(({ book, day, finished, pages, ms }) => <li key={book.id + day}>
        <button onClick={() => read(book)} title={book.title}>
          <span className={finished ? 'activity-done' : 'activity-time'}>
            {finished ? <Check size={16}/> : <Clock3 size={15}/>}
          </span>
          <div>
            <strong>{book.title}</strong>
            <small>{[finished && 'Terminado', !!pages && count(pages, 'página'), !!ms && duration(ms)].filter(Boolean).join(' · ')}</small>
          </div>
          <time dateTime={day}>{dateLabel(day, today)}</time>
        </button>
      </li>)}</ol>}
  </section>
}

export const Home = memo(function Home(props: Props) {
  const { books, api, reading, importing, addBooks, browse, statistics } = props
  const { today, history, setHistory, error } = useReadingHistory(api, reading)
  const year = Number(today.slice(0, 4))
  const data = useMemo(() => history && summarize(books, history, year, today), [books, history, year, today])
  const sections = useMemo(() => homeSections(books, history ?? emptyHistory(), today), [books, history, today])
  const featured = sections.reading.length ? sections.reading : sections.pending.length ? sections.pending : sections.recent

  return <div className={'home-grid' + (!books.length ? ' home-first-run' : '')}>
    {books.length ? <Featured books={featured} reading={reading} actions={props}/> :
      <section className="home-feature home-welcome">
        <div className="feature-copy">
          <h2>Tu primer libro</h2>
          <h3>Empieza tu biblioteca</h3>
          <p>Importa tus archivos EPUB, PDF, CBR, CBZ, MOBI, AZW3, TXT o FB2 y empieza a leer en este equipo.</p>
          <button className="primary-btn" disabled={!api || importing} onClick={addBooks}>
            <Plus size={16}/>{importing ? 'Importando…' : 'Añadir libros'}
          </button>
        </div>
        <div className="welcome-books" aria-hidden="true"><i/><i/><i/></div>
      </section>}
    <div className="home-panel home-goal">
      {error ? <p role="alert">{error}</p> : data ? <>
        <ReadingGoal key={year} data={data} save={api && (async value => setHistory(await api.setReadingGoal(year, value)))}/>
        <div className="home-streak"><Flame size={17}/> Racha actual <strong>{count(data.streak, 'día')}</strong></div>
      </> : <p role="status">Cargando actividad…</p>}
      <button className="home-link" onClick={statistics}>Ver estadísticas <ArrowRight size={15}/></button>
    </div>
    {!!books.length && <>
      <div className="home-shelves">
        <Shelf title="Añadidos recientemente" books={sections.recent} actions={props} browse={() => browse('Todos')}/>
        <Shelf title="Lecturas pendientes" books={sections.pending} actions={props} browse={() => browse('Pendiente')}
          empty="Ya has empezado todos tus libros. Los nuevos aparecerán aquí."/>
        <Shelf title="Libros favoritos" books={sections.favorites} actions={props} browse={() => browse('Favoritos')}
          empty="Pulsa el corazón de una portada para añadirla a tus favoritos."/>
      </div>
      <RandomPick books={books} read={props.read}/>
      {history && !error && <Activity items={sections.activity} today={today} read={props.read}/>}
    </>}
  </div>
// Book position updates while reading should not rebuild the hidden shelves.
}, (previous, next) => previous.reading && next.reading)
