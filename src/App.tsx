import { ProfilePage, Milestone } from './profile/ProfilePage'
import { Avatar } from './profile/Editor'
import { Landscape } from './profile/Landscape'
import { emptyProfile, levelFor } from '../electron/profile'
import { LibraryBig, ChevronRight } from 'lucide-react'
import { Organizer } from './Organizer'
import { Layers } from 'lucide-react'
import type { Scan, FolderCommand } from '../electron/types'
import { ContentSearch } from './search/ContentSearch'
import { ScanSearch } from 'lucide-react'
import type { Location } from '../electron/types'
import { paceFor } from '../electron/pace'
import { resolveCollections } from '../electron/collections'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { House, ChartColumn, Trophy, Timer, GraduationCap, BookOpen, Search, Plus, LayoutGrid, List, Heart, Clock3, Check, Upload, MoreHorizontal, Library, X, BookMarked, Folder, FolderPlus, ListFilter, Settings2, ListMinus, CheckSquare, Square, Star, ArrowDown, ArrowUp } from 'lucide-react'
import type { Annotation, Book, BookPatch, BookQuote, ReadingJournal, DuplicateImport, Collection, CollectionDraft, UpdateStatus } from '../electron/types'
import { formatBookRating } from '../electron/types'
import { sortBooks, bookSortOptions, parseBookSort, getBookSortOption, reverseBookSort, isAscendingBookSort } from '../electron/librarySort'
import type { BookSort } from '../electron/librarySort'
import { ImportNotice, MatchReview } from './Duplicates'
import { Achievements, AchievementToast } from './achievements/Achievements'
import { useAchievements } from './achievements/useAchievements'
import { Home } from './home/Home'
import { Statistics } from './statistics/Statistics'
import { Reader } from './reader/Reader'
import { StudyCenter } from './learning/StudyCenter'
import { StudyTimer, useStudyTimer } from './study/StudyTimer'
import { studyBlocked } from '../electron/study'
import { BookDetails } from './BookDetails'
import { ReadingJournalDialog } from './ReadingJournalDialog'
import { CollectionDialog } from './CollectionDialog'
import { SettingsDialog } from './SettingsDialog'
import { useLibraryTheme } from './libraryTheme'
import { BookCover } from './BookCover'
import { inspectBook } from './metadata'
import { MetadataNotice, useOnlineMetadata } from './OnlineMetadata'
import { bookGenres, standardGenres } from '../electron/genres'

