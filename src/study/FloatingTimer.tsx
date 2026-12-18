import { useEffect, useState } from 'react'
import { ArrowDownLeft, GripHorizontal, Pause, Play, SkipForward } from 'lucide-react'
import type { FloatAPI, StudyState } from '../../electron/study'
import { Countdown } from './StudyTimer'

export function FloatingTimer({api}:{api:FloatAPI}) {
  const [state,set] = useState<StudyState|null>(null)
  useEffect(()=>{
    let received=false
    const off=api.subscribe(s=>{received=true;set(s)})
    void api.get().then(s=>{if (!received) set(s)})
    return ()=>{received=true;off()}
  },[api])
  if (!state) return null
  const paused = state.deadline===null && state.phase!=='done'
  return <div className="study-float external" data-phase={state.phase} data-paused={paused}>
    <div className="float-handle" title="Arrastra para mover"><GripHorizontal size={17}/></div>
    <div className="study-bubble"><Countdown key={state.deadline} state={state}/></div>
    <div className="float-tools">
      {state.phase!=='done' && <>
        <button title={paused?'Reanudar':'Pausar'} onClick={()=>void api.action(paused?'resume':'pause')}>
          {paused?<Play size={15}/>:<Pause size={15}/>}</button>
        <button title="Saltar intervalo" onClick={()=>void api.action('skip')}><SkipForward size={15}/></button>
      </>}
      <button title="Volver a BookShelf" onClick={()=>void api.action('return')}><ArrowDownLeft size={16}/> {state.phase==='done'&&'Volver'}</button>
    </div>
  </div>
}
