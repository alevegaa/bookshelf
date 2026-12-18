import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Plus, Trash2, X } from 'lucide-react'
import type { Annotation, Book } from '../../electron/types'
import type { Card, Material, Question, Quiz } from '../../electron/learning'
import { localDay } from '../../electron/readingStats'
import './learning.css'

export function newCard(bookId='',answer='',sourceId='',topic=''):Card {
  return {kind:'card',id:'',bookId,topic,question:'',answer,sourceId,due:0,interval:0}
}
function question():Question {return {prompt:'',options:['',''],correct:0}}
export function blank(kind:Material['kind'],day=localDay()):Material {
  const base = {id:'',title:'',bookId:'',topic:''}
  switch(kind) {
    case 'card': return newCard()
    case 'quiz': return {...base,kind,questions:[question()]}
    case 'note': return {...base,kind,body:''}
    case 'task': return {...base,kind,day,done:false}
  }
}

export function LearningDialog({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog = ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog className={'learn learn-dialog'+(wide?' wide':'')} ref={ref} aria-label={title}
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();close()}}>
    <header><h2>{title}</h2><button className="lc-icon" aria-label="Cerrar ventana" onClick={close}><X size={19}/></button></header>
    {children}
  </dialog>
}

function QuizFields({quiz,change}:{quiz:Quiz;change:(item:Quiz)=>void}) {
  const update=(index:number,q:Question)=>change({...quiz,questions:quiz.questions.map((old,i)=>i===index?q:old)})
  return <>
    <p>Escribe las opciones y marca la respuesta correcta de cada pregunta.</p>
    {quiz.questions.map((q,i)=><fieldset className="lc-question" key={i}>
      <legend>Pregunta {i+1}</legend>
      <div className="lc-row">
        <input aria-label={'Pregunta '+(i+1)} value={q.prompt} required maxLength={1000} placeholder="Enunciado"
          onChange={e=>update(i,{...q,prompt:e.target.value})}/>
        {quiz.questions.length>1&&<button type="button" className="lc-icon" aria-label={'Quitar pregunta '+(i+1)}
          onClick={()=>change({...quiz,questions:quiz.questions.filter((_,n)=>n!==i)})}><Trash2 size={16}/></button>}
      </div>
      {q.options.map((option,j)=><div className="lc-row lc-option" key={j}>
        <input type="radio" name={'correct-'+i} checked={q.correct===j} aria-label={'Correcta '+(i+1)+' · '+(j+1)}
          onChange={()=>update(i,{...q,correct:j})}/>
        <input required maxLength={500} placeholder={'Opción '+(j+1)} aria-label={'Opción '+(i+1)+' · '+(j+1)} value={option}
          onChange={e=>update(i,{...q,options:q.options.map((o,n)=>j===n?e.target.value:o)})}/>
        {q.options.length>2 && <button type="button" className="lc-icon" aria-label="Quitar opción" onClick={()=>update(i,
          {...q,options:q.options.filter((_,n)=>n!==j),correct:j===q.correct?0:q.correct-Number(q.correct>j)})}><X size={15}/></button>}
      </div>)}
      {q.options.length<6 && <button className="lc-link" type="button" onClick={()=>update(i,{...q,options:[...q.options,'']})}>
        <Plus size={14}/>Añadir opción</button>}
    </fieldset>)}
    {quiz.questions.length<100 && <button className="lc-btn" type="button" onClick={()=>change({...quiz,questions:[...quiz.questions,question()]})}>
      <Plus size={15}/>Añadir pregunta</button>}
  </>
}

interface EditorProps {
  draft:Material; books:Book[]; save:(item:Material)=>Promise<void>; close:()=>void
}
const labels={card:'tarjeta',note:'apunte',task:'tarea',quiz:'examen'}
export function Editor({draft,books,save,close}:EditorProps) {
  const [item,set] = useState(draft)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const action=item.id?'Editar ':item.kind==='card'||item.kind==='task'?'Nueva ':'Nuevo '
  async function submit() {
    if (busy) return
    setBusy(true)
    try {await save(item); close()} catch(err) {setError(feedback(err));setBusy(false)}
  }
  return <LearningDialog wide={item.kind==='quiz'} close={()=>{if(!busy)close()}} title={action+labels[item.kind]}>
    <form className="lc-form" onSubmit={e=>{e.preventDefault();void submit()}}>
      {item.kind==='card'?<>
        <label>Pregunta<textarea autoFocus required rows={2} placeholder="¿Qué quieres recordar?" maxLength={1000}
          value={item.question} onChange={e=>set({...item,question:e.target.value})}/></label>
        <label>Respuesta<textarea required rows={5} value={item.answer} maxLength={8000} placeholder="La respuesta aparecerá al girar la tarjeta."
          onChange={e=>set({...item,answer:e.target.value})}/></label>
      </>:<label>{item.kind==='task'?'Qué estudiar':'Título'}<input autoFocus required maxLength={160} value={item.title}
        onChange={e=>set({...item,title:e.target.value})}/></label>}
      <div className="lc-pair">
        <label>Libro<select value={item.bookId} disabled={item.kind==='card'&&!!item.sourceId}
          onChange={e=>set({...item,bookId:e.target.value})}>
          <option value="">Sin libro</option>{books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
        </select></label>
        <label>Tema<input value={item.topic} maxLength={80} placeholder="Ej. Derecho constitucional"
          onChange={e=>set({...item,topic:e.target.value})}/></label>
      </div>
      {item.kind==='note' && <label>Apunte<textarea required rows={8} maxLength={20000} value={item.body} onChange={e=>set({...item,body:e.target.value})}/></label>}
      {item.kind==='task' && <label>Fecha<input type="date" required min="1000-01-01" max="9999-12-31" value={item.day} onChange={e=>set({...item,day:e.target.value})}/></label>}
      {item.kind==='quiz' && <QuizFields quiz={item} change={set}/>}
      {error && <div role="alert">{error}</div>}
      <footer><button className="lc-btn" type="button" disabled={busy} onClick={close}>Cancelar</button>
        <button className="lc-btn solid" disabled={busy}><Check size={16}/>Guardar {labels[item.kind]}</button></footer>
    </form>
  </LearningDialog>
}

export function feedback(err:unknown) {
  return err instanceof Error ? err.message.replace(/^.*?Error: /,'') : 'No se pudo guardar el cambio.'
}
export function MarkEditor({mark,close,save}:{mark:Annotation;close:()=>void;save:(mark:Annotation)=>Promise<void>}) {
  const [item,set]=useState(mark)
  const [error,setError]=useState('')
  return <LearningDialog title="Editar anotación" close={close}>
    <form className="lc-form" onSubmit={e=>{e.preventDefault();void save(item).then(close).catch(err=>setError(feedback(err)))}}>
      {mark.text&&<blockquote>{mark.text}</blockquote>}
      <label>Tema<input maxLength={80} value={item.topic||''} onChange={e=>set({...item,topic:e.target.value})}/></label>
      <label>Nota<textarea rows={5} required={mark.kind==='note'} maxLength={4000} value={item.note||''} onChange={e=>set({...item,note:e.target.value})}/></label>
      {error&&<div role="alert">{error}</div>}
      <footer><button className="lc-btn solid">Guardar anotación</button></footer>
    </form>
  </LearningDialog>
}
