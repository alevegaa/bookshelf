import { useEffect, useState } from 'react'
import { BookOpen, ChevronUp, Clock3, CloudRain, Coffee, Flame, Gauge, Headphones, Layers, Pause, Trees, Volume2, X } from 'lucide-react'
import { estimate, type paceFor } from '../../electron/pace'
import { isComic, type Book } from '../../electron/types'
import type { PageInfo } from './model'
import type { useAmbience } from './ambience'
import './readingBar.css'

const scenes=[['rain','Lluvia',CloudRain],['fire','Chimenea',Flame],['cafe','Cafetería',Coffee],['woods','Bosque',Trees]] as const
const effects=[['none','Ninguno'],['slide','Deslizar'],['paper','Papel']] as const
function remainingTime(ms:number){
  if(ms<60000)return Math.max(1,Math.round(ms/1000))+' s'
  const n=Math.ceil(ms/60000)
  return n<60?n+' min':Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':'')
}

export function ReadingBar({book,info,pace,ambient,studying,rest,continuous,hidden}:{
  book:Book; info?:PageInfo; pace:ReturnType<typeof paceFor>; ambient:ReturnType<typeof useAmbience>
  studying:boolean;rest:boolean;continuous:boolean;hidden:boolean
}){
  const [panel,setPanel]=useState<'speed'|'sound'|'effect'>()
  useEffect(()=>{
    if(hidden)setPanel(undefined)
    if(!panel)return
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setPanel(undefined)}
    window.addEventListener('keydown',escape)
    return()=>window.removeEventListener('keydown',escape)
  },[hidden,panel])
  const {options,change,error}=ambient
  const scene=scenes.find(s=>s[0]===options.scene)
  const {book:total,chapter}=estimate(info??{},pace)
  const speed=!isComic(book.format)&&pace.wpm && (book.format==='epub'||pace.ownWords||!pace.ownPages)
    ? Math.round(pace.wpm)+' ppm':pace.msPerPage?Math.round(pace.msPerPage/1000)+' s/pág.':''
  const toggle=(p:typeof panel)=>setPanel(old=>p===old?undefined:p)
  const effect=effects.find(e=>e[0]===options.effect)
  if(hidden)return null
  return <footer className="reading-strip" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPanel(undefined)}}}>
    {panel&&<><button className="strip-outside" aria-label="Cerrar panel de lectura" onClick={()=>setPanel(undefined)}/>
      <section className={'strip-options '+panel} aria-label="Preferencias de lectura">
        <header><strong>{panel==='sound'?'Sonidos ambientales':panel==='effect'?'Paso de página':'Tu ritmo de lectura'}</strong>
          <button aria-label="Cerrar panel" onClick={()=>setPanel(undefined)}><X size={15}/></button></header>
        {panel==='speed'?<>
          {speed&&<b>{speed.endsWith(' ppm')?speed.replace('ppm','palabras por minuto'):speed}</b>}
          <p>El ritmo se calcula al avanzar página a página. Solo se mide el tiempo activo de lectura por ocio, sin narración ni saltos rápidos.</p>
          <p>{book.format==='epub'?'El tiempo se estima con las palabras que quedan desde esta página.':
            'El tiempo se estima con tu media por página.'} {book.format==='pdf'?'El tiempo del capítulo requiere un índice de páginas.':''}</p>
          <p>{studying?'En estudio ves una referencia de tu ritmo de ocio.':speed&&!pace.ownPages?'De momento se usa tu ritmo en otros libros.':!speed?'Lee una página y avanza para obtener la primera estimación.':''}</p>
        </>:panel==='sound'?<>
          <div className="strip-scenes">{scenes.map(([id,label,Icon])=>
            <button key={id} aria-pressed={options.scene===id} onClick={()=>change({scene:options.scene===id?undefined:id})}>
              <Icon size={18}/>{label}
            </button>)}</div>
          <label><Volume2 size={16}/><input aria-label="Volumen ambiental" type="range" min="0" max="100" value={options.volume}
            onChange={e=>change({volume:Number(e.target.value)})}/><output>{options.volume}%</output></label>
          {scene&&<button className="stop-ambience" onClick={()=>change({scene:undefined})}><Pause size={14}/> Detener ambiente</button>}
          {rest&&<p>En pausa durante el descanso.</p>}
        </>:<>
          <div className="strip-effects">{effects.map(([id,label])=><button key={id} aria-pressed={options.effect===id}
            onClick={()=>change({effect:id})}>{label}</button>)}</div>
          <label><input type="checkbox" checked={options.rustle} onChange={e=>change({rustle:e.target.checked})}/>Sonido de papel</label>
          <p>La animación respeta el ajuste de movimiento reducido de tu equipo.</p>
        </>}
        {error&&<p role="alert">No se pudo iniciar el audio. Comprueba el dispositivo de sonido.</p>}
      </section></>}
    <button className="strip-pace" aria-label="Tu ritmo de lectura" aria-expanded={panel==='speed'} onClick={()=>toggle('speed')}>
      <Gauge size={16}/>{speed||'Aprendiendo tu ritmo'}
      {total&&<span><BookOpen size={14}/>Libro · {remainingTime(total)}</span>}
      {chapter&&<span><Clock3 size={14}/>Capítulo · {remainingTime(chapter)}</span>}
    </button>
    <div className="strip-spacer"/>
    {!continuous&&<button aria-label="Paso de página" title="Paso de página" aria-expanded={panel==='effect'} onClick={()=>toggle('effect')}>
      <Layers size={15}/>{effect?.[1]}<ChevronUp size={13}/></button>}
    <button aria-label="Sonidos ambientales" className={scene?'scene-active':''} aria-expanded={panel==='sound'} onClick={()=>toggle('sound')}>
      <Headphones size={16}/>{scene?scene[1]:'Ambiente'}<ChevronUp size={13}/></button>
  </footer>
}
