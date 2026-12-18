import { useState } from 'react'
import { BookOpen, CheckCircle2, Coffee, Repeat2, Target, Timer } from 'lucide-react'
import { localDay } from '../../electron/readingStats'
import { emptyDay, type Learning, type Result } from '../../electron/learning'

function duration(ms:number) {
  const mins=Math.floor(ms/60000)
  if (mins>=60) return Math.floor(mins/60)+' h '+(mins%60)+' min'
  return mins || ms===0 ? mins+' min' : Math.max(1,Math.floor(ms/1000))+' s'
}
const ratio = (hits:number,total:number)=>total?Math.round(hits/total*100)+' %':'—'
export function Results({results}:{results:Result[]}) {
  if (!results.length) return <p className="lc-empty">Cuando completes un examen verás aquí el resultado de cada intento.</p>
  return <div className="lc-list">{results.map((r,i)=><div className="lc-line" key={i}>
    <Target size={17}/><div className="lc-grow"><strong>{r.title}</strong>
      <small>{new Date(r.at).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'})}</small></div>
    <span>{r.correct} / {r.total}</span><b className="lc-tag">{ratio(r.correct,r.total)}</b>
  </div>)}</div>
}

export function Performance({data,today,compact=false}:{data:Learning;today:string;compact?:boolean}) {
  const [range,setRange]=useState(7)
  const period = compact?1:range
  const days = Array.from({length:period},(_,i)=>{
    const date=new Date(today+'T12:00:00')
    date.setDate(date.getDate()+1-period+i)
    const day=localDay(date)
    return {day,date,...(data.days[day]||emptyDay())}
  })
  const results=period?data.results.filter(r=>r.day>=days[0].day && r.day<=today):data.results
  const peak=Math.max(1,...days.map(d=>d.studyMs+d.restMs))
  const total = emptyDay()
  for (const day of period?days:Object.values(data.days)) {
    for(const k of Object.keys(total) as (keyof typeof total)[]) total[k]+=day[k]
  }
  const score=results.reduce((a,r)=>a+r.correct,0)
  const questions=results.reduce((a,r)=>a+r.total,0)
  const stats=[
    {label:'Estudio',value:duration(total.studyMs),Icon:Timer},
    {label:'Descanso',value:duration(total.restMs),Icon:Coffee},
    {label:'Ciclos completos',value:total.cycles,Icon:Repeat2},
    {label:'Repasos',value:total.reviews,Icon:BookOpen},
    {label:'Recordadas',value:ratio(total.remembered,total.reviews),Icon:CheckCircle2},
    {label:'Aciertos en test',value:ratio(score,questions),Icon:Target}
  ]
  return <>
    {!compact&&<div className="lc-between"><h2>Rendimiento de estudio</h2>
      <select aria-label="Periodo de estudio" value={range} onChange={e=>setRange(Number(e.target.value))}>
        <option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="0">Todo el historial</option>
      </select></div>}
    <div className={'lc-stats'+(compact?' compact':'')}>{stats.slice(0,compact?4:6).map(({label,value,Icon})=>
      <div key={label}><Icon size={17}/><strong>{value}</strong><small>{label}</small></div>)}</div>
    {!compact&&<>
      {period>1&&<div className="lc-panel">
        <div className="lc-between"><h2>Tiempo por día</h2><div className="lc-legend"><span><i/>Estudio</span><span><i className="done"/>Descanso</span></div></div>
        <div className="lc-chart">{days.map(d=><div key={d.day} title={d.day+' · Estudio '+duration(d.studyMs)+' · Descanso '+duration(d.restMs)}>
          <div><i style={{height:(100*d.studyMs/peak)+'%'}}/><i style={{height:(100*d.restMs/peak)+'%'}}/></div>
          <small>{period===7?d.date.toLocaleDateString('es-ES',{weekday:'short'}):d.date.getDate()}</small></div>)}</div>
      </div>}
      <p className="lc-help">El estudio incluye el tiempo del temporizador y la actividad sin temporizador en libros de estudio, repasos y exámenes. Cada bloque de estudio que llega a cero suma un ciclo. Las pausas manuales quedan fuera.</p>
      <div className="lc-panel"><h2>Resultados · {results.length} {results.length===1?'intento':'intentos'}</h2><Results results={results}/></div>
    </>}
  </>
}
