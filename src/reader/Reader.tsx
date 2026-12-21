import type { PageMeasure, paceFor } from '../../electron/pace'
import { animateTurn, useAmbience } from './ambience'
import { ReadingBar } from './ReadingBar'
import { Editor, newCard } from '../learning/Editor'
import type { Card } from '../../electron/learning'
import { isComic } from '../../electron/types'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Minus, Plus, BookOpen, ListTree, Search, Bookmark, Highlighter, SlidersHorizontal, Maximize, Minimize, Trash2, X, StickyNote, Quote, BookA, Volume2, Focus, Timer, GraduationCap, Layers } from 'lucide-react'
import type { Annotation, Book, BookPatch, BookQuote, HighlightColor, Location } from '../../electron/types'
import { journalLimits } from '../../electron/types'
import { dictionaryWord } from '../../electron/readerTools'
import { DictionaryPanel } from './DictionaryPanel'
import { NarrationPanel, useNarration } from './Narration'
import { EpubReader } from './EpubReader'
import { PdfReader } from './PdfReader'
import { ComicReader } from './ComicReader'
import { ReaderSettingsPanel } from './ReaderSettingsPanel'
import { colorNames, defaults, emptyControls, highlightColors } from './model'
import type { ReaderSettings, SearchHit, TextSelection, PageInfo } from './model'
import './reader.css'

