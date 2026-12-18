import { useState } from 'react'
import { ArrowRight, Check, CircleCheck, CircleX, RotateCw } from 'lucide-react'
import { grades, schedule, type Card, type Grade, type Learning, type LearningCommand, type Quiz, type Result } from '../../electron/learning'
import { LearningDialog, feedback } from './Editor'

export type Change = (cmd:LearningCommand)=>Promise<Learning>
type Actions = {change:Change; close:()=>void}
const rating = {again:'Otra vez',hard:'Difícil',good:'Bien',easy:'Fácil'}
export function Review({cards,change,close,finish}:{cards:Card[];finish:()=>void}&Actions) {
  const [index,next] = useState(0)
  const [revealed,reveal] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [retry,setRetry]=useState(0)
  const card = cards[index]
  const grade = async (value:Grade)=>{
    if (busy) return
    setBusy(true)
    try {
      await change({type:'review',id:card.id,grade:value})
      if (value==='again') setRetry(n=>n+1)
      if (index+1===cards.length) finish()
      setError('')
      reveal(false)
      next(index+1)
    } catch (e) {setError(feedback(e))}
    finally {setBusy(false)}
  }
  return <LearningDialog title="Repaso espaciado" close={close}>
    <div className="lc-form">
      {card ? <>
        <div className="lc-between"><span>{card.topic || 'Tarjetas de hoy'}</span><b>{index+1} / {cards.length}</b></div>
        <progress value={index+1} max={cards.length}/>
        <div className="lc-flash"><small>Pregunta</small><h3>{card.question}</h3>
          {revealed && <><hr/><small>Respuesta</small><p>{card.answer}</p></>}</div>
        {!revealed ? <button className="lc-btn solid" onClick={()=>reveal(true)}><RotateCw size={16}/>Mostrar respuesta</button> :
          <><p>¿Cómo te ha salido? Elige cuándo volver a verla.</p>
            <div className="lc-ratings">{grades.map(g=>{
              const d = schedule(card.interval,g,Date.now()).interval
              return <button key={g} className="lc-btn" disabled={busy} onClick={()=>void grade(g)}>
                {rating[g]}<small>{d===0?(g==='hard'?'1 h':'10 min'):d===1?'Mañana':d+' días'}</small></button>
            })}</div></>}
      </>:<div className="lc-finish"><CircleCheck size={38}/><h3>Repaso completado</h3>
        <p>Has repasado {index} {index===1?'tarjeta':'tarjetas'}. {retry>0 && 'Para repetir en 10 minutos · '+retry}</p>
        <button className="lc-btn solid" onClick={close}>Terminar</button></div>}
      {error&&<div role="alert">{error}</div>}
    </div>
  </LearningDialog>
}

export function Exam({quiz,change,close,finish}:{quiz:Quiz;finish:()=>void}&Actions) {
  const [answers,set] = useState<number[]>(()=>quiz.questions.map(()=>-1))
  const [result,show]=useState<Result>()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [confirm,ask] = useState(false)
  const stop = ()=>{if(!busy){if(result||answers.every(a=>a<0)) close();else ask(true)}}
  const submit=async()=>{
    if (busy||result) return
    setBusy(true)
    try {
      const updated=await change({type:'submit',id:quiz.id,answers})
      show(updated.results[0])
      finish()
      document.querySelector('.learn-dialog')?.scrollTo(0,0)
    } catch(e){setError(feedback(e))}
    finally{setBusy(false)}
  }
  return <LearningDialog wide title={quiz.title} close={stop}>
    <div className="lc-form">
      {confirm ? <><h3>¿Salir sin corregir?</h3><p>Se perderán las respuestas de este intento.</p>
        <footer><button className="lc-btn" onClick={close}>Salir</button><button className="lc-btn solid" onClick={()=>ask(false)}>Seguir con el examen</button></footer></> :
        <>
          {result?<div className="lc-score" role="status"><b>{Math.round(result.correct/result.total*100)} %</b>
            <span>{result.correct} de {result.total} respuestas correctas</span></div>:
            <div className="lc-between"><span>Una respuesta por pregunta</span><strong>{answers.filter(a=>a>=0).length} / {quiz.questions.length}</strong></div>}
          {quiz.questions.map((q,i)=><fieldset className="lc-question" key={i}>
            <legend>{i+1}. {q.prompt}</legend>
            {q.options.map((o,j)=><label key={j} className={'lc-choice '+(result?j===q.correct?'correct':answers[i]===j?'wrong':'':'')}>
              <input type="radio" name={'reply-'+i} checked={answers[i]===j} disabled={!!result||busy}
                onChange={()=>set(answers.map((answer,n)=>n===i?j:answer))}/>
              <span>{o}</span>
              {result && (j===q.correct?<CircleCheck aria-label="Correcta" size={17}/>:answers[i]===j&&<CircleX aria-label="Incorrecta" size={17}/>)}
            </label>)}
          </fieldset>)}
          {error&&<div role="alert">{error}</div>}
          <footer>{result ? <button className="lc-btn solid" onClick={close}>Terminar<Check size={15}/></button> :
            <button className="lc-btn solid" disabled={busy||answers.includes(-1)} onClick={()=>void submit()}>Corregir examen<ArrowRight size={15}/></button>}</footer>
        </>}
    </div>
  </LearningDialog>
}
