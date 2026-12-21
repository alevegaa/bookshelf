import { validRule, type SmartFilter } from '../electron/collections'
import { SmartRules } from './SmartRules'
import { useState } from 'react'
import { BookOpen, Search, Save, Trash2, Folder, ListFilter } from 'lucide-react'
import type { Book, Collection, CollectionDraft } from '../electron/types'

export function CollectionDialog({collection,books,initialIds,close,save,remove}:{collection?:Collection;books:Book[];initialIds:string[];close:()=>void;save:(draft:CollectionDraft)=>Promise<void>;remove:()=>Promise<void>}) {
  const [name,setName]=useState(collection?.name??'')
  const [ids,setIds]=useState<string[]>(collection?.bookIds??initialIds)
  const [automatic,setAutomatic]=useState(!!collection?.smart)
  const [filter,setFilter]=useState<SmartFilter>(collection?.smart ?? {mode:'all',rules:[{field:'status',operator:'eq',value:'Pendiente'}]})
  const valid = !!name.trim() && (!automatic || filter.rules.every(validRule))
  const [query,setQuery]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const visible=books.filter(b=>normalize(b.title+' '+b.author+' '+b.genre).includes(normalize(query)))
  const selected=new Set(ids)
  const allSelected=visible.length>0&&visible.every(b=>selected.has(b.id))
  const run=async(action:()=>Promise<void>)=>{
    if(busy)return
    setBusy(true);setError('')
    try{await action()}catch(err){setError(err instanceof Error?err.message:'No se pudo guardar la colección.');setBusy(false)}
  }
  return <div className="modal-backdrop" onClick={()=>{if(!busy)close()}}>
    <form className="collection-modal" role="dialog" aria-modal="true" aria-label={collection?'Gestionar colección':'Nueva colección'} onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();if(valid)void run(()=>save(automatic ? {name,bookIds:[],smart:filter} : {name,bookIds:ids}))}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();if(!busy)close()}}}>
      <button type="button" className="modal-close" aria-label="Cerrar" onClick={close} disabled={busy}>×</button>
      <h2>{collection?'Gestionar colección':'Nueva colección'}</h2>
      {!collection && <div className="collection-types" role="group" aria-label="Tipo de colección">
        <button type="button" disabled={busy} aria-label="Manual" aria-pressed={!automatic} onClick={()=>setAutomatic(false)}>
          <Folder size={20}/> Manual<small>Elige los libros uno a uno</small></button>
        <button type="button" disabled={busy} aria-label="Inteligente" aria-pressed={automatic} onClick={()=>setAutomatic(true)}>
          <ListFilter size={20}/> Inteligente<small>Se actualiza con tus filtros</small></button>
      </div>}
      <label className="collection-name-label">Nombre de la colección<input autoFocus required maxLength={80} placeholder="Ej. Oposiciones, mi saga favorita…" value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label>
      {automatic ? <SmartRules filter={filter} books={books} change={setFilter} busy={busy}/> : <>
      <div className="collection-select-head"><strong>Libros de la colección</strong><span>{ids.length} seleccionados</span></div>
      <div className="collection-picker-tools"><div className="search"><Search size={16}/><input aria-label="Buscar libros de la colección" placeholder="Buscar por título, autor o género…" value={query} onChange={e=>setQuery(e.target.value)}/></div><button type="button" className="tool-btn" disabled={busy||!visible.length} onClick={()=>setIds(prev=>allSelected?prev.filter(id=>!visible.some(b=>b.id===id)):[...new Set([...prev,...visible.map(b=>b.id)])])}>{allSelected?'Quitar visibles':'Seleccionar visibles'}</button></div>
      <div className="collection-picker">
        {visible.length?visible.map(b=><label className="collection-book-option" key={b.id}><input type="checkbox" checked={selected.has(b.id)} disabled={busy} onChange={e=>setIds(prev=>e.target.checked?[...prev,b.id]:prev.filter(id=>id!==b.id))}/><BookOpen size={16}/><span><strong>{b.title}</strong><small>{b.author} · {(b.sourceFormat??b.format).toUpperCase()}</small></span></label>):<p>{books.length?'No hay libros que coincidan.':'Importa libros para añadirlos a la colección cuando quieras.'}</p>}
      </div>
      </>}
      {error&&<p className="dialog-error" role="alert">{error}</p>}
      <div className="collection-modal-actions">
        {collection&&<button type="button" className="danger-btn" disabled={busy} onClick={()=>{if(window.confirm('¿Eliminar la colección «'+collection.name+'»? Todos sus libros permanecerán en tu biblioteca.'))void run(remove)}}><Trash2 size={16}/> Eliminar colección</button>}
        <div className="collection-save-actions"><button type="button" className="tool-btn" disabled={busy} onClick={close}>Cancelar</button><button type="submit" className="primary-btn" disabled={busy||!valid}><Save size={16}/> {collection?'Guardar colección':'Crear colección'}</button></div>
      </div>
    </form>
  </div>
}
