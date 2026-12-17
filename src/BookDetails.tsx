import { useState } from 'react'
import { BookOpen, ImagePlus, RefreshCw, Save, Trash2 } from 'lucide-react'
import type { Book, BookPatch, Status, Collection } from '../electron/types'
import { localDay, validDay } from '../electron/readingStats'
import { BookCover } from './BookCover'

export function BookDetails({book,update,read,close,refresh,chooseCover,busy,genres,collections,setCollections,remove}:{book:Book;genres:string[];update:(patch:BookPatch)=>Promise<void>;read:()=>void;close:()=>void;refresh:()=>Promise<void>;chooseCover:()=>Promise<void>;busy:boolean;collections:Collection[];setCollections:(ids:string[])=>Promise<void>;remove:()=>Promise<void>}) {
  const [mutating,setMutating]=useState(false)
  const [error,setError]=useState('')
  const assigned=collections.filter(c=>c.bookIds.includes(book.id)).map(c=>c.id)
  const run=async(action:()=>Promise<void>)=>{setMutating(true);setError('');try{await action()}catch(err){setError(err instanceof Error?err.message:'No se pudo guardar el cambio.')}finally{setMutating(false)}}
  const locked=busy||mutating
  const [draft,setDraft]=useState<Partial<BookPatch>>({})
  const [genreChoice,setGenreChoice]=useState<string>()
  const [custom,setCustom]=useState('')
  const title=draft.title??book.title
  const author=draft.author??book.author
  const genre=genreChoice??book.genre
  const status=draft.status??book.status
  const today=localDay()
  const date=draft.finishedOn!==undefined?draft.finishedOn??'':book.finishedOn??(book.status==='Leído'?'':today)
  const invalidDate=status==='Leído'&&!!date&&(!validDay(date)||date>today)
  const save=async()=>{
    const patch:BookPatch={...draft}
    if(status!=='Leído')delete patch.finishedOn
    if(genreChoice!==undefined)patch.genre=genreChoice==='__custom'?(custom.trim()||'Otros'):genreChoice
    await update(patch)
    setDraft({});setGenreChoice(undefined)
  }
  return <div className="modal-backdrop" onClick={()=>{if(!locked)close()}}><div className="detail-modal" role="dialog" aria-modal="true" aria-label="Detalles del libro" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();if(!locked)close()}}}>
    <button className="modal-close" autoFocus aria-label="Cerrar" onClick={close} disabled={locked}>×</button>
    <div className="detail-cover-column"><BookCover book={book} detail/><button className="tool-btn" onClick={()=>void chooseCover()} disabled={locked}><ImagePlus size={16}/> Cambiar portada</button><button className="tool-btn" onClick={()=>{if(window.confirm('¿Volver a extraer el título, autor y portada del archivo? Los metadatos detectados sustituirán los actuales.'))void refresh()}} disabled={locked}><RefreshCw size={15}/> Extraer del archivo</button></div>
    <div className="modal-copy"><h2>Detalles del libro</h2><p>{book.format.toUpperCase()} · {book.progress}% leído</p>
      <label>Título<input value={title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
      <label>Autor<input value={author} onChange={e=>setDraft(d=>({...d,author:e.target.value}))}/></label>
      <label>Género<select value={genre} onChange={e=>setGenreChoice(e.target.value)}>{genres.map(g=><option key={g}>{g}</option>)}<option value="__custom">Crear otro género…</option></select></label>
      {genre==='__custom'&&<label>Género personalizado<input placeholder="Escribe el género" value={custom} onChange={e=>setCustom(e.target.value)}/></label>}
      <label>Estado<select value={status} onChange={e=>setDraft(d=>({...d,status:e.target.value as Status}))}><option>Pendiente</option><option>En lectura</option><option>Leído</option></select></label>
      {status==='Leído'&&<>
        <label>Fecha de finalización<input type="date" min="1000-01-01" max={today} value={date}
          onChange={event=>setDraft(d=>({...d,finishedOn:event.target.value||null}))}/></label>
        {invalidDate?<p role="alert" className="dialog-error">Elige una fecha válida hasta hoy.</p>:!date&&<p>Añade la fecha para incluirlo en los libros terminados y el objetivo de ese año.</p>}
      </>}
      <fieldset className="book-collections"><legend>Colecciones</legend>
        {collections.length? <><div className="book-collection-choices">{collections.map(c=><label key={c.id}><input type="checkbox" checked={assigned.includes(c.id)} disabled={locked} onChange={e=>void run(()=>setCollections(e.target.checked?[...assigned,c.id]:assigned.filter(id=>id!==c.id)))}/><span>{c.name}</span></label>)}</div><small>La selección se guarda automáticamente.</small></>:<p>Crea una colección desde la barra lateral para agrupar este libro.</p>}
      </fieldset>
      {error&&<p className="dialog-error" role="alert">{error}</p>}
      <div className="details-actions"><button className="tool-btn" disabled={!title.trim()||!author.trim()||locked||invalidDate} onClick={()=>void run(save)}><Save size={16}/> Guardar cambios</button><button className="primary-btn" disabled={locked||invalidDate} onClick={()=>void run(async()=>{await save();read()})}><BookOpen size={17}/> {book.location?'Continuar lectura':'Leer ahora'}</button></div>
      <div className="delete-book-area"><button className="danger-btn" disabled={locked} onClick={()=>{if(window.confirm('¿Eliminar «'+book.title+'» de la biblioteca? Se borrarán la copia local, su portada, progreso, marcadores, notas, estadísticas y ficha de lectura. El archivo original que importaste no se eliminará.'))void run(remove)}}><Trash2 size={16}/> Eliminar de la biblioteca</button></div>
    </div>
  </div></div>
}
