import { useState } from 'react'
import { BookOpen, ImagePlus, RefreshCw, Save } from 'lucide-react'
import type { Book, BookPatch, Status } from '../electron/types'
import { BookCover } from './BookCover'

export function BookDetails({book,update,read,close,refresh,chooseCover,busy,genres}:{book:Book;genres:string[];update:(patch:BookPatch)=>Promise<void>;read:()=>void;close:()=>void;refresh:()=>Promise<void>;chooseCover:()=>Promise<void>;busy:boolean}) {
  const [draft,setDraft]=useState<Partial<BookPatch>>({})
  const [genreChoice,setGenreChoice]=useState<string>()
  const [custom,setCustom]=useState('')
  const title=draft.title??book.title
  const author=draft.author??book.author
  const genre=genreChoice??book.genre
  const status=draft.status??book.status
  const save=async()=>{
    const patch:BookPatch={...draft}
    if(genreChoice!==undefined)patch.genre=genreChoice==='__custom'?(custom.trim()||'Otros'):genreChoice
    await update(patch)
    setDraft({});setGenreChoice(undefined)
  }
  return <div className="modal-backdrop" onClick={close}><div className="detail-modal" role="dialog" aria-modal="true" aria-label="Detalles del libro" onClick={e=>e.stopPropagation()}>
    <button className="modal-close" aria-label="Cerrar" onClick={close}>×</button>
    <div className="detail-cover-column"><BookCover book={book} detail/><button className="tool-btn" onClick={()=>void chooseCover()} disabled={busy}><ImagePlus size={16}/> Cambiar portada</button><button className="tool-btn" onClick={()=>{if(window.confirm('¿Volver a extraer el título, autor y portada del archivo? Los metadatos detectados sustituirán los actuales.'))void refresh()}} disabled={busy}><RefreshCw size={15}/> Extraer del archivo</button></div>
    <div className="modal-copy"><h2>Detalles del libro</h2><p>{book.format.toUpperCase()} · {book.progress}% leído</p>
      <label>Título<input value={title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
      <label>Autor<input value={author} onChange={e=>setDraft(d=>({...d,author:e.target.value}))}/></label>
      <label>Género<select value={genre} onChange={e=>setGenreChoice(e.target.value)}>{genres.map(g=><option key={g}>{g}</option>)}<option value="__custom">Crear otro género…</option></select></label>
      {genre==='__custom'&&<label>Género personalizado<input placeholder="Escribe el género" value={custom} onChange={e=>setCustom(e.target.value)}/></label>}
      <label>Estado<select value={status} onChange={e=>setDraft(d=>({...d,status:e.target.value as Status}))}><option>Pendiente</option><option>En lectura</option><option>Leído</option></select></label>
      <div className="details-actions"><button className="tool-btn" disabled={!title.trim()||!author.trim()||busy} onClick={()=>void save()}><Save size={16}/> Guardar cambios</button><button className="primary-btn" disabled={busy} onClick={()=>{void save().then(read)}}><BookOpen size={17}/> {book.location?'Continuar lectura':'Leer ahora'}</button></div>
    </div>
  </div></div>
}
