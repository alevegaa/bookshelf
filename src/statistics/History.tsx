import { useMemo, useState } from 'react'
import { ArrowRight, BookCheck, CalendarDays, History, RotateCcw, Trash2 } from 'lucide-react'
import type { Book, BookPatch } from '../../electron/types'
import { finishedDates, localDay, type ReadingHistory } from '../../electron/readingStats'
import { count, duration } from './format'
import './history.css'

const displayDate=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('es-ES',{dateStyle:'medium'})

export function BookReadings({book,disabled,timed,change,read}:{
  book:Book; disabled:boolean; timed:boolean; change:(patch:BookPatch,open?:()=>void)=>void; read:()=>void
}){
  const [date,setDate]=useState(localDay)
  const past=book.previousReads??[]
  const complete=book.status==='Leído'
  const total=past.length+Number(complete)
  return <section className="book-readings">
    <div><h3><History size={16}/>Historial de lecturas</h3>
      {complete&&<button type="button" className="tool-btn" disabled={disabled||timed}
        title={timed?'Termina la sesión de estudio para releer':undefined}
        onClick={()=>change({readingAction:{type:'restart'}},read)}>
        <RotateCcw size={14}/>Empezar relectura</button>}
    </div>
    <p>{total?count(total,'lectura')+' '+(total===1?'terminada':'terminadas'):'Sin lecturas terminadas'}
      {complete?' · Al releer volverás al principio y conservarás tus notas y fechas.':''}</p>
    <details>
      <summary>Ver fechas y registrar otra lectura</summary>
      {complete&&<p>Finalización actual · {book.finishedOn?displayDate(book.finishedOn):'Sin fecha'}</p>}
      <div className="read-dates">
        {past.map((day,index)=>({day,index})).sort((a,b)=>(b.day??'').localeCompare(a.day??'')).map(({day,index})=>
          <div key={index}><span>{day?displayDate(day):'Sin fecha'}</span>
            <button type="button" disabled={disabled} aria-label={'Quitar lectura del '+(day??'historial sin fecha')} onClick={()=>{
              if(window.confirm('¿Quitar esta lectura del historial? Se conservarán el progreso y las anotaciones.'))
                change({readingAction:{type:'remove',index,date:day}})
            }}><Trash2 size={14}/></button>
          </div>)}
      </div>
      <div className="add-read"><input type="date" disabled={disabled} aria-label="Fecha de lectura anterior" min="1000-01-01"
        value={date} max={localDay()} onChange={e=>setDate(e.target.value)}/>
        <button type="button" className="tool-btn" disabled={disabled||!date||date>localDay()}
          onClick={()=>change({readingAction:{type:'register',date}})}>Registrar lectura</button>
      </div>
      <p>Cada fecha suma una lectura al objetivo de ese año. El progreso actual se conserva.</p>
    </details>
  </section>
}

type Row={book:Book;date:string;ms:number;pages:number;finished:number}
function timeline(books:Book[],history:ReadingHistory,year:number){
  const rows:Row[]=[]
  for(const book of books){
    const dates=new Map<string,number>()
    for(const date of finishedDates(book)) dates.set(date,(dates.get(date)??0)+1)
    const days=history.byBook[book.id]??{}
    for(const date of new Set([...dates.keys(),...Object.keys(days)])){
      if(!date.startsWith(year+'-'))continue
      const day=days[date]
      rows.push({date,book,ms:day?.ms??0,pages:day?.pages.length??0,finished:dates.get(date)??0})
    }
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.book.title.localeCompare(b.book.title,'es'))
}

export function HistoryPanel({books,history,year,editBook}:{
  books:Book[];history:ReadingHistory;year:number;editBook:(id:string)=>void
}){
  const [query,setQuery]=useState('')
  const [limit,setLimit]=useState(15)
  const [completed,setCompleted]=useState(false)
  const rows=useMemo(()=>timeline(books,history,year),[books,history,year])
  const matches=rows.filter(row=>(!completed||row.finished)&&
    (row.book.title+' '+row.book.author).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <section className="reading-panel activity-history">
    <header><h2><History size={17}/> Historial de lecturas · {year}</h2>
      <input type="search" aria-label="Filtrar historial" placeholder="Título o autor…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(15)}}/>
      <label><input type="checkbox" checked={completed} onChange={e=>setCompleted(e.target.checked)}/> Solo terminadas</label>
    </header>
    <p>Pulsa un título para ver sus fechas o iniciar una relectura. También puedes registrar fechas desde Detalles en la biblioteca.</p>
    {!matches.length&&<p>Sin lecturas para esta selección.</p>}
    {matches.slice(0,limit).map(({book,date,ms,pages,finished})=>
      <button className="history-row" key={book.id+date} onClick={()=>editBook(book.id)}>
        <time dateTime={date}>{displayDate(date)}</time>
        {finished?<BookCheck size={17}/>:<CalendarDays size={17}/>}
        <strong>{book.title}</strong>
        <span>{[finished>1?finished+' lecturas':finished?'Terminado':'',pages?count(pages,'página'):'',ms?duration(ms):''].filter(Boolean).join(' · ')}</span>
        <ArrowRight size={14}/>
      </button>)}
    {matches.length>limit&&<button className="tool-btn" onClick={()=>setLimit(limit+25)}>Ver más</button>}
  </section>
}
