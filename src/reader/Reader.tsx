import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Plus, BookOpen, ListTree, Search, Bookmark, Highlighter, SlidersHorizontal, Maximize, Minimize, Trash2, X, StickyNote, BookOpenText } from 'lucide-react'
import type { Annotation, Book, BookPatch, HighlightColor, Location } from '../../electron/types'
import { EpubReader } from './EpubReader'
import { PdfReader } from './PdfReader'
import { colorNames, defaults, emptyControls, highlightColors } from './model'
import type { ReaderSettings, SearchHit, TextSelection } from './model'
import './reader.css'

export interface ReaderProps { book:Book; onPosition:(patch:BookPatch)=>void; onClose:()=>void }
type Panel = 'toc'|'search'|'marks'|null
function loadSettings(): ReaderSettings {
  try {
    const saved=JSON.parse(localStorage.getItem('bookshelf.reader.settings')||'{}')
    const s={...defaults,...saved}
    return {
      theme:['light','sepia','dark'].includes(s.theme)?s.theme:defaults.theme,
      epubScale:Math.min(200,Math.max(70,Number(s.epubScale)||110)),pdfScale:Math.min(300,Math.max(50,Number(s.pdfScale)||100)),
      font:['original','serif','sans','mono'].includes(s.font)?s.font:'original',
      lineHeight:Math.max(1.1,Math.min(2.2,Number(s.lineHeight)||1.55)),margin:Math.max(12,Math.min(64,Number(s.margin)||24)),
      pageWidth:Math.max(560,Math.min(1200,Number(s.pageWidth)||820)),spread:s.spread===true,fit:['page','width','actual'].includes(s.fit)?s.fit:'page'
    }
  }catch{return defaults}
}
export function Reader({book,onPosition,onClose}:ReaderProps) {
  const [data,setData]=useState<ArrayBuffer>()
  const [error,setError]=useState('')
  const [settings,setSettings]=useState(loadSettings)
  const [panel,setPanel]=useState<Panel>(null)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const [focus,setFocus]=useState(false)
  const [progress,setProgress]=useState(book.progress)
  const [position,setPosition]=useState<Location|undefined>(book.location)
  const [marks,setMarks]=useState<Annotation[]>(book.annotations||[])
  const marksRef=useRef(marks)
  const [selection,setSelection]=useState<TextSelection>()
  const [note,setNote]=useState('')
  const [color,setColor]=useState<HighlightColor>('yellow')
  const [editing,setEditing]=useState<string>()
  const [query,setQuery]=useState('')
  const [hits,setHits]=useState<SearchHit[]>([])
  const [searching,setSearching]=useState(false)
  const [hasSearched,setHasSearched]=useState(false)
  const [searchError,setSearchError]=useState('')
  const searchAbort=useRef<AbortController|null>(null)
  const controls=useRef({...emptyControls})
  const callback=useRef(onPosition)
  callback.current=onPosition
  const exitFocusRef=useRef<()=>void>(()=>{})
  const focusRef=useRef(false)
  focusRef.current=focus
  const toggleFocus=()=>{
    const next=!focusRef.current
    focusRef.current=next
    setFocus(next)
    if(next){setPanel(null);setSettingsOpen(false)}
    void window.bookshelf?.setFullScreen?.(next).catch(()=>{})
  }
  exitFocusRef.current=()=>{focusRef.current=false;setFocus(false);void window.bookshelf?.setFullScreen?.(false).catch(()=>{})}
  useEffect(()=>{
    let active=true
    if(!window.bookshelf){setError('Abre BookShelf como aplicación de escritorio para leer tus archivos.');return}
    window.bookshelf.readBook(book.id).then(value=>{if(active)setData(value)}).catch(err=>{if(active)setError(err instanceof Error?err.message:'No se pudo abrir el libro')})
    return()=>{active=false;searchAbort.current?.abort();void window.bookshelf?.setFullScreen?.(false).catch(()=>{})}
  },[book.id])
  useEffect(()=>{try{localStorage.setItem('bookshelf.reader.settings',JSON.stringify(settings))}catch{/* optional */}},[settings])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setSettingsOpen(false);exitFocusRef.current();return}
      if(e.key==='F11'){e.preventDefault();toggleFocus();return}
      if(e.target instanceof HTMLElement&&/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName))return
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();controls.current.next(e.key==='ArrowLeft'?-1:1)}
    }
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)
  },[])
  const save=(patch:BookPatch)=>{if(patch.progress!==undefined)setProgress(patch.progress);if(patch.location)setPosition(patch.location);callback.current(patch)}
  const modify=(items:Annotation[])=>{marksRef.current=items;setMarks(items);callback.current({annotations:items})}
  const createMark=(kind:Annotation['kind'],data:Partial<Annotation>={})=>{
    const location=data.location||position
    if(!location)return
    modify([...marksRef.current,{id:crypto.randomUUID(),kind,location,createdAt:new Date().toISOString(),...data}])
  }
  const bookmark=()=>{
    if(!position)return
    const existing=marksRef.current.find(m=>m.kind==='bookmark'&&JSON.stringify(m.location)===JSON.stringify(position))
    if(existing)modify(marksRef.current.filter(m=>m.id!==existing.id));else createMark('bookmark')
    setFocus(false);void window.bookshelf?.setFullScreen?.(false).catch(()=>{});setPanel('marks')
  }
  const currentBookmarked=marks.some(m=>m.kind==='bookmark'&&JSON.stringify(m.location)===JSON.stringify(position))
  const choose=(value:TextSelection)=>{
    setSelection(value);setEditing(undefined);setNote('');setFocus(false);void window.bookshelf?.setFullScreen?.(false).catch(()=>{});setPanel('marks')
  }
  const addSelection=(kind:'highlight'|'note')=>{
    if(kind==='note'&&!note.trim())return
    if(!selection&&!position)return
    createMark(kind,{location:selection?.location||position!,text:selection?.text,note:note.trim()||undefined,color})
    setSelection(undefined);setNote('')
  }
  const search=async()=>{
    if(!query.trim())return
    searchAbort.current?.abort()
    const abort=new AbortController();searchAbort.current=abort
    setSearching(true);setHasSearched(false);setSearchError('');setHits([])
    try{const results=await controls.current.search(query.trim(),abort.signal);if(!abort.signal.aborted){setHits(results);setHasSearched(true)}}catch(err){if(!abort.signal.aborted)setSearchError(err instanceof Error?err.message:'No se pudo buscar.')}finally{if(!abort.signal.aborted)setSearching(false)}
  }
  const togglePanel=(value:Panel)=>{setPanel(old=>old===value?null:value);setSettingsOpen(false)}
  const scale=book.format==='epub'?settings.epubScale:settings.pdfScale
  const changeScale=(delta:number)=>setSettings(s=>book.format==='epub'?{...s,epubScale:Math.min(200,Math.max(70,s.epubScale+delta))}:{...s,pdfScale:Math.min(300,Math.max(50,s.pdfScale+delta))})
  const patchSettings=(patch:Partial<ReaderSettings>)=>setSettings(s=>({...s,...patch}))
  return <section className={'reader-shell theme-'+settings.theme+(focus?' reader-focus':'')}>
    {!focus&&<header className="reader-top">
      <button className="reader-button" onClick={onClose}><ArrowLeft size={18}/> <span>Biblioteca</span></button>
      <div className="reader-heading"><BookOpen size={18}/><div><strong>{book.title}</strong><small>{book.format.toUpperCase()} · {book.author}</small></div></div>
      <div className="reader-tools">
        {book.format==='epub'&&<button className={'reader-button '+(panel==='toc'?'active':'')} onClick={()=>togglePanel('toc')} aria-label="Índice" title="Índice"><ListTree size={18}/></button>}
        <button className={'reader-button '+(panel==='search'?'active':'')} onClick={()=>togglePanel('search')} title="Buscar en el libro" aria-label="Buscar en el libro"><Search size={18}/></button>
        <button className={'reader-button '+(panel==='marks'?'active':'')} onClick={()=>togglePanel('marks')} title="Marcadores y notas" aria-label="Marcadores y notas"><StickyNote size={18}/></button>
        <button className={'reader-button '+(currentBookmarked?'active':'')} disabled={!position} onClick={bookmark} title="Marcar esta página" aria-label="Marcar esta página"><Bookmark size={18} fill={currentBookmarked?'currentColor':'none'}/></button>
        <div className="reader-zoom"><button onClick={()=>changeScale(-10)} disabled={scale<=(book.format==='epub'?70:50)} aria-label="Reducir tamaño"><Minus size={17}/></button><button className="scale-reset" title="Restablecer tamaño" onClick={()=>patchSettings(book.format==='epub'?{epubScale:100}:{pdfScale:100})}>{scale}%</button><button onClick={()=>changeScale(10)} disabled={scale>=(book.format==='epub'?200:300)} aria-label="Aumentar tamaño"><Plus size={17}/></button></div>
        <button className={'reader-button '+(settingsOpen?'active':'')} onClick={()=>{setSettingsOpen(v=>!v);setPanel(null)}} title="Ajustes de lectura" aria-label="Ajustes de lectura"><SlidersHorizontal size={18}/></button>
        <button className="reader-button" onClick={toggleFocus} title="Pantalla completa (F11)" aria-label="Pantalla completa"><Maximize size={18}/></button>
      </div>
    </header>}
    {focus&&<button className="focus-exit reader-button" onClick={toggleFocus} aria-label="Salir de pantalla completa"><Minimize size={18}/> Salir</button>}
    {settingsOpen&&!focus&&<div className="reader-settings">
      <label>Tema<select aria-label="Tema de lectura" value={settings.theme} onChange={e=>patchSettings({theme:e.target.value as ReaderSettings['theme']})}><option value="light">Claro</option><option value="sepia">Sepia</option><option value="dark">Oscuro</option></select></label>
      {book.format==='epub'?<>
        <label>Tipografía<select value={settings.font} onChange={e=>patchSettings({font:e.target.value as ReaderSettings['font']})}><option value="original">Original</option><option value="serif">Serif</option><option value="sans">Sans serif</option><option value="mono">Monoespaciada</option></select></label>
        <label>Interlineado <span>{settings.lineHeight.toFixed(1)}</span><input aria-label="Interlineado" type="range" min="1.1" max="2.2" step=".1" value={settings.lineHeight} onChange={e=>patchSettings({lineHeight:+e.target.value})}/></label>
        <label>Márgenes <span>{settings.margin}px</span><input aria-label="Márgenes" type="range" min="12" max="64" step="4" value={settings.margin} onChange={e=>patchSettings({margin:+e.target.value})}/></label>
        <label>Ancho de página <span>{settings.pageWidth}px</span><input aria-label="Ancho de página" type="range" min="560" max="1200" step="40" value={settings.pageWidth} onChange={e=>patchSettings({pageWidth:+e.target.value})}/></label>
      </>:<label>Ajuste del PDF<select aria-label="Ajuste del PDF" value={settings.fit} onChange={e=>patchSettings({fit:e.target.value as ReaderSettings['fit'],pdfScale:100})}><option value="page">Página completa</option><option value="width">Al ancho</option><option value="actual">Tamaño original</option></select></label>}
      <label className="spread-setting"><input type="checkbox" checked={settings.spread} onChange={e=>patchSettings({spread:e.target.checked})}/><BookOpenText size={17}/> Doble página</label>
      <button className="reader-button" onClick={()=>setSettings(defaults)}>Restablecer</button>
    </div>}
    <div className="reader-body">
      {panel==='search'&&!focus&&<aside className="reader-toc reader-side"><h3>Buscar en el libro</h3><form className="reader-search-form" onSubmit={e=>{e.preventDefault();void search()}}><input autoFocus aria-label="Palabra o frase" placeholder="Palabra o frase…" value={query} onChange={e=>setQuery(e.target.value)}/><button className="reader-button" aria-label="Buscar" disabled={!data||!query.trim()}><Search size={16}/></button></form>
        {searching?<p>Buscando… <button onClick={()=>{searchAbort.current?.abort();setSearching(false)}}>Cancelar</button></p>:searchError?<p role="alert">{searchError}</p>:hasSearched?<p>{hits.length?hits.length+' coincidencias'+(hits.length>=200?' (primeras 200)':''):'No se encontraron coincidencias.'}</p>:<p>Escribe una palabra o frase.</p>}
        {hits.map((hit,i)=><button className="search-hit" key={i} onClick={()=>controls.current.jump(hit.location)}><strong>{hit.label}</strong><span>{hit.text}</span></button>)}</aside>}
      {panel==='marks'&&!focus&&<aside className="reader-toc reader-side"><h3>Marcadores y notas</h3><div className="marks-compose">
        {selection&&<><blockquote>{selection.text}</blockquote><div className="color-options">{Object.entries(highlightColors).map(([key,value])=><button type="button" className={color===key?'picked':''} key={key} style={{background:value}} aria-label={colorNames[key as HighlightColor]} onClick={()=>setColor(key as HighlightColor)}/>)}</div></>}
        <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={selection?'Nota sobre el fragmento (opcional)':'Escribe una nota sobre esta página…'} aria-label="Nota"/>
        <div className="mark-actions">{selection&&<button className="reader-button" onClick={()=>addSelection('highlight')}><Highlighter size={15}/> Subrayar</button>}<button className="reader-button" disabled={!note.trim()||(!selection&&!position)} onClick={()=>addSelection('note')}><StickyNote size={15}/> Guardar nota</button>{selection&&<button className="reader-button" aria-label="Cancelar selección" onClick={()=>setSelection(undefined)}><X size={15}/></button>}</div>
      </div>{marks.length===0&&<p>No hay marcadores ni notas. Selecciona texto para subrayarlo o marca una página.</p>}{marks.map(mark=><div className="saved-mark" key={mark.id}>
        <button className="saved-mark-link" onClick={()=>controls.current.jump(mark.location)}><span className="mark-label" style={{color:mark.kind==='bookmark'?'#d5a66c':highlightColors[mark.color||'yellow']}}>{mark.kind==='bookmark'?'Marcador':mark.kind==='highlight'?'Subrayado':'Nota'} {mark.location.kind==='pdf'?'· Pág. '+mark.location.page:''}</span>{mark.text&&<span>{mark.text}</span>}{mark.note&&<span className="mark-note">{mark.note}</span>}</button>
        {editing===mark.id?<div className="mark-edit"><textarea defaultValue={mark.note||''} aria-label="Editar nota" onBlur={e=>{modify(marksRef.current.map(m=>m.id===mark.id?{...m,note:e.target.value}:m));setEditing(undefined)}} autoFocus/><small>Se guarda al salir del campo</small></div>:<div className="mark-edit-actions"><button title="Editar nota" onClick={()=>setEditing(mark.id)}><StickyNote size={14}/></button><button title="Eliminar anotación" onClick={()=>modify(marksRef.current.filter(m=>m.id!==mark.id))}><Trash2 size={14}/></button></div>}
      </div>)}</aside>}
      {error?<div className="reader-message" role="alert"><h2>No se pudo abrir el libro</h2><p>{error}</p><button className="reader-button" onClick={onClose}>Volver a la biblioteca</button></div>:!data?<div className="reader-message" role="status">Abriendo libro…</div>:book.format==='epub'?<EpubReader book={book} data={data} settings={settings} tocOpen={panel==='toc'&&!focus} controls={controls} onPosition={save} annotations={marks} onSelection={choose} onEscape={()=>exitFocusRef.current()}/>:<PdfReader book={book} data={data} settings={settings} controls={controls} onPosition={save} annotations={marks} onSelection={choose}/>}
    </div>
    {!focus&&<footer className="reader-footer"><button className="reader-button" onClick={()=>controls.current.next(-1)}><ChevronLeft size={18}/> Anterior</button><div className="reader-progress"><span className="reader-track"><i style={{width:progress+'%'}}/></span><strong>{progress}%</strong></div><button className="reader-button" onClick={()=>controls.current.next(1)}>Siguiente <ChevronRight size={18}/></button></footer>}
    {focus&&<div className="focus-pages"><button className="reader-button" onClick={()=>controls.current.next(-1)} aria-label="Anterior"><ChevronLeft size={22}/></button><button className="reader-button" onClick={()=>controls.current.next(1)} aria-label="Siguiente"><ChevronRight size={22}/></button></div>}
  </section>
}
