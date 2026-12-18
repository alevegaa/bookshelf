import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { localDay } from '../../electron/readingStats'
import type { Card, Task } from '../../electron/learning'
import type { ReactNode } from 'react'

export const prettyDay = (day:string) => new Date(day+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long'})
export function Calendar({tasks,cards,create,rows,review,today}:{
  tasks:Task[];cards:Card[];create:(day:string)=>void;rows:(tasks:Task[])=>ReactNode;review:()=>void;today:string
}) {
  const [selected,select] = useState(today)
  const first=new Date(selected+'T12:00:00')
  first.setDate(1)
  const shift = (months:number)=>{
    const date=new Date(first)
    date.setMonth(date.getMonth()+months)
    select(localDay(date))
  }
  const start = (first.getDay()+6)%7
  const days = new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const dates = Array.from({length:Math.ceil((days+start)/7)*7},(_,i)=>{
    const d = new Date(first)
    d.setDate(i-start+1)
    return localDay(d)
  })
  const due = new Map<string,number>()
  for(const card of cards){
    const date=localDay(new Date(card.due))
    const day=date<today?today:date
    due.set(day,(due.get(day)||0)+1)
  }
  const count=due.get(selected)||0
  return <div className="lc-calendar">
    <section className="lc-panel">
      <div className="lc-between">
        <h2 className="lc-month">{first.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</h2>
        <div className="lc-row"><button className="lc-icon" aria-label="Mes anterior" onClick={()=>shift(-1)}><ChevronLeft size={17}/></button>
          <button className="lc-btn" onClick={()=>select(today)}>Hoy</button>
          <button className="lc-icon" aria-label="Mes siguiente" onClick={()=>shift(1)}><ChevronRight size={17}/></button></div>
      </div>
      <div className="lc-grid">
        {['L','M','X','J','V','S','D'].map(d=><small key={d}>{d}</small>)}
        {dates.map(day=>{
          const planned=tasks.filter(t=>t.day===day)
          const cards=due.get(day)||0
          return <button key={day} aria-pressed={day===selected} aria-label={day} title={planned.length+' tareas · '+cards+' tarjetas'}
            data-out={!day.startsWith(selected.slice(0,7))} aria-current={day===today?'date':undefined} onClick={()=>select(day)}>
            {Number(day.slice(-2))}
            <span>{!!planned.length&&<i className={planned.every(t=>t.done)?'done':''}/>}{!!cards&&<i className="due"/>}</span>
          </button>
        })}
      </div>
      <div className="lc-legend"><span><i/>Tareas</span><span><i className="done"/>Completadas</span><span><i className="due"/>Repasos</span></div>
    </section>
    <section className="lc-panel">
      <div className="lc-between"><h2>{prettyDay(selected)}</h2>
        <button className="lc-btn" onClick={()=>create(selected)}><Plus size={15}/>Tarea</button></div>
      {!!count && <div className="lc-reminder">{count} {count===1?'tarjeta programada':'tarjetas programadas'}
        {selected===today&&<button className="lc-link" onClick={review}>Repasar</button>}</div>}
      {rows(tasks.filter(t=>t.day===selected))}
    </section>
  </div>
}