export interface ReaderProps { book:Book; pace:ReturnType<typeof paceFor>; openStudy:()=>void; studyBreak:boolean; studying:boolean; timed:boolean; togglePurpose:()=>void; consulting:boolean; accept:()=>void; backLabel?:'Inicio'|'Biblioteca'|'Centro de estudio'|'Resultados'|'Organizar'|'Mi perfil'; onPosition:(patch:BookPatch)=>void; onClose:()=>void; onQuote:(quote:BookQuote)=>Promise<void> }
type Panel = 'toc'|'search'|'marks'|'dictionary'|null
function loadSettings(comic:boolean): ReaderSettings {
  try {
    const saved=JSON.parse(localStorage.getItem(comic?'bookshelf.comic.settings':'bookshelf.reader.settings')||'{}')
    const s={...defaults,...saved}
    return {
      theme:['light','sepia','dark'].includes(s.theme)?s.theme:defaults.theme,
      texture:comic?'smooth':['paper','grain','smooth'].includes(s.texture)?s.texture:defaults.texture,
      epubScale:Math.min(200,Math.max(70,Number(s.epubScale)||110)),pdfScale:Math.min(300,Math.max(50,Number(s.pdfScale)||100)),
      font:['original','serif','sans','mono'].includes(s.font)?s.font:'original',
      lineHeight:Math.max(1.1,Math.min(2.2,Number(s.lineHeight)||1.55)),margin:Math.max(12,Math.min(64,Number(s.margin)||24)),
      pageWidth:Math.max(560,Math.min(1200,Number(s.pageWidth)||820)),continuous:comic&&s.continuous===true,spread:s.spread===true,fit:['page','width','actual'].includes(s.fit)?s.fit:'page',direction:s.direction==='ltr'?'ltr':'rtl'
    }
  }catch{return comic?{...defaults,texture:'smooth'}:defaults}
}
function PdfPageJump({info,jump}:{info:PageInfo;jump:(page:number)=>void}){
  const [editing,setEditing]=useState(false)
  const [draft,setDraft]=useState('')
  const editingRef=useRef(false)
  const submit=(value:string)=>{
    if(!editingRef.current)return
    editingRef.current=false
    setEditing(false)
    const page=Number(value)
    if(Number.isInteger(page)&&page>=1&&page<=info.total)jump(page)
  }
  return <label className="reader-page-jump" title="Ir a la página"><input aria-label="Ir a la página" type="number" min={1} max={info.total} value={editing?draft:String(info.current)} onFocus={()=>{editingRef.current=true;setDraft(String(info.current));setEditing(true)}} onChange={event=>setDraft(event.currentTarget.value)} onBlur={event=>submit(event.currentTarget.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();submit(event.currentTarget.value);event.currentTarget.blur()}}}/><span> / {info.total}</span></label>
}
export function Reader({book,pace,consulting,accept,openStudy,studyBreak,studying,timed,togglePurpose,backLabel='Biblioteca',onPosition,onClose,onQuote}:ReaderProps) {
  const [data,setData]=useState<ArrayBuffer>()
  const [error,setError]=useState('')
  const [trackingError, setTrackingError] = useState(false)
  const comic=isComic(book.format)
  const [settings,setSettings]=useState(()=>loadSettings(comic))
  const persistedSettings=useRef(settings)
  const [panel,setPanel]=useState<Panel>(null)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const [voiceOpen,setVoiceOpen]=useState(false)
  const [focus,setFocus]=useState<'window'|'fullscreen'|null>(null)
  const [progress,setProgress]=useState(book.progress)
  const [pageInfo,setPageInfo]=useState<PageInfo>()
  const [progressVisible,setProgressVisible]=useState(false)
  const idleTimer=useRef<ReturnType<typeof setTimeout>>()
  const activity=useCallback(()=>{
    setProgressVisible(true)
    clearTimeout(idleTimer.current)
    idleTimer.current=setTimeout(()=>setProgressVisible(false),1600)
  },[])
  useEffect(()=>()=>clearTimeout(idleTimer.current),[])
  const [position,setPosition]=useState<Location|undefined>(book.location)
  const [marks,setMarks]=useState<Annotation[]>(book.annotations||[])
  const marksRef=useRef(marks)
  const [selection,setSelection]=useState<TextSelection>()
  const [note,setNote]=useState('')
  const [card,setCard]=useState<Card>()
  const [cardSaved,setCardSaved]=useState(false)
  const [quoteBusy,setQuoteBusy]=useState(false)
  const [quoteFeedback,setQuoteFeedback]=useState<{selection:TextSelection;message:string;error:boolean}>()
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
  const previousMode=useRef(studying)
  useEffect(()=>{
    // Switching in place keeps the visible page. Later openings resume each mode independently.
    if(studying && !previousMode.current && position) callback.current({location:position})
    previousMode.current=studying
  },[studying,position])
  const audio=useNarration(book.format==='epub', controls)
  const ambient=useAmbience(studyBreak)
  const host=useRef<HTMLElement>(null)
  const visible=useRef<{pages:string[];words?:number}>({pages:[]})
  const lastPatch=useRef<BookPatch>()
  const preview=useRef(consulting)
  const tools=useRef({settings,ambient,listening:false,consulting})
  tools.current={settings,ambient,listening:audio.status!=='idle',consulting}
  const showPages=useCallback((pages:string[],info:PageMeasure={})=>{
    const {settings,ambient,listening}=tools.current
    if(pages.length && !settings.continuous && (info.turn==='next'||info.turn==='back') && host.current){
      const reversed=comic && settings.direction==='rtl'
      animateTurn(host.current,ambient.options.effect,(info.turn==='next')!==reversed)
      ambient.paper()
    }
    visible.current={pages,words:info.words}
    if(tools.current.consulting)return
    void window.bookshelf?.showReadingPages(book.id,pages,listening?{...info,turn:'listening'}:info)
      .catch(()=>setTrackingError(true))
  },[book.id,comic])
  useEffect(()=>{
    const {pages,words}=visible.current
    if(pages.length)showPages(pages,{words,turn:'layout'})
    if(preview.current&&!consulting&&lastPatch.current)callback.current(lastPatch.current)
    preview.current=consulting
  },[showPages,studying,audio.status,consulting])
  useEffect(()=>()=>{void window.bookshelf?.showReadingPages(book.id,[],{turn:'close'}).catch(()=>{})},[book.id])
  useEffect(()=>{
    // Leave resuming the narration to the reader, even when the next cycle starts.
    if(studyBreak && audio.status==='playing') audio.pause()
  },[studyBreak])
  const focusRef=useRef(focus)
  const leaveFocus=useCallback(()=>{
    if (focusRef.current==='fullscreen') void window.bookshelf?.setFullScreen(false).catch(()=>{})
    focusRef.current=null
    setFocus(null)
  },[])
  const dismiss=useCallback(()=>{
    setSettingsOpen(false)
    setVoiceOpen(false)
    setPanel(null)
    leaveFocus()
  },[leaveFocus])
  const toggleFocus=useCallback((fullscreen:boolean)=>{
    const mode=fullscreen?'fullscreen':'window'
    if (focusRef.current===mode) return leaveFocus()
    dismiss()
    activity()
    focusRef.current=mode
    setFocus(mode)
    if (fullscreen) void window.bookshelf?.setFullScreen(true).catch(()=>{})
  },[activity,dismiss,leaveFocus])
  useEffect(()=>{
    let active=true
    if(!window.bookshelf){setError('Abre BookShelf como aplicación de escritorio para leer tus archivos.');return}
    if(book.format==='epub')window.bookshelf.readBook(book.id).then(value=>{if(active)setData(value)}).catch(err=>{if(active)setError(err instanceof Error?err.message:'No se pudo abrir el libro')})
    return()=>{active=false;searchAbort.current?.abort();void window.bookshelf?.setFullScreen?.(false).catch(()=>{})}
  },[book.id,book.format])
  useEffect(()=>{
    if(persistedSettings.current===settings)return
    persistedSettings.current=settings
    try{localStorage.setItem(comic?'bookshelf.comic.settings':'bookshelf.reader.settings',JSON.stringify(settings))}catch{/* optional */}
  },[settings,comic])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open]'))return
      if(e.key==='Escape'){dismiss();return}
      if(e.key==='F11'){e.preventDefault();if(!e.repeat)toggleFocus(true);return}
      if(e.target instanceof HTMLElement&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return
      if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='f'){
        e.preventDefault()
        if(!e.repeat)toggleFocus(false)
        return
      }
      if(controls.current.scroll && ['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.key)) {
        e.preventDefault()
        controls.current.scroll(e.key)
        return
      }
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();controls.current.next(e.key==='ArrowLeft'?-1:1)}
    }
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)
  },[dismiss,toggleFocus])
  const save=(patch:BookPatch)=>{lastPatch.current=patch;if(patch.progress!==undefined)setProgress(patch.progress);if(patch.location)setPosition(patch.location);callback.current(patch)}
  const modify=(items:Annotation[])=>{marksRef.current=items;setMarks(items);callback.current({annotations:items})}
  const createMark=(kind:Annotation['kind'],data:Partial<Annotation>={})=>{
    const location=data.location||position
    if(!location)return
    modify([...marksRef.current,{id:crypto.randomUUID(),kind,location,study:studying||undefined,createdAt:new Date().toISOString(),...data}])
  }
  const bookmark=()=>{
    if(!position)return
    setSettingsOpen(false)
    const existing=marksRef.current.find(m=>m.kind==='bookmark'&&JSON.stringify(m.location)===JSON.stringify(position))
    if(existing)modify(marksRef.current.filter(m=>m.id!==existing.id));else createMark('bookmark')
    leaveFocus();setVoiceOpen(false);setPanel('marks')
  }
  const currentBookmarked=marks.some(m=>m.kind==='bookmark'&&JSON.stringify(m.location)===JSON.stringify(position))
  const choose=(value:TextSelection)=>{
    setQuoteFeedback(undefined);setSettingsOpen(false);setSelection(value);setEditing(undefined);setNote('');leaveFocus();setVoiceOpen(false);setPanel('marks')
  }
  const addSelection=(kind:'highlight'|'note')=>{
    if(kind==='note'&&!note.trim())return
    if(!selection&&!position)return
    createMark(kind,{location:selection?.location||position!,text:selection?.text,note:note.trim()||undefined,color})
    setSelection(undefined);setNote('')
  }
  const saveQuote=async()=>{
    if(!selection||quoteBusy)return
    const chosen=selection
    setQuoteBusy(true)
    setQuoteFeedback(undefined)
    try{
      await onQuote({id:crypto.randomUUID(),text:chosen.text.trim().slice(0,journalLimits.quote),reference:chosen.location.kind==='pdf'?'Página '+chosen.location.page:''})
      setQuoteFeedback({selection:chosen,message:'Frase guardada en tu ficha de lectura.',error:false})
    }catch(err){
      setQuoteFeedback({selection:chosen,message:err instanceof Error?err.message:'No se pudo guardar la frase.',error:true})
    }finally{setQuoteBusy(false)}
  }
  const search=async()=>{
    if(!query.trim())return
    searchAbort.current?.abort()
    const abort=new AbortController();searchAbort.current=abort
    setSearching(true);setHasSearched(false);setSearchError('');setHits([])
    try{const results=await controls.current.search(query.trim(),abort.signal);if(!abort.signal.aborted){setHits(results);setHasSearched(true)}}catch(err){if(!abort.signal.aborted)setSearchError(err instanceof Error?err.message:'No se pudo buscar.')}finally{if(!abort.signal.aborted)setSearching(false)}
  }
  const togglePanel=(value:Panel)=>{setPanel(old=>old===value?null:value);setSettingsOpen(false);setVoiceOpen(false)}
  const selectedWord=dictionaryWord(selection?.text)
  const studyButton=<button className="reader-button" onClick={openStudy} title="Modo de estudio" aria-label="Modo de estudio"><Timer size={18}/></button>
  const scale=book.format==='epub'?settings.epubScale:settings.pdfScale
  const changeScale=(delta:number)=>setSettings(s=>book.format==='epub'?{...s,epubScale:Math.min(200,Math.max(70,s.epubScale+delta))}:{...s,pdfScale:Math.min(300,Math.max(50,s.pdfScale+delta))})
  const patchSettings=(patch:Partial<ReaderSettings>)=>setSettings(s=>({...s,...patch}))
  return <section ref={host} className={'reader-shell theme-'+settings.theme+' texture-'+settings.texture+(focus?' reader-focus':'')}>
    {card&&<Editor draft={card} books={[book]} save={async item=>{
      if(!window.bookshelf) throw new Error('Biblioteca no disponible.')
      await window.bookshelf.changeLearning({type:'save',item})
      setCardSaved(true)
    }} close={()=>setCard(undefined)}/>}
    {trackingError && <div className="reader-save-error" role="alert">No se pudo registrar la lectura.<button aria-label="Cerrar aviso" onClick={()=>setTrackingError(false)}><X size={15}/></button></div>}
    {!focus&&<header className="reader-top">
      <button className="reader-button" aria-label={backLabel} onClick={onClose}><ArrowLeft size={18}/> <span>{backLabel}</span></button>
      <div className="reader-heading"><BookOpen size={18}/><div><strong>{book.title}</strong><small>{(book.sourceFormat??book.format).toUpperCase()} · {book.author}{book.format==='epub'&&pageInfo? ' · Pág. '+pageInfo.current+' de '+pageInfo.total+' en el capítulo':''}</small></div></div>
      <button className="reader-purpose" aria-pressed={studying} onClick={togglePurpose}
        title={timed?'El temporizador está activo. Termina la sesión para pasar a lectura.':
          studying?'Volver a la lectura de ocio':'Cambiar a estudio sin sumar tiempo al objetivo de lectura'}
        aria-label={timed?'Ver sesión de estudio':studying?'Cambiar a lectura':'Cambiar a estudio'}>
        {studying?<GraduationCap size={16}/>:<BookOpen size={16}/>}{studying?'Estudio':'Lectura'}
      </button>
      <div className="reader-tools">
        {book.format==='epub'&&<button className={'reader-button '+(panel==='toc'?'active':'')} onClick={()=>togglePanel('toc')} aria-label="Índice" title="Índice"><ListTree size={18}/></button>}
        {book.format==='epub'&&<>
          <button className={'reader-button '+(panel==='dictionary'?'active':'')} onClick={()=>togglePanel('dictionary')}
            title="Diccionario" aria-label="Diccionario" aria-expanded={panel==='dictionary'}><BookA size={18}/></button>
          <button className={'reader-button '+(voiceOpen||audio.status!=='idle'?'active':'')} onClick={()=>{setVoiceOpen(v=>!v);setSettingsOpen(false)}}
            title="Lectura en voz alta" aria-label="Lectura en voz alta" aria-expanded={voiceOpen}>
            <Volume2 size={18}/>{audio.status!=='idle'&&<span className="voice-indicator">{audio.status==='playing'?'Leyendo':'En pausa'}</span>}
          </button>
        </>}
        {!comic&&<button className={'reader-button '+(panel==='search'?'active':'')} onClick={()=>togglePanel('search')} title="Buscar en el libro" aria-label="Buscar en el libro"><Search size={18}/></button>}
        <button className={'reader-button '+(panel==='marks'?'active':'')} onClick={()=>togglePanel('marks')} title="Marcadores y notas" aria-label="Marcadores y notas"><StickyNote size={18}/></button>
        <button className={'reader-button '+(currentBookmarked?'active':'')} disabled={!position} onClick={bookmark} title="Marcar esta página" aria-label="Marcar esta página"><Bookmark size={18} fill={currentBookmarked?'currentColor':'none'}/></button>
        {(book.format==='pdf'||comic)&&pageInfo&&<PdfPageJump info={pageInfo} jump={page=>controls.current.jump({kind:book.format==='epub'?'pdf':book.format,page})}/>}
        <div className="reader-zoom"><button onClick={()=>changeScale(-10)} disabled={scale<=(book.format==='epub'?70:50)} aria-label="Reducir tamaño"><Minus size={17}/></button><button className="scale-reset" title="Restablecer tamaño" onClick={()=>patchSettings(book.format==='epub'?{epubScale:100}:{pdfScale:100})}>{scale}%</button><button onClick={()=>changeScale(10)} disabled={scale>=(book.format==='epub'?200:300)} aria-label="Aumentar tamaño"><Plus size={17}/></button></div>
        <button className={'reader-button '+(settingsOpen?'active':'')} onClick={()=>{setSettingsOpen(v=>!v);setVoiceOpen(false)}} title="Ajustes de lectura" aria-label="Ajustes de lectura" aria-expanded={settingsOpen} aria-controls={settingsOpen?'reader-settings':undefined}><SlidersHorizontal size={18}/></button>
        {studyButton}
        <button className="reader-button" onClick={()=>toggleFocus(false)} title="Modo concentración (F)" aria-label="Modo concentración"><Focus size={18}/></button>
        <button className="reader-button" onClick={()=>toggleFocus(true)} title="Pantalla completa (F11)" aria-label="Pantalla completa"><Maximize size={18}/></button>
      </div>
    </header>}
    {consulting&&!focus&&<div className="consult-banner">
      <Search size={14}/>Consulta · Tu posición se conserva
      <button className="reader-button" disabled={!pageInfo} onClick={accept}>{studying?'Estudiar desde aquí':'Leer desde aquí'}</button>
    </div>}
    {focus&&<div className={'focus-exit'+(progressVisible?' visible':'')} onPointerMove={activity}>
      {studyButton}
      <button className="reader-button" onClick={leaveFocus}
        aria-label={focus==='fullscreen'?'Salir de pantalla completa':'Salir del modo concentración'}>
        <Minimize size={18}/> Salir · Esc</button>
    </div>}
    <div className="reader-body" onPointerMove={focus?activity:undefined} onPointerDown={focus?activity:undefined}>
      {voiceOpen&&!focus&&<NarrationPanel audio={audio} close={()=>setVoiceOpen(false)} selected={selection?.text}/>}
      {panel==='dictionary'&&!focus&&<DictionaryPanel initial={selectedWord} close={()=>setPanel(null)}/>}
      {settingsOpen&&!focus&&<ReaderSettingsPanel format={book.format} settings={settings} change={patchSettings} reset={()=>setSettings({...defaults,...(comic?{texture:'smooth' as const}:{})})} close={()=>setSettingsOpen(false)}/>}
      {panel==='search'&&!focus&&<aside className="reader-toc reader-side"><h3>Buscar en el libro</h3><form className="reader-search-form" onSubmit={e=>{e.preventDefault();void search()}}><input autoFocus aria-label="Palabra o frase" placeholder="Palabra o frase…" value={query} onChange={e=>setQuery(e.target.value)}/><button className="reader-button" aria-label="Buscar" disabled={!pageInfo||!query.trim()}><Search size={16}/></button></form>
        {searching?<p>Buscando… <button onClick={()=>{searchAbort.current?.abort();setSearching(false)}}>Cancelar</button></p>:searchError?<p role="alert">{searchError}</p>:hasSearched?<p>{hits.length?hits.length+' coincidencias'+(hits.length>=200?' (primeras 200)':''):'No se encontraron coincidencias.'}</p>:<p>Escribe una palabra o frase.</p>}
        {hits.map((hit,i)=><button className="search-hit" key={i} onClick={()=>controls.current.jump(hit.location)}><strong>{hit.label}</strong><span>{hit.text}</span></button>)}</aside>}
      {panel==='marks'&&!focus&&<aside className="reader-toc reader-side"><h3>Marcadores y notas</h3><div className="marks-compose">
        {selection&&<><blockquote>{selection.text}</blockquote><div className="color-options">{Object.entries(highlightColors).map(([key,value])=><button type="button" className={color===key?'picked':''} key={key} style={{background:value}} aria-label={colorNames[key as HighlightColor]} onClick={()=>setColor(key as HighlightColor)}/>)}</div></>}
        {selection&&book.format==='epub'&&<div className="mark-actions selection-tools">
          {selectedWord&&<button className="reader-button" onClick={()=>togglePanel('dictionary')}><BookA size={15}/> Diccionario</button>}
          <button className="reader-button" onClick={()=>{setVoiceOpen(true);audio.start(selection.text)}}><Volume2 size={15}/> Leer selección</button>
        </div>}
        <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={selection?'Nota sobre el fragmento (opcional)':'Escribe una nota sobre esta página…'} aria-label="Nota"/>
        <div className="mark-actions">{selection&&<button className="reader-button" onClick={()=>addSelection('highlight')}><Highlighter size={15}/> Subrayar</button>}<button className="reader-button" disabled={!note.trim()||(!selection&&!position)} onClick={()=>addSelection('note')}><StickyNote size={15}/> Guardar nota</button>{selection&&<button className="reader-button" aria-label="Cancelar selección" onClick={()=>setSelection(undefined)}><X size={15}/></button>}</div>
        {selection && <button className="reader-button save-quote-btn" onClick={()=>{setCardSaved(false);setCard(newCard(book.id,selection.text))}}><Layers size={15}/>Crear tarjeta</button>}
        {cardSaved&&<small className="quote-feedback" role="status">Tarjeta guardada en el centro de estudio.</small>}
        {selection&&<><button className="reader-button save-quote-btn" disabled={quoteBusy||!selection.text.trim()||(quoteFeedback?.selection===selection&&!quoteFeedback.error)} onClick={()=>void saveQuote()}><Quote size={15}/> {quoteBusy?'Guardando…':'Guardar como frase'}</button>{quoteFeedback?.selection===selection&&<small className={'quote-feedback'+(quoteFeedback.error?' error':'')} role={quoteFeedback.error?'alert':'status'}>{quoteFeedback.message}</small>}</>}
      </div>{marks.length===0&&<p>{comic?'No hay marcadores ni notas. Marca una página o escribe una nota.':'No hay marcadores ni notas. Selecciona texto para subrayarlo o marca una página.'}</p>}{marks.map(mark=><div className="saved-mark" key={mark.id}>
        <button className="saved-mark-link" onClick={()=>controls.current.jump(mark.location)}><span className="mark-label" style={{color:mark.kind==='bookmark'?'var(--accent)':highlightColors[mark.color||'yellow']}}>{mark.kind==='bookmark'?'Marcador':mark.kind==='highlight'?'Subrayado':'Nota'} {mark.location.kind!=='epub'?'· Pág. '+mark.location.page:''}</span>{mark.text&&<span>{mark.text}</span>}{mark.note&&<span className="mark-note">{mark.note}</span>}</button>
        {editing===mark.id?<div className="mark-edit"><textarea defaultValue={mark.note||''} aria-label="Editar nota" onBlur={e=>{modify(marksRef.current.map(m=>m.id===mark.id?{...m,note:e.target.value}:m));setEditing(undefined)}} autoFocus/><small>Se guarda al salir del campo</small></div>:<div className="mark-edit-actions">
          {(mark.text||mark.note)&&<button title="Crear tarjeta" aria-label="Crear tarjeta desde anotación" onClick={()=>{
            setCardSaved(false); setCard(newCard(book.id,mark.text||mark.note,mark.id,mark.topic))
          }}><Layers size={14}/>Tarjeta</button>}
          <button title="Editar nota" onClick={()=>setEditing(mark.id)}><StickyNote size={14}/></button><button title="Eliminar anotación" onClick={()=>modify(marksRef.current.filter(m=>m.id!==mark.id))}><Trash2 size={14}/></button></div>}
      </div>)}</aside>}
      {error?<div className="reader-message" role="alert"><h2>No se pudo abrir el libro</h2><p>{error}</p><button className="reader-button" onClick={onClose}>{backLabel==='Inicio'?'Volver a Inicio':'Volver a la biblioteca'}</button></div>:comic?<ComicReader book={{...book,location:position}} settings={settings} controls={controls} onPosition={save} progress={progress} progressVisible={progressVisible&&!focus} onActivity={activity} onPageInfo={setPageInfo} onPages={showPages}/>:book.format==='pdf'?<PdfReader book={book} settings={settings} controls={controls} onPosition={save} annotations={marks} onSelection={choose} progress={progress} progressVisible={progressVisible&&!focus} onActivity={activity} onPageInfo={setPageInfo} onPages={showPages}/>:!data?<div className="reader-message" role="status">Abriendo libro…</div>:<EpubReader book={book} data={data} settings={settings} tocOpen={panel==='toc'&&!focus} controls={controls} onPosition={save} annotations={marks} onSelection={choose} onEscape={dismiss} onFocus={toggleFocus} progress={progress} progressVisible={progressVisible&&!focus} onActivity={activity} onPageInfo={setPageInfo} onPages={showPages}/>}
    </div>
    <div className="paper-fold" aria-hidden="true"/>
    <ReadingBar book={book} info={pageInfo} pace={pace} ambient={ambient} studying={studying}
      rest={studyBreak} continuous={settings.continuous} hidden={!!focus}/>
  </section>
}