const filters = ['Todos', 'En lectura', 'Pendiente', 'Leído', 'Favoritos'] as const
type Filter = typeof filters[number]
type Page = 'home' | 'library' | 'statistics' | 'achievements' | 'learn' | 'search' | 'organize' | 'profile'
const metadataTasks = new Set<string>()
const sortStorageKey='bookshelf.library.sort'
const loadBookSort=():BookSort=>{try{return parseBookSort(localStorage.getItem(sortStorageKey))}catch{return 'recent'}}

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const home = page === 'home'
  const [settings,setSettings]=useState(false)
  const [updates, setUpdates] = useState<UpdateStatus>()
  const [books, setBooks] = useState<Book[]>([])
  const [savedCollections,setCollections]=useState<Collection[]>([])
  const collections = useMemo(() => resolveCollections(savedCollections, books), [savedCollections, books])
  const [collectionId,setCollectionId]=useState<string>()
  const [removing,setRemoving]=useState(false)
  const [removeIds,setRemoveIds]=useState<string[]>([])
  const [removeBusy,setRemoveBusy]=useState(false)
  const [collectionEditor,setCollectionEditor]=useState<{id?:string;initialIds:string[]}>()
  const deletedBooks=useRef(new Set<string>())
  const activeCollection=collections.find(c=>c.id===collectionId)
  const members = useMemo(() => activeCollection && new Set(activeCollection.bookIds), [activeCollection])
  const [filter, setFilter] = useState<Filter>('Todos')
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [bookSort,setBookSort]=useState<BookSort>(loadBookSort)
  const ascendingSort=isAscendingBookSort(bookSort)
  const sortDirectionLabel=ascendingSort?'Orden ascendente':'Orden descendente'
  useEffect(()=>{try{localStorage.setItem(sortStorageKey,bookSort)}catch{/* optional */}},[bookSort])
  const [view, setView] = useState<'grid' | 'list' | 'shelf'>(() => {
    try {
      const mode = localStorage.getItem('bookshelf.library.view')
      if (mode === 'list' || mode === 'shelf') return mode
    } catch { /* optional */ }
    return 'grid'
  })
  useEffect(()=>{try{localStorage.setItem('bookshelf.library.view',view)}catch{/* optional */}},[view])
  const [journalId,setJournalId]=useState<string>()
  const [journalPending,setJournalPending]=useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [consult,setConsult]=useState<Location>()
  const [readingId, setReadingId] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [copies,setCopies] = useState<string[][]>([])
  const [duplicates,setDuplicates] = useState<DuplicateImport[]>([])
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [metadataBusy,setMetadataBusy]=useState(false)
  const [detailRevision,setDetailRevision]=useState(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const journalBook=books.find(b=>b.id===journalId)
  const selected = books.find(b => b.id === selectedId)
  const reading = books.find(b => b.id === readingId)
  const api = window.bookshelf
  const [scan,setScan]=useState<Scan>({folders:[],found:[]})
  const [folderBusy,setFolderBusy]=useState(false)
  const [folderError,setFolderError]=useState('')
  useEffect(()=>{
    if(!api||folderBusy)return
    let disposed=false
    let next:ReturnType<typeof setTimeout>
    const poll=async()=>{
      try{
        const result=await api.folders({type:'scan'})
        if(!disposed){setScan(result);setFolderError('')}
      }catch{if(!disposed)setFolderError('No se pudieron revisar las carpetas.')}
      if(!disposed)next=setTimeout(poll,30000)
    }
    void poll()
    return ()=>{disposed=true;clearTimeout(next)}
  },[api,folderBusy])
  const folderAction=async(command:FolderCommand)=>{
    if(!api)return ''
    setFolderBusy(true)
    if(command.type==='import')setImporting(true)
    try{
      const {result,...fresh}=await api.folders(command)
      setScan(fresh)
      if(!result)return command.type==='scan'?'Carpetas revisadas.':''
      setBooks(result.books)
      setCollections(result.collections)
      online.imported(result.books)
      const notice=(result.books.length-books.length)+' añadidos · '+result.duplicates.length+' duplicados omitidos'
      if(result.errors.length)throw new Error([notice,...result.errors].join('\n'))
      return notice
    }finally{
      setFolderBusy(false)
      if(command.type==='import')setImporting(false)
    }
  }
  const awards = useAchievements(api)
  const appearance = useLibraryTheme(awards.snapshot?.unlocked)
  const [profile,setProfile] = useState(emptyProfile)
  const [profileError,setProfileError] = useState('')
  useEffect(()=>{
    let active=true
    void api?.getProfile().then(p=>{if(active)setProfile(p)}).catch(()=>{
      if(active)setProfileError('No se pudo leer el perfil. Puedes guardar uno nuevo desde Editar perfil.')
    })
    return ()=>{active=false}
  },[api])
  const wallpaper = (home || page==='library') && profile.background!=='plain'
  const study = useStudyTimer(api)
  const openStudy = () => study.setOpen(true)
  const [studyReader,setStudyReader]=useState(false)
  const [sourceMark,setSourceMark]=useState<Annotation>()
  const [practice,setPractice]=useState(false)
  const timed=!!study.state && study.state.phase!=='done'
  const studying=studyReader || timed
  useLayoutEffect(()=>{
    if (readingId && timed) setStudyReader(true)
    const purpose=readingId && studying ? 'study' : practice ? 'practice' : 'reading'
    void api?.setPurpose(purpose).catch(()=>setError('No se pudo cambiar el modo de lectura.'))
  },[api,readingId,studying,timed,practice])
  const showAward = !reading && !selected && !settings && !collectionEditor && !journalBook && !importing && !loading

  useEffect(() => {
    if (!api) return
    let received = false
    const unsubscribe = api.onUpdateStatus(state => {
      received = true
      setUpdates(state)
    })
    void api.getUpdateStatus().then(state => { if (!received) setUpdates(state) }).catch(() => {})
    return () => { received = true; unsubscribe() }
  }, [api])

  useEffect(() => {
    let active = true
    if (!api) { setLoading(false); return }
    Promise.all([api.listBooks(), api.listCollections(), api.identicalCopies()]).then(([result,groups,identical]) => {
      if (active) {setBooks(result);setCollections(groups);setCopies(identical)}
    }).catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'No se pudo cargar la biblioteca.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api])
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase()==='f'
        && !readingId && !collectionEditor && !selectedId && !journalId && api && !importing && !removeBusy) {
        event.preventDefault()
        if(page==='search') document.querySelector<HTMLInputElement>('.passage-input input')?.focus()
        else navigate('search')
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !readingId && !collectionEditor && !selectedId && !journalId) { event.preventDefault(); searchRef.current?.focus() }
      if (event.key === 'Escape' && !readingId && !collectionEditor && !selectedId && !journalId) searchRef.current?.blur()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [readingId,collectionEditor,selectedId,journalId,page,importing,removeBusy,api])

  const genres = useMemo(() => Array.from(new Set([...standardGenres,...books.flatMap(bookGenres)])).sort((a,b) => a.localeCompare(b)), [books])
  const visible = useMemo(() => page !== 'library' ? [] : sortBooks(books.filter(book => {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const matches = normalize([book.title, book.author, book.publisher, book.isbn, ...bookGenres(book)].join(' ')).includes(normalize(query)) ||
      (!!book.isbn && /^[\dXx -]+$/.test(query) && !!query.replace(/[ -]/g,'') && book.isbn.includes(query.replace(/[ -]/g,'').toUpperCase()))
    return (!members || members.has(book.id)) && matches && (!genre || bookGenres(book).includes(genre)) && (filter === 'Todos' || (filter === 'Favoritos' ? book.favorite : book.status === filter))
  }),bookSort), [page, books, filter, query, genre,members,bookSort])
  const counts = { all: books.length, reading: books.filter(b => b.status === 'En lectura').length, done: books.filter(b => b.status === 'Leído').length }

  const cancelRemove=()=>{setRemoving(false);setRemoveIds([])}
  const toggleRemove=(id:string)=>setRemoveIds(prev=>prev.includes(id)?prev.filter(item=>item!==id):[...prev,id])
  const removeSelected=async()=>{
    if(!api||!activeCollection||!removeIds.length||removeBusy)return
    setRemoveBusy(true);setError('')
    try{setCollections(await api.removeFromCollection(activeCollection.id,removeIds));cancelRemove()}catch(err){setError(err instanceof Error?err.message:'No se pudieron quitar los libros de la colección.')}finally{setRemoveBusy(false)}
  }
  const importFiles = async () => {
    if (!api || importing || removing) return
    const target=activeCollection?.id
    setImporting(true)
    setError('')
    try {
      const result = await api.importBooks(target)
      setDuplicates(result.duplicates)
      online.imported(result.books)
      setBooks(result.books)
      setCollections(result.collections)
      setFilter('Todos')
      setCollectionId(target)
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
  const replaceBook=(book:Book)=>setBooks(prev=>prev.map(b=>b.id===book.id?book:b))
  const online = useOnlineMetadata(api, books, !!readingId || importing || !!selectedId || loading, replaceBook)
  const saveJournal=async(id:string,journal:ReadingJournal)=>{
    if(!api)throw new Error('Biblioteca no disponible.')
    replaceBook(await api.updateBook(id,{journal}))
  }
  const appendQuote=async(id:string,quote:BookQuote)=>{
    if(!api)throw new Error('Biblioteca no disponible.')
    setJournalPending(true)
    try{replaceBook(await api.updateBook(id,{appendQuote:quote}))}finally{setJournalPending(false)}
  }
  const extract=async(book:Book,force=false)=>{
    if(!api||metadataTasks.has(book.id)||deletedBooks.current.has(book.id))return
    metadataTasks.add(book.id)
    try{
      let extracted
      try { extracted=await inspectBook(book) } catch(err) {
        if(force)throw err
        extracted={metadata:{},cover:null}
      }
      if(deletedBooks.current.has(book.id))return
      const result=await api.applyMetadata(book.id,extracted.metadata,extracted.cover,force)
      replaceBook(result)
      if(force)setDetailRevision(v=>v+1)
    }catch(err){
      if(!deletedBooks.current.has(book.id))setError(err instanceof Error?err.message:'No se pudieron extraer los metadatos.')
    }finally{metadataTasks.delete(book.id)}
  }
  useEffect(()=>{
    if(!api||loading||importing||readingId||settings)return
    const next=books.find(book=>!book.metadataScanned&&!metadataTasks.has(book.id)&&!deletedBooks.current.has(book.id))
    if(next)void extract(next)
  },[books,api,loading,importing,readingId,selectedId,settings])
  const refresh=async(book:Book)=>{setMetadataBusy(true);try{await extract(book,true)}finally{setMetadataBusy(false)}}
  const chooseCover = async (book: Book) => {
    if (!api) return false
    setMetadataBusy(true)
    try {
      const result = await api.chooseCover(book.id)
      if (!result || result.coverVersion === book.coverVersion) return false
      replaceBook(result)
      return true
    } finally { setMetadataBusy(false) }
  }
  const navigate = (next: Page, filter: Filter = 'Todos', collection?: string) => {
    cancelRemove()
    setDuplicates([])
    setPage(next)
    setCollectionId(collection)
    setFilter(filter)
    setGenre('')
    if(next!=='search')setQuery('')
    window.scrollTo(0, 0)
  }
  const selectCollection = (id: string) => navigate('library', 'Todos', id)
  const saveCollection=async(draft:CollectionDraft)=>{
    if(!api||!collectionEditor)return
    const result=await api.saveCollection(collectionEditor.id??null,draft)
    setCollections(result)
    const saved=result.find(c=>c.id===collectionEditor.id)||result.find(c=>c.name===draft.name.trim())
    if(saved)selectCollection(saved.id)
    setCollectionEditor(undefined)
  }
  const deleteCollection=async()=>{
    if(!api||!collectionEditor?.id)return
    setCollections(await api.deleteCollection(collectionEditor.id))
    if(collectionId===collectionEditor.id)setCollectionId(undefined)
    setCollectionEditor(undefined)
  }
  const setMembership=async(id:string,ids:string[])=>{
    if(api)setCollections(await api.setBookCollections(id,ids))
  }
  const deleteBook=async(id:string)=>{
    if(!api)return
    deletedBooks.current.add(id)
    try{
      const result=await api.deleteBook(id)
      setBooks(prev=>prev.filter(b=>b.id!==id))
      setCollections(result.collections)
      setSelectedId(undefined)
      if(result.warnings.length)setError(result.warnings.join('\n'))
    }catch(err){deletedBooks.current.delete(id);throw err}
  }
  const startReading = (book: Book) => {
    setStudyReader(false)
    setSourceMark(undefined)
    setSelectedId(undefined)
    if (page === 'statistics') navigate('library')
    setReadingId(book.id)
    setError('')
  }

  const studyBook = (book:Book, mark?:Annotation) => {
    setSelectedId(undefined)
    if (page === 'statistics') navigate('library')
    setStudyReader(true)
    setSourceMark(mark)
    setReadingId(book.id)
    setError('')
  }

  const notices = <>
    {!!duplicates.length && <ImportNotice books={books} duplicates={duplicates} details={setSelectedId} close={()=>setDuplicates([])}/>}
    {api && <MetadataNotice online={online}/>}
    {!api && <p className="library-notice">Esta es la vista previa web. Abre BookShelf con <code>npm run desktop</code> para importar y leer libros.</p>}
    {error && <div className="library-notice error" role="alert"><span>{error}</span><button aria-label="Cerrar aviso" onClick={()=>setError('')}><X size={17}/></button></div>}
  </>

  return <div className="app-shell" data-library-theme={appearance.base} data-custom-theme={appearance.style ? appearance.theme : undefined} style={appearance.style}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><span>Book<span className="brand-light">Shelf</span></span></div>
      <nav className="main-nav" aria-label="Principal">
        <button title="Inicio" className={'nav-item' + (home ? ' active' : '')}
          aria-current={home ? 'page' : undefined} disabled={importing || removeBusy}
          onClick={() => navigate('home')}><House size={17}/> Inicio</button>
        <button title="Buscar en libros" aria-label="Buscar en libros" aria-keyshortcuts="Control+Shift+F" className={'nav-item'+(page==='search'?' active':'')}
          aria-current={page==='search'?'page':undefined} disabled={!api||loading||importing||removeBusy}
          onClick={()=>navigate('search')}><ScanSearch size={17}/> Buscar en libros</button>
        <button title="Estadísticas" className={'nav-item' + (page === 'statistics' ? ' active' : '')}
          aria-current={page === 'statistics' ? 'page' : undefined} disabled={loading || importing || removeBusy}
          onClick={() => navigate('statistics')}><ChartColumn size={17}/> Estadísticas</button>
        <button title="Logros" aria-label="Logros" className={'nav-item' + (page === 'achievements' ? ' active' : '')}
          aria-current={page === 'achievements' ? 'page' : undefined} disabled={loading || importing || removeBusy}
          onClick={() => navigate('achievements')}><Trophy size={17}/> Logros
          {awards.snapshot && <span>{Object.keys(awards.snapshot.unlocked).length}</span>}</button>
        <div className="lc-nav">
          <button title="Centro de estudio" className={'nav-item'+(page==='learn'?' active':'')} disabled={!api||loading||importing||removeBusy}
            aria-current={page==='learn'?'page':undefined} onClick={()=>navigate('learn')}>
            <GraduationCap size={17}/> Centro de estudio
          </button>
          <button title="Modo de estudio" aria-label="Abrir temporizador" disabled={!api||!!readingId} onClick={openStudy}>
            <Timer size={16}/>{study.state && <span className="study-indicator"/>}
          </button>
        </div>
      </nav>
      <div className="side-label">BIBLIOTECA</div>
      <nav>
        {filters.map((item, index) => {
          const Icon = [Library, BookOpen, Clock3, Check, Heart][index]
          const label = ['Todos los libros', 'En lectura', 'Por leer', 'Leídos', 'Favoritos'][index]
          const count = [counts.all, counts.reading, books.filter(b=>b.status==='Pendiente').length, counts.done, books.filter(b=>b.favorite).length][index]
          const active = page === 'library' && !activeCollection && filter === item
          return <button key={item} title={label} className={'nav-item' + (active ? ' active' : '')}
            aria-current={active ? 'page' : undefined} disabled={removeBusy || importing}
            onClick={() => navigate('library', item)}><Icon size={17}/> {label}<span>{count}</span></button>
        })}
      </nav>
      <button title="Organizar" aria-label="Organizar" className={'nav-item'+(page==='organize'?' active':'')}
        disabled={!api||loading||importing||removeBusy} aria-current={page==='organize'?'page':undefined} onClick={()=>navigate('organize')}>
        <Layers size={17}/> Organizar {!!scan.found.length&&<span className="update-badge" title="Archivos detectados">{scan.found.length}</span>}
      </button>
      <div className="side-divider"/>
      <div className="collection-side-head"><span className="side-label">COLECCIONES</span><button className="sidebar-add" aria-label="Nueva colección" title="Nueva colección" disabled={!api||loading||importing||removing||removeBusy} onClick={()=>setCollectionEditor({initialIds:[]})}><FolderPlus size={18}/></button></div>
      <nav className="collection-nav" aria-label="Colecciones">
        {collections.map(c=><button key={c.id} title={c.name} className={'nav-item collection-nav-item '+(collectionId===c.id?'active':'')} disabled={removeBusy} onClick={()=>selectCollection(c.id)}>{c.smart ? <ListFilter size={17} aria-label="Inteligente"/> : <Folder size={17}/>}<span className="collection-nav-name">{c.name}</span><span>{c.bookIds.length}</span></button>)}
        {!collections.length&&<button className="collection-empty-link" disabled={!api||loading||importing||removing||removeBusy} onClick={()=>setCollectionEditor({initialIds:[]})}><Plus size={14}/> Crear colección</button>}
      </nav>
      <button className="nav-item" disabled={!api||importing||loading||removeBusy||!!readingId||!!selectedId||!!journalId||!!collectionEditor||metadataTasks.size>0} onClick={()=>setSettings(true)}>
        <Settings2 size={17}/> Configuración
        {updates?.phase === 'ready' && <span className="update-badge">Actualizar</span>}
      </button>
      <button className="sidebar-bottom profile-link" title="Mi perfil" aria-label="Mi perfil"
        aria-current={page==='profile'?'page':undefined} disabled={!api||loading||importing||removeBusy}
        onClick={()=>navigate('profile')}>
        <Avatar profile={profile}/><div><strong>{profile.name}</strong>
          <small>Mi perfil · Nivel {levelFor(awards.snapshot?.xp ?? 0).level}</small></div><ChevronRight size={16}/>
      </button>
    </aside>
    <main className={'main'+(wallpaper?' has-wallpaper':'')}>
      {wallpaper && <div className="library-wallpaper" style={{opacity:profile.intensity/100}}><Landscape profile={profile}/></div>}
      {page==='profile' && api ? <ProfilePage profile={profile} books={books} snapshot={awards.snapshot}
        error={awards.error?'No se pudieron cargar los logros.':profileError} appearance={appearance}
        save={async p=>{setProfile(await api.saveProfile(p));setProfileError('')}} read={startReading}
        showAwards={()=>navigate('achievements')} showLibrary={()=>navigate('library')}/> :
        page==='organize' && api ? <>
        {(folderError||error)&&<p className="library-notice error">{folderError||error}</p>}
        <Organizer api={api} books={books} read={startReading} replace={replaceBook}
          scan={scan} pending={folderBusy} folders={folderAction} restored={async id=>{
            deletedBooks.current.delete(id)
            const [list,groups,same]=await Promise.all([api.listBooks(),api.listCollections(),api.identicalCopies()])
            setBooks(list);setCollections(groups);setCopies(same)
          }}/>
        </> : page==='search' && api ? <ContentSearch api={api} books={books} initial={query}
          open={(book,location)=>{setConsult(location);startReading(book)}}/> :
        page === 'learn' && api ? <StudyCenter api={api} books={books} reading={!!reading} study={studyBook}
          timer={openStudy} timed={timed} practice={setPractice} replace={replaceBook}/> :
        page === 'achievements' ? <Achievements snapshot={awards.snapshot} error={!api || awards.error}/> :
        page === 'statistics' ? <Statistics books={books} api={api} editBook={setSelectedId}/> : <>
      <header className={'topbar' + (home ? ' home-topbar' : '')}>
        {home ? <h1>Inicio</h1> : <div className="breadcrumb">Mi biblioteca <span>/</span> <b>{activeCollection?.name??filter}</b></div>}
        <div className="top-actions">
          <div className="search"><Search size={16}/>
            <input ref={searchRef} value={query} onChange={event => {
              if (home) navigate('library')
              setQuery(event.target.value)
            }} aria-label="Buscar libros o autores" placeholder="Libros, autores, ISBN…"/><kbd>Ctrl K</kbd>
          </div>
          {home && !!books.length && <button className="primary-btn" disabled={!api || importing}
            onClick={() => void importFiles()}><Plus size={17}/>{importing ? 'Importando…' : 'Añadir libros'}</button>}
        </div>
      </header>
      {home ? <div className="content home-content">
        {notices}
        {loading ? <p role="status">Cargando biblioteca…</p> :
          <Home books={books} api={api} importing={importing} reading={!!reading}
            read={startReading} details={setSelectedId} toggleFavorite={book=>void update(book.id,{favorite:!book.favorite})}
            addBooks={()=>void importFiles()} browse={filter=>navigate('library', filter)} statistics={()=>navigate('statistics')}/>}
      </div> : <section className="content">
        <div className="welcome"><div><h1>{activeCollection?.name??'Tu biblioteca'}<span>.</span></h1><p>{activeCollection?.smart ? 'Colección inteligente · Solo aparecerán los libros que cumplan los filtros.' : activeCollection?'Los libros añadidos aquí se guardan en esta colección.':'Organiza tus libros y continúa donde lo dejaste.'}</p></div><button className="primary-btn" disabled={!api || importing || removing || removeBusy} onClick={() => void importFiles()}><Plus size={17}/> {importing ? 'Importando…' : 'Añadir libros'}</button></div>
        {notices}
        {!activeCollection && filter==='Todos' && !query && !genre && <MatchReview books={books} copies={copies} details={setSelectedId}/>}
        <div className="stats">
          <div className="stat-card"><div className="stat-icon blue"><Library size={18}/></div><div><small>EN TU BIBLIOTECA</small><strong>{counts.all}<i> libros</i></strong></div></div>
          <div className="stat-card"><div className="stat-icon amber"><BookOpen size={18}/></div><div><small>EN PROGRESO</small><strong>{counts.reading}<i> libros</i></strong></div></div>
          <div className="stat-card"><div className="stat-icon green"><Check size={18}/></div><div><small>COMPLETADOS</small><strong>{counts.done}<i> libros</i></strong></div></div>
        </div>
        <div className="section-head"><div><h2>{activeCollection?'Libros de la colección':'Tu colección'}</h2><p>{visible.length} {visible.length===1?'título':'títulos'} en esta vista</p></div><div className="collection-tools">{activeCollection&&!removing&&<button className="tool-btn" disabled={importing} onClick={()=>setCollectionEditor({id:activeCollection.id,initialIds:[]})}><Settings2 size={16}/> {activeCollection.smart ? 'Editar filtros' : 'Gestionar'}</button>}{activeCollection&&!activeCollection.smart&&!removing&&<button className="tool-btn" disabled={importing||!activeCollection.bookIds.length} onClick={()=>{setRemoveIds([]);setRemoving(true)}}><ListMinus size={16}/> Eliminar de la colección</button>}<div className="tool-btn book-sort">
          <button type="button" className="sort-direction" aria-label={`Invertir orden (${sortDirectionLabel.toLowerCase()})`} title={`${sortDirectionLabel} · pulsa para invertir`} onClick={()=>setBookSort(reverseBookSort)}>{ascendingSort?<ArrowUp size={16} aria-hidden="true"/>:<ArrowDown size={16} aria-hidden="true"/>}</button>
          <select aria-label="Ordenar libros" title="Ordenar libros" value={getBookSortOption(bookSort).value} onChange={event=>setBookSort(parseBookSort(event.target.value))}>{bookSortOptions.map(option=><option value={option.value} key={option.value}>{option.label}</option>)}</select>
        </div><select aria-label="Filtrar por género" className="tool-btn" value={genre} onChange={event=>setGenre(event.target.value)}><option value="">Todos los géneros</option>{genres.map(item=><option key={item}>{item}</option>)}</select><div className="view-toggle"><button title="Cuadrícula" aria-label="Cuadrícula" className={view === 'grid' ? 'chosen' : ''} onClick={() => setView('grid')}><LayoutGrid size={16}/></button><button title="Lista" aria-label="Lista" className={view === 'list' ? 'chosen' : ''} onClick={() => setView('list')}><List size={16}/></button>
          <button title="Estantería" aria-label="Estantería" aria-pressed={view==='shelf'} className={view==='shelf'?'chosen':''}
            onClick={()=>setView('shelf')}><LibraryBig size={16}/></button></div></div></div>
        {removing&&<div className="collection-selection-bar"><div><strong>{removeIds.length} seleccionados</strong><small>Estos libros seguirán en tu biblioteca y en las demás colecciones.</small></div><div className="collection-selection-actions"><button className="tool-btn" disabled={removeBusy||!visible.length} onClick={()=>setRemoveIds(prev=>visible.every(b=>prev.includes(b.id))?prev.filter(id=>!visible.some(b=>b.id===id)):[...new Set([...prev,...visible.map(b=>b.id)])])}>{visible.length&&visible.every(b=>removeIds.includes(b.id))?'Deseleccionar visibles':'Seleccionar visibles'}</button><button className="tool-btn" disabled={removeBusy} onClick={cancelRemove}>Cancelar</button><button className="danger-btn" disabled={removeBusy||!removeIds.length} onClick={()=>{if(window.confirm('¿Quitar '+removeIds.length+' libro(s) de «'+activeCollection?.name+'»? No se borrarán de tu biblioteca.'))void removeSelected()}}><ListMinus size={16}/> {removeBusy?'Quitando…':'Quitar seleccionados'}</button></div></div>}
        {loading ? <div className="empty" role="status">Cargando biblioteca…</div> : visible.length ? <div className={view === 'shelf' ? 'wood-shelf' : view === 'grid' ? 'book-grid' : 'book-list'}>{visible.map(book => <article className={(view === 'list' ? 'book-row' : 'book-card')+(removing?' book-selectable':'')+(removing&&removeIds.includes(book.id)?' book-selected':'')} key={book.id}>
          <button className="cover-wrap cover-button" aria-label={(removing?'Seleccionar ':'Leer ') + book.title} title={(removing?'Seleccionar ':'Leer ')+book.title} aria-pressed={removing?removeIds.includes(book.id):undefined} disabled={removeBusy} onClick={()=>removing?toggleRemove(book.id):startReading(book)}>
            <BookCover book={book}/>{removing&&<span className="book-selection-indicator">{removeIds.includes(book.id)?<CheckSquare size={22}/>:<Square size={22}/>}</span>}
          </button>
          <div className="book-info"><div className="book-title" title={book.title}>{book.title}</div><div className="book-author">{book.author}</div><div className="book-meta"><span className={'status '+(book.status === 'Leído' ? 'done' : book.status === 'En lectura' ? 'reading' : '')}>{book.status}</span><span>{(book.sourceFormat??book.format).toUpperCase()}</span></div>{book.progress > 0 && <div className="progress" title={book.progress + '%'}><span style={{width: book.progress+'%'}}/></div>}<div className="book-card-actions">{removing?<button className="read-card" aria-pressed={removeIds.includes(book.id)} disabled={removeBusy} onClick={()=>toggleRemove(book.id)}>{removeIds.includes(book.id)?<CheckSquare size={14}/>:<Square size={14}/>} {removeIds.includes(book.id)?'Seleccionado':'Seleccionar'}</button>:<button className="read-card" onClick={()=>startReading(book)}><BookOpen size={14}/> {book.location ? 'Continuar lectura' : 'Leer'}</button>}{!removing&&<button className={'card-journal'+(book.journal?' has-journal':'')} title={book.journal?.rating?formatBookRating(book.journal.rating)+'/5 · Valoración y reseña':'Valoración y reseña'} aria-label={'Valorar y reseñar '+book.title} disabled={importing||journalPending||!api} onClick={()=>setJournalId(book.id)}><Star size={16} fill={book.journal?.rating?'currentColor':'none'}/>{book.journal?.rating&&<span>{formatBookRating(book.journal.rating)}/5</span>}</button>}</div></div>
          {!removing&&<><button className={'card-favorite ' + (book.favorite ? 'is-favorite' : '')} aria-label={book.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} onClick={()=>void update(book.id,{favorite:!book.favorite})}><Heart size={16} fill={book.favorite ? 'currentColor':'none'}/></button>
          <button className="more-btn" title="Detalles" aria-label="Detalles" disabled={importing} onClick={() => setSelectedId(book.id)}><MoreHorizontal size={17}/></button></>}
        </article>)}</div> : <div className="empty"><BookMarked size={38}/><h3>{activeCollection&&!activeCollection.bookIds.length?'Esta colección está vacía':books.length ? 'No hay libros que coincidan' : 'Tu biblioteca está vacía'}</h3><p>{activeCollection?.smart&&!activeCollection.bookIds.length?'Prueba otros filtros o importa libros que cumplan los requisitos.':activeCollection&&!activeCollection.bookIds.length?'Añade los libros que quieras agrupar.':books.length ? 'Prueba otra búsqueda o cambia el filtro.' : 'Importa tus archivos EPUB, PDF, CBR, CBZ, MOBI, AZW3, TXT o FB2 para empezar a leer.'}</p>{activeCollection&&!activeCollection.bookIds.length&&<button className="primary-btn" disabled={importing} onClick={()=>setCollectionEditor({id:activeCollection.id,initialIds:[]})}>{activeCollection.smart ? <><ListFilter size={16}/> Revisar filtros</> : <><Plus size={16}/> Añadir a la colección</>}</button>}{!books.length&&!activeCollection && <button className="primary-btn" disabled={!api || importing || removing || removeBusy} onClick={() => void importFiles()}><Upload size={16}/> Importar libros</button>}</div>}
      </section>}
      </>}
    </main>
    {showAward && awards.notification && <AchievementToast key={awards.notification.id} item={awards.notification}
      dismiss={awards.dismiss} open={() => navigate('achievements')}/>}
    {showAward && !awards.notification && awards.milestone && <Milestone text={awards.milestone}
      dismiss={awards.clearMilestone} open={()=>navigate('profile')}/>}
    {settings&&api&&<SettingsDialog api={api} online={online} updates={updates} appearance={appearance} close={()=>setSettings(false)}/>}
    {journalBook&&<ReadingJournalDialog key={journalBook.id} book={journalBook} close={()=>setJournalId(undefined)} save={journal=>saveJournal(journalBook.id,journal)}/>}
    {selected && <BookDetails key={selected.id+':'+detailRevision} book={selected} update={async patch=>{if(api)replaceBook(await api.updateBook(selected.id,patch))}} read={()=>startReading(selected)} study={()=>studyBook(selected)} timed={timed} close={()=>setSelectedId(undefined)} refresh={()=>refresh(selected)} chooseCover={()=>chooseCover(selected)} busy={metadataBusy} genres={genres} collections={collections} setCollections={ids=>setMembership(selected.id,ids)} remove={()=>deleteBook(selected.id)}/>}
    {collectionEditor&&<CollectionDialog key={collectionEditor.id??'new'} collection={collections.find(c=>c.id===collectionEditor.id)} books={books} initialIds={collectionEditor.initialIds} close={()=>setCollectionEditor(undefined)} save={saveCollection} remove={deleteCollection}/>}
    {reading && <Reader key={reading.id} pace={paceFor(books,reading)} consulting={!!consult} accept={()=>setConsult(undefined)} book={consult?{...reading,location:consult}:studying?{...reading,location:sourceMark?.location??reading.studyLocation??reading.location}:reading}
      openStudy={openStudy} studyBreak={studyBlocked(study.state)} studying={studying} timed={timed}
      togglePurpose={()=>timed?openStudy():setStudyReader(!studyReader)}
      backLabel={page==='profile'?'Mi perfil':page==='organize'?'Organizar':page==='search'?'Resultados':page==='learn'?'Centro de estudio':home?'Inicio':'Biblioteca'} onClose={()=>{setReadingId(undefined);setConsult(undefined)}} onQuote={quote=>appendQuote(reading.id,quote)} onPosition={patch=>{if(!consult||!patch.location)void update(reading.id,patch)}}/>}
    <StudyTimer timer={study}/>
    {reading && error && <div className="reader-save-error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Cerrar aviso"><X size={15}/></button></div>}
  </div>
}
