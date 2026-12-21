import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, ChevronRight, FolderPlus, FolderSearch, Heart, Layers, ListPlus, Pencil, Plus, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react'
import type { Book, BookPatch, FolderCommand, LibraryApi, Organization, OrganizeCommand, Scan } from '../electron/types'
import { groupSeries, seriesKey, volumeOf } from '../electron/series'
import { BookCover } from './BookCover'
import './organizer.css'

const tabs=['Sagas y tomos','Lista de deseos','Papelera','Carpetas']
const icons=[Layers,Heart,Trash2,FolderSearch]
const message=(error:unknown)=>error instanceof Error?error.message:'No se pudo completar la operación.'
type Props={
  books:Book[]; api:LibraryApi; scan:Scan; pending:boolean
  folders:(command:FolderCommand)=>Promise<string>
  read:(b:Book)=>void; replace:(b:Book)=>void; restored:(id:string)=>Promise<void>
}

export function Organizer({books,api,scan,pending,folders,read,replace,restored}:Props){
  const [tab,setTab]=useState(0)
  const [data,setData]=useState<Organization>({wishes:[],totals:{},trash:[]})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [key,setKey]=useState('')
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState<string[]>([])
  const [editor,setEditor]=useState<{book:Book;name:string;number:number;order?:number}>()
  const [limit,setLimit]=useState(12)
  const dialog=useRef<HTMLDialogElement>(null)
  const series=useMemo(()=>groupSeries(books,data.totals),[books,data.totals])
  const active=series.find(g=>g.key===key)??series[0]
  const found=scan.found.filter(f=>selected.includes(f.id))
  const counts=[series.length,data.wishes.length,data.trash.length,scan.found.length]
  useEffect(()=>{
    let live=true
    void api.organize().then(result=>{if(live)setData(result)}).catch(e=>{if(live)setError(message(e))})
    return ()=>{live=false}
  },[api,books.length])
  useEffect(()=>{if(editor&&!dialog.current?.open)dialog.current?.showModal()},[editor])
  const run=async(task:()=>Promise<void>)=>{
    if(busy||pending)return
    setBusy(true);setError('');setNotice('')
    try{await task();return true}catch(e){setError(message(e));return false}finally{setBusy(false)}
  }
  const change=(command:OrganizeCommand,success='')=>run(async()=>{
    const result=await api.organize(command)
    setData(result)
    if(command.type==='restore')await restored(command.id)
    if(result.warnings.length)setError(result.warnings.join('\n'))
    else setNotice(success)
  })
  const folderAction=(command:FolderCommand)=>run(async()=>{
    setNotice(await folders(command))
    setSelected([])
  })
  const edit=(book:Book,add=false)=>{
    const v=volumeOf(book)
    setError('');setNotice('')
    setEditor({book,name:v?.name??(add?'':active?.name??''),number:v?.number??1,order:v?.order})
  }
  const save=(volume:BookPatch['volume'])=>run(async()=>{
    if(!editor)return
    const book=await api.updateBook(editor.book.id,{volume})
    replace(book)
    setKey(seriesKey(volumeOf(book)?.name??''))
    setEditor(undefined)
  })
  const match=(name:string)=>seriesKey(name).includes(seriesKey(query))
  return <>
    <header className="topbar"><div className="breadcrumb">Mi biblioteca <span>/</span> <b>Organizar</b></div></header>
    <div className="content organize">
      <h1>Organizar<span>.</span></h1>
      <nav className="org-tabs" aria-label="Organizar biblioteca">{tabs.map((name,i)=>{
        const Icon=icons[i]
        return <button key={name} aria-pressed={tab===i} onClick={()=>{setTab(i);setError('');setNotice('');setQuery('')}}>
          <Icon size={16}/>{name}<small>{counts[i]}</small>
        </button>
      })}</nav>
      {error&&!editor&&<p role="alert" className="dialog-error">{error}</p>}
      {notice&&<p role="status" className="library-notice">{notice}</p>}
      <fieldset disabled={busy||pending} className="org-body">
      {tab===0&&<>
        <div className="org-head"><div><h2>Orden de lectura</h2><p>Se agrupan por la ficha del EPUB, el título o el nombre del archivo.</p></div>
          <button className="primary-btn" disabled={!books.length} onClick={()=>edit(books[0],true)}><Plus size={16}/>Asignar libro</button>
        </div>
        {!active?<div className="empty"><Layers size={32}/><h3>Aún no hay sagas</h3><p>Importa títulos como «Duna 01» o «Norte · Tomo 3». También puedes asignar un libro a mano.</p></div>:
        <div className="org-grid">
          <div className="org-index">
            <input type="search" aria-label="Filtrar sagas" placeholder="Filtrar sagas" value={query} onChange={e=>setQuery(e.target.value)}/>
            {series.filter(g=>match(g.name)).map(g=><button key={g.key} aria-pressed={g.key===active.key} onClick={()=>{setKey(g.key);setLimit(12);setNotice('')}}>
              <BookCover book={g.items[0].book}/><span><b>{g.name}</b>
              <small>{g.owned} {g.owned===1?'tomo':'tomos'}{g.missing.length?' · Faltan '+g.missing.length:''}</small>
              </span><ChevronRight size={14}/>
            </button>)}
          </div>
          <section className="org-series" key={active.key}>
            <div className="org-head"><div><h2>{active.name}</h2><p>{active.items.filter(i=>i.book.status==='Leído').length} de {active.items.length} libros leídos</p></div>
            <form onSubmit={e=>{e.preventDefault();void change({type:'total',name:active.name,total:Number(new FormData(e.currentTarget).get('total'))},'Total actualizado.')}}>
              <label>Total de tomos<input type="number" placeholder="Auto" min={Math.max(...active.items.map(i=>i.volume.number))} max={9999} name="total" defaultValue={active.total||''}/></label>
              <button className="tool-btn" title="Guardar total" aria-label="Guardar total"><Check size={16}/></button>
            </form></div>
            <div className="org-missing">
              <strong>{active.missing.length?'Te faltan '+active.missing.length:active.total?'Saga completa':'Sin huecos hasta el tomo '+active.last}</strong>
              {!active.total&&<small>Indica el total para comprobar también los últimos tomos.</small>}
              {!!active.missing.length&&<div>{active.missing.slice(0,limit).map(n=>{
                const title=active.name+' · Tomo '+n
                const saved=data.wishes.some(w=>w.title===title)
                return <button className="tool-btn" key={n} disabled={saved} aria-label={(saved?'En deseos, tomo ':'Añadir a deseos, tomo ')+n}
                  title={saved?'En tu lista de deseos':'Añadir a la lista de deseos'}
                  onClick={()=>void change({type:'wish',title,author:''},title+' añadido a tu lista de deseos.')}>
                  <Heart size={13} fill={saved?'currentColor':'none'}/>Tomo {n}</button>
              })}{active.missing.length>limit&&<button className="tool-btn" onClick={()=>setLimit(n=>n+24)}>Ver más</button>}</div>}
            </div>
            {active.items.map(({book,volume})=><div key={book.id} className="org-row">
              <span className="org-number">{volume.order??volume.number}</span>
              <div><b>{book.title}</b><small>Tomo {volume.number} · {book.status}{active.next?.book.id===book.id?' · Siguiente disponible':''}</small></div>
              <button className="tool-btn" title={'Leer '+book.title} onClick={()=>read(book)}><BookOpen size={15}/>{book.location?'Seguir':'Leer'}</button>
              <button className="tool-btn" title={'Editar '+book.title} aria-label={'Editar '+book.title} onClick={()=>edit(book)}><Pencil size={14}/></button>
            </div>)}
          </section>
        </div>}
      </>}
      {tab===1&&<>
        <h2>Lista de deseos</h2>
        <p>Guarda libros que quieras conseguir o añade los tomos que te faltan desde Sagas.</p>
        <form className="org-wish" onSubmit={e=>{
          e.preventDefault()
          const form=e.currentTarget,fields=new FormData(form)
          void change({type:'wish',title:String(fields.get('title')),author:String(fields.get('author'))},'Añadido a tu lista de deseos.')
            .then(saved=>{if(saved&&form.isConnected)form.reset()})
        }}>
          <input required name="title" placeholder="Título del libro" aria-label="Título del libro" maxLength={300}/>
          <input name="author" placeholder="Autor (opcional)" aria-label="Autor" maxLength={300}/>
          <button className="primary-btn"><ListPlus size={16}/>Añadir</button>
        </form>
        {data.wishes.map(w=><div className="org-row" key={w.id}><Heart size={17}/><div><b>{w.title}</b><small>{w.author}</small></div>
          <button className="tool-btn" onClick={()=>void change({type:'forget',id:w.id})}>Quitar</button></div>)}
      </>}
      {tab===2&&<>
        <h2>Papelera</h2>
        <p>Los libros se conservan hasta que los elimines definitivamente. Al restaurarlos vuelven sus notas, su progreso y sus colecciones disponibles.</p>
        {!data.trash.length&&<div className="empty"><Trash2 size={26}/><h3>La papelera está vacía</h3></div>}
        {data.trash.map(({book,removedAt})=><div key={book.id} className="org-row"><div><b>{book.title}</b>
          <small>{book.author} · {book.progress}% leído · {new Date(removedAt).toLocaleDateString('es-ES')}</small></div>
          <button className="tool-btn" onClick={()=>void change({type:'restore',id:book.id},'Libro restaurado.')}>
            <RotateCcw size={15}/>Restaurar</button>
          <button className="danger-btn" onClick={()=>void change({type:'purge',id:book.id})}>Eliminar definitivamente</button>
        </div>)}
      </>}
      {tab===3&&<>
        <div className="org-head"><div><h2>Carpetas supervisadas</h2><p>Se revisan cada 30 segundos mientras BookShelf está abierto. Solo se comprueba el primer nivel.</p></div>
          <button className="primary-btn" onClick={()=>void folderAction({type:'choose'})}><FolderPlus size={16}/>Añadir carpeta</button></div>
        {scan.folders.map(f=><div className="org-row" key={f.id}><FolderSearch size={17}/><div><b>{f.path}</b>
          <small>{f.offline?'Carpeta no disponible':'Supervisión activa'}</small></div>
          <button className="tool-btn" onClick={()=>void folderAction({type:'remove',id:f.id})}>Dejar de revisar</button></div>)}
        <div className="org-head org-files"><div><h2>Archivos detectados</h2><p>Elige qué importar. Se omitirán las copias idénticas.</p></div>
          <button className="tool-btn" onClick={()=>void folderAction({type:'scan'})}><RefreshCw size={14}/>Revisar ahora</button></div>
        {!scan.found.length?<p>No hay archivos nuevos.</p>:<>
          <div className="org-select">
            <button className="tool-btn" onClick={()=>setSelected(found.length===scan.found.length?[]:scan.found.map(f=>f.id))}>{found.length===scan.found.length?'Desmarcar':'Seleccionar todo'}</button>
            <button className="tool-btn" disabled={!found.length} onClick={()=>void folderAction({type:'ignore',ids:selected})}>Ignorar</button>
            <button className="primary-btn" disabled={!found.length} onClick={()=>void folderAction({type:'import',ids:selected})}>Importar ({found.length})</button>
          </div>
          {scan.found.map(f=><label className="org-row" key={f.id}>
            <input type="checkbox" checked={selected.includes(f.id)} onChange={e=>setSelected(e.target.checked?[...selected,f.id]:selected.filter(id=>id!==f.id))}/>
            <div><b>{f.name}</b><small>{scan.folders.find(folder=>folder.id===f.folder)?.path}</small></div>
          </label>)}
        </>}
      </>}
      </fieldset>
    </div>
    {editor&&<dialog className="org-dialog" ref={dialog} onCancel={()=>setEditor(undefined)}>
      <form key={editor.book.id} onSubmit={e=>{
        e.preventDefault()
        const fields=new FormData(e.currentTarget)
        void save({name:String(fields.get('name')),number:Number(fields.get('number')),order:Number(fields.get('order'))||undefined})
      }}>
        <div className="org-head"><h2>Asignar a una saga</h2><button className="tool-btn" type="button" aria-label="Cerrar" onClick={()=>setEditor(undefined)}><X size={15}/></button></div>
        <label>Libro<select value={editor.book.id} onChange={e=>edit(books.find(b=>b.id===e.target.value)!,true)}>
          {books.map(b=><option key={b.id} value={b.id}>{b.title} · {b.author}</option>)}</select></label>
        <label>Nombre de la saga<input list="org-series" name="name" required maxLength={160} defaultValue={editor.name}/></label>
        <datalist id="org-series">{series.map(g=><option value={g.name} key={g.key}/>)}</datalist>
        <div className="org-pair"><label>Tomo<input name="number" type="number" min={1} max={9999} required defaultValue={editor.number}/></label>
          <label>Orden de lectura<input name="order" type="number" min={1} max={9999} defaultValue={editor.order} placeholder="Según el tomo"/></label></div>
        {error&&<p role="alert" className="dialog-error">{error}</p>}
        <div className="org-select"><button type="button" className="tool-btn" disabled={busy} onClick={()=>void save('auto')}>Detectar</button>
          <button type="button" className="tool-btn" disabled={busy} onClick={()=>void save(null)}>Sin saga</button>
          <button className="primary-btn" disabled={busy}>Guardar</button></div>
      </form>
    </dialog>}
  </>
}
