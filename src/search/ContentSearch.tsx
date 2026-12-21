import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BookOpenText, ChevronDown, FileScan, Search, X } from 'lucide-react'
import type { Book, LibraryApi, Location } from '../../electron/types'
import { ImageCache, scanLibrary, type Group, type ScanState } from './scan'
import './contentSearch.css'

type Open=(book:Book,location:Location)=>void
function Results({group,open}:{group:Group;open:Open}){
  const [shown,setShown]=useState(3)
  const {book,count,hits}=group
  return <section className="passage-group">
    <header><span>{(book.sourceFormat??book.format).toUpperCase()}</span>
      <div><h2>{book.title}</h2><small>{book.author}</small></div>
      <strong>{count} {count===1?'coincidencia':'coincidencias'}</strong>
    </header>
    {hits.slice(0,shown).map((hit,index)=><button type="button" className="passage" key={index} onClick={()=>open(book,hit.location)}>
      <span>{hit.label}{hit.ocr&&<small>Imagen · OCR</small>}</span>
      <p>{hit.before}<mark>{hit.match}</mark>{hit.after}</p><ArrowRight size={16}/>
    </button>)}
    {hits.length>shown?<button className="tool-btn" onClick={()=>setShown(shown+10)}>
      <ChevronDown size={15}/>Mostrar más</button>:count>hits.length&&<p>Se muestran las primeras {hits.length}. Afina la búsqueda para ver otras coincidencias.</p>}
  </section>
}

export function ContentSearch({books,api,open,initial}:{books:Book[];api:LibraryApi;open:Open;initial:string}){
  const [query,setQuery]=useState(initial)
  const [images,setImages]=useState(true)
  const [state,setState]=useState<ScanState>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [searched,setSearched]=useState('')
  const abort=useRef<AbortController>()
  const cache=useRef(new ImageCache())
  useEffect(()=>()=>abort.current?.abort(),[])
  const cancel=()=>{
    if(!busy)return
    abort.current?.abort()
    setBusy(false)
    setState(old=>old&&{...old,message:'Búsqueda detenida'})
  }
  const go=async()=>{
    if(busy||!query.trim()||!books.length)return
    abort.current?.abort()
    const control=new AbortController()
    abort.current=control
    setState(undefined);setError('');setBusy(true);setSearched(query.trim())
    try{await scanLibrary(api,books,query.trim(),images,cache.current,control.signal,setState)}
    catch(err){if(!control.signal.aborted)setError(err instanceof Error?err.message:'No se pudo completar la búsqueda.')}
    finally{if(!control.signal.aborted)setBusy(false)}
  }
  const count=state?.groups.reduce((sum,g)=>sum+g.count,0)??0
  return <div className="content-search">
    <header className="topbar"><div className="breadcrumb">Mi biblioteca <span>/</span> <b>Buscar en libros</b></div></header>
    <div className="content">
      <h1>Buscar en libros<span>.</span></h1>
      <p>Encuentra una palabra o frase dentro de toda tu biblioteca. Abre un pasaje sin perder tu posición de lectura.</p>
      <form onSubmit={e=>{e.preventDefault();void go()}}>
        <div className="passage-input"><Search size={20}/><input autoFocus type="search" aria-label="Buscar en el contenido de todos los libros"
          placeholder="Escribe una palabra o una frase…" value={query} maxLength={140} onChange={e=>setQuery(e.target.value)}/>
          {busy?<button key="cancel" type="button" className="tool-btn" onClick={e=>{e.preventDefault();cancel()}}><X size={15}/>Cancelar</button>:
            <button key="submit" type="submit" className="primary-btn" disabled={!query.trim()||!books.length}>Buscar</button>}
        </div>
        <label><input type="checkbox" checked={images} disabled={busy} onChange={e=>setImages(e.target.checked)}/>
          Incluir imágenes y documentos escaneados <FileScan size={16}/></label>
        <small>El reconocimiento de texto en español e inglés se realiza en tu equipo. Puede tardar más y omitir algunas palabras.</small>
      </form>
      {error&&<p role="alert">{error}</p>}
      {state?<div className="passage-results" aria-busy={busy}>
        <div className="passage-status">
          <h2>{count} {count===1?'resultado':'resultados'} {state.groups.length>0&&('en '+state.groups.length+(state.groups.length===1?' libro':' libros'))} · «{searched}»</h2>
          <span role="status">{state.message} · {state.done}/{state.total}</span>
        </div>
        {busy&&<progress value={state.done} max={state.total}/>}
        {!!state.skipped&&<p>{state.skipped===1?'Se ha omitido':'Se han omitido'} {state.skipped} {state.skipped===1?'página o sección de imagen':'páginas o secciones de imagen'}.</p>}
        {!!state.issues.length&&<details><summary>Hubo contenido que no se pudo revisar</summary>{state.issues.map(issue=><p key={issue}>{issue}</p>)}</details>}
        {state.groups.map(group=><Results key={group.book.id} group={group} open={(book,location)=>{cancel();open(book,location)}}/>)}
        {!busy&&!count&&<p>Prueba con una frase más corta o con otra palabra.</p>}
      </div>:!error&&<div className="search-intro">
        <BookOpenText size={30}/><h2>{books.length?'Toda tu biblioteca':'Tu biblioteca está vacía'}</h2>
        <p>{books.length?'Busca sin distinguir mayúsculas ni tildes. Verás los resultados agrupados por título.':'Añade libros desde la biblioteca para buscar en el contenido.'}</p>
        <div>{(['epub','pdf','cbr','cbz'] as const).map(f=><span key={f}>{books.filter(b=>b.format===f).length} {f.toUpperCase()}</span>)}</div>
      </div>}
    </div>
  </div>
}
