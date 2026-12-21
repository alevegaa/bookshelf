import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronRight, ClipboardList, GraduationCap, Layers, NotebookPen, Pencil, Plus, Search, Sun, Timer, Trash2 } from 'lucide-react'
import type { Annotation, Book, LibraryApi } from '../../electron/types'
import { localDay } from '../../electron/readingStats'
import { emptyLearning, type Card, type LearningCommand, type Material, type Quiz, type Task } from '../../electron/learning'
import { Calendar, prettyDay } from './Calendar'
import { blank, Editor, feedback, LearningDialog, MarkEditor, newCard } from './Editor'
import { Exam, Review } from './Practice'
import { Performance, Results } from './Performance'

const tabs = [
  ['today','Hoy',Sun],['card','Tarjetas',Layers],['quiz','Exámenes',ClipboardList],
  ['note','Cuaderno',NotebookPen],['task','Calendario',CalendarDays],['stats','Estadísticas',ChartNoAxesCombined]
] as const
type Tab = typeof tabs[number][0]
const titles = {card:'Nueva tarjeta',quiz:'Nuevo examen',task:'Nueva tarea',note:'Nuevo apunte'}
const normalized = (s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
type Mark = {book:Book;mark:Annotation}
type Props = {
  api:LibraryApi; books:Book[]; reading:boolean; study:(book:Book,mark?:Annotation)=>void
  timer:()=>void; timed:boolean; practice:(active:boolean)=>void; replace:(b:Book)=>void
}

export function StudyCenter({api,books,reading,study,timer,timed,practice,replace}:Props) {
  const [tab,setTab]=useState<Tab>('today')
  const [data,setData]=useState(emptyLearning)
  const [now,setNow]=useState(Date.now)
  const [bookId,filter]=useState('')
  const [source,select]=useState('')
  const [topic,choose]=useState('')
  const [query,search]=useState('')
  const [error,setError]=useState('')
  const [draft,edit]=useState<Material>()
  const [markDraft,editMark]=useState<Mark>()
  const [removal,remove]=useState<Material>()
  const [reviews,review]=useState<Card[]>()
  const [exam,take]=useState<Quiz>()
  const version=useRef(0)
  const busy = useRef(false)
  const [pending,setPending]=useState(false)
  const today=localDay(new Date(now))
  useEffect(()=>{
    if (reading) return
    const refresh=async()=>{
      if (busy.current) return
      const request=++version.current
      try {
        const value=await api.getLearning()
        if (version.current===request) {setData(value);setNow(Date.now())}
      } catch(err){setError(feedback(err))}
    }
    void refresh()
    const id=window.setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    return ()=>{++version.current;window.clearInterval(id);window.removeEventListener('focus',refresh)}
  },[api,reading,tab,timed,!!exam,!!reviews])
  const change=async(command:LearningCommand)=>{
    if (busy.current) throw new Error('Espera a que termine el guardado.')
    ++version.current
    busy.current=true
    setPending(true)
    try {
      const updated=await api.changeLearning(command)
      setData(updated)
      setError('')
      setNow(Date.now())
      return updated
    } finally {busy.current=false;setPending(false)}
  }
  const items=data.materials
  const allCards=items.filter((m):m is Card=>m.kind==='card')
  const due=allCards.filter(c=>c.due<=now).sort((a,b)=>a.due-b.due)
  const tasks=items.filter((m):m is Task=>m.kind==='task')
  const marks:Mark[]=books.flatMap(book=>(book.annotations||[]).map(mark=>({book,mark})))
  const byId=new Map(books.map(b=>[b.id,b]))
  const topics = new Map<string,string>()
  const match=(id:string,t:string,body:string)=>{
    const key=normalized(t)
    if (t && (!bookId || id===bookId)) topics.set(key,t)
    return (!bookId||id===bookId) && (!topic||key===topic) && normalized([body,t,byId.get(id)?.title].join(' ')).includes(normalized(query))
  }
  const filtered=items.filter(m=>m.kind===tab&&match(m.bookId,m.topic,m.kind==='card'?m.question+' '+m.answer:m.title+(m.kind==='note'?' '+m.body:'')))
  const annotations=tab==='note'?marks.filter(({book,mark})=>match(book.id,mark.topic||'',[mark.text,mark.note].join(' '))):[]
  const subset=due.filter(c=>filtered.includes(c))
  const currentBook=byId.get(source)||books[0]
  function go(destination:Tab) {
    filter('');choose('');search('');setTab(destination)
    window.scrollTo(0,0)
  }
  function startReview(cards:Card[]) {
    if (!cards.length) return
    practice(true); review(cards)
  }
  const open=(item:Material)=>{
    const book=byId.get(item.bookId)
    if (!book) return
    const source=item.kind==='card'?book.annotations?.find(m=>m.id===item.sourceId):undefined
    study(book,source)
  }
  const label=(item:Material)=>{
    const title=byId.get(item.bookId)?.title
    return <div className="lc-meta">
      {title&&<button className="lc-link" onClick={()=>open(item)} title="Abrir libro en modo estudio"><BookOpen size={13}/>{title}</button>}
      {item.topic&&<span>{item.topic}</span>}
    </div>
  }
  const controls=(item:Material)=><div className="lc-row lc-controls">
    <button className="lc-icon" aria-label="Editar material" title="Editar" onClick={()=>edit(item)}><Pencil size={15}/></button>
    <button className="lc-icon" aria-label="Eliminar material" title="Eliminar" onClick={()=>remove(item)}><Trash2 size={15}/></button>
  </div>
  const complete=(t:Task)=>{
    if (busy.current) return
    const updated={...t,done:!t.done}
    setData({...data,materials:items.map(m=>m.id===t.id?updated:m)})
    void change({type:'save',item:updated}).catch(e=>{setData(data);setError(feedback(e))})
  }
  const taskRows=(list:Task[])=>list.length?<div className="lc-list">{list.map(t=>
    <div className="lc-line" key={t.id}>
      <input type="checkbox" checked={t.done} aria-label={t.title} disabled={pending}
        onChange={()=>complete(t)}/>
      <div className="lc-grow"><strong className={t.done?'lc-done':''}>{t.title}</strong>{label(t)}</div>
      {controls(t)}
    </div>)}</div>:<p className="lc-empty">No hay tareas para este día.</p>
  const plan=tasks.filter(t=>t.day===today)
  const next=tasks.filter(t=>t.day>today&&!t.done).sort((a,b)=>a.day.localeCompare(b.day))[0]
  const nextCard=allCards.filter(c=>c.due>now).sort((a,b)=>a.due-b.due)[0]
  const showDate=(c:Card)=>c.due<=now?'Para repasar':new Date(c.due).toLocaleString('es-ES',
    c.interval===0?{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',year:'numeric'})
  const create=(kind:Material['kind'])=>{
    const item=blank(kind,today)
    edit({...item,bookId,topic:topics.get(topic)||''})
  }

  return <div className="learn lc-page">
    <div className="topbar"><h1>Centro de estudio</h1>
      <button className="lc-btn" onClick={timer}><Timer size={16}/>{timed?'Ver temporizador':'Temporizador'}</button>
    </div>
    <div className="lc-content">
      <nav className="lc-tabs" aria-label="Centro de estudio">
        {tabs.map(([id,text,Icon])=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}>
          <Icon size={16}/>{text}{id==='card'&&due.length>0&&<b>{due.length}</b>}</button>)}
      </nav>
      {error&&<div role="alert">{error}</div>}
      {tab==='today' ? <>
        <section className="lc-hero">
          <div className="lc-hero-art" aria-hidden="true"><GraduationCap size={104} strokeWidth={1.2}/></div>
          <small>{new Date(now).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})}</small>
          <h2>¿Qué vas a estudiar hoy?</h2>
          <p>Cada libro guarda una posición para estudiar y otra para leer por ocio. Tu tiempo de estudio se registra aparte.</p>
          {currentBook?<div className="lc-source"><select aria-label="Libro para estudiar" value={currentBook.id} onChange={e=>select(e.target.value)}>
            {books.map(b=><option key={b.id} value={b.id}>{b.title} · {(b.sourceFormat??b.format).toUpperCase()}</option>)}</select>
            <button className="lc-btn" onClick={()=>study(currentBook)}><BookOpen size={16}/>Estudiar</button></div>:
            <button className="lc-btn" onClick={timer}><Timer size={16}/>Estudiar sin libro</button>}
        </section>
        <Performance data={data} today={today} compact/>
        <div className="lc-columns">
          <section className="lc-panel">
            <div className="lc-between"><h2>Plan de hoy <small>{plan.filter(t=>t.done).length} / {plan.length}</small></h2>
              <button className="lc-link" onClick={()=>create('task')}><Plus size={15}/>Nueva tarea</button></div>
            {taskRows(plan)}
            {next&&<p className="lc-next">{prettyDay(next.day)} · {next.title}</p>}
            <button className="lc-link" onClick={()=>go('task')}>Ver calendario <ChevronRight size={14}/></button>
          </section>
          <section className="lc-panel">
            <div className="lc-between"><h2>Repaso de tarjetas</h2><Layers size={19}/></div>
            <div className="lc-review-count"><strong>{due.length}</strong><p>{due.length===1?'tarjeta pendiente':'tarjetas pendientes'}<small>
              {nextCard?'Siguiente repaso · '+showDate(nextCard):allCards.length?allCards.length+' en total':'Crea tarjetas desde tus subrayados.'}</small></p></div>
            <button className="lc-btn solid" onClick={()=>due.length?startReview(due):create('card')}>{due.length?'Repasar ahora':'Nueva tarjeta'}<ArrowRight size={15}/></button>
          </section>
        </div>
        <div className="lc-columns">{(['note','quiz'] as const).map(kind=><button className="lc-shortcut" key={kind} onClick={()=>go(kind)}>
          {kind==='note'?<NotebookPen size={21}/>:<ClipboardList size={21}/>}
          <span>{kind==='note'?'Cuaderno de apuntes':'Exámenes tipo test'}<small>{kind==='note'?marks.length+(marks.length===1?' anotación en libros':' anotaciones en libros'):data.results.length+(data.results.length===1?' intento registrado':' intentos registrados')}</small></span><ChevronRight size={17}/></button>)}</div>
      </> : tab==='stats'? <Performance data={data} today={today}/> : tab==='task'?
        <Calendar today={today} tasks={tasks} cards={allCards} rows={taskRows} create={date=>edit(blank('task',date))} review={()=>startReview(due)}/>:
        <>
          <div className="lc-between lc-head">
            <h2>{tab==='card'?'Tarjetas de repaso':tab==='quiz'?'Exámenes tipo test':'Cuaderno de apuntes'}</h2>
            <div className="lc-row">
              {tab==='card'&&<button className="lc-btn" disabled={!subset.length} onClick={()=>startReview(subset)}>Repasar ({subset.length})</button>}
              <button className="lc-btn solid" onClick={()=>create(tab)}><Plus size={16}/>{titles[tab]}</button>
            </div>
          </div>
          <div className="lc-filters">
            <div><Search size={16}/><input aria-label="Buscar material" placeholder="Buscar…" value={query} onChange={e=>search(e.target.value)}/></div>
            <select aria-label="Filtrar por libro" value={bookId} onChange={e=>{filter(e.target.value);choose('')}}>
              <option value="">Todos los libros</option>{books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <select aria-label="Filtrar por tema" value={topic} onChange={e=>choose(e.target.value)}>
              <option value="">Todos los temas</option>{Array.from(topics).map(([v,t])=><option key={v} value={v}>{t}</option>)}
            </select>
          </div>
          {!filtered.length&&!annotations.length && <section className="lc-panel lc-empty">{query||topic||bookId?'Ningún resultado. Prueba otro filtro.':
            tab==='card'?'Crea tu primera tarjeta aquí o desde un subrayado del lector.':tab==='quiz'?'Prepara un examen con tus propias preguntas y respuestas.':'Aquí aparecerán tus apuntes, notas, marcadores y subrayados.'}</section>}
          <div className="lc-cards">
            {filtered.map(item=><article className="lc-panel lc-material" key={item.id}>
              <div className="lc-between">
                <span className="lc-tag">{item.kind==='card'?showDate(item):item.kind==='quiz'?item.questions.length+(item.questions.length===1?' pregunta':' preguntas'):'Apunte'}</span>
                {controls(item)}
              </div>
              <h3>{item.kind==='card'?item.question:item.title}</h3>
              {item.kind==='note' && <p className="lc-body">{item.body}</p>}
              {item.kind==='card' && <details><summary>Ver respuesta</summary><p className="lc-body">{item.answer}</p></details>}
              {label(item)}
              {item.kind==='quiz'&&<button className="lc-btn" onClick={()=>{practice(true);take(item)}}>Hacer examen<ArrowRight size={15}/></button>}
              {item.kind==='note'&&<button className="lc-link" onClick={()=>edit(newCard(item.bookId,item.body.slice(0,8000),'',item.topic))}><Layers size={14}/>Crear tarjeta</button>}
            </article>)}
            {annotations.map(({book,mark})=><article key={book.id+mark.id} className="lc-panel lc-material">
              <div className="lc-between">
                <span className="lc-tag">{mark.kind==='bookmark'?'Marcador':mark.kind==='note'?'Nota':'Subrayado'}{mark.location.kind!=='epub'?' · Pág. '+mark.location.page:''}</span>
                <button className="lc-icon" title="Editar anotación" aria-label="Editar anotación" onClick={()=>editMark({book,mark})}><Pencil size={15}/></button>
              </div>
              {mark.text&&<blockquote>{mark.text}</blockquote>}{mark.note&&<p className="lc-body">{mark.note}</p>}
              <div className="lc-meta"><button className="lc-link" onClick={()=>study(book,mark)}><BookOpen size={14}/>{book.title}</button>{mark.topic&&<span>{mark.topic}</span>}</div>
              {(mark.text||mark.note)&&<button className="lc-link" onClick={()=>edit(newCard(book.id,mark.text||mark.note,mark.id,mark.topic))}><Layers size={14}/>Crear tarjeta</button>}
            </article>)}
          </div>
          {tab==='quiz'&&<section className="lc-panel"><h2>Historial de exámenes</h2><Results results={data.results}/></section>}
        </>}
    </div>
    {draft && <Editor draft={draft} books={books} save={async item=>{await change({type:'save',item});choose('');filter('');search('')}} close={()=>edit(undefined)}/>}
    {markDraft&&<MarkEditor mark={markDraft.mark} close={()=>editMark(undefined)} save={async next=>{
      const book=markDraft.book
      replace(await api.updateBook(book.id,{annotations:book.annotations?.map(m=>m.id===next.id?next:m)}))
      choose('')
    }}/>}
    {removal&&<LearningDialog title="Eliminar material" close={()=>remove(undefined)}>
      <div className="lc-form"><p>¿Eliminar «{removal.kind==='card'?removal.question:removal.title}»? Se conservarán el libro y las estadísticas.</p>
        <footer><button className="lc-btn" onClick={()=>remove(undefined)}>Cancelar</button>
          <button className="lc-btn solid" disabled={pending} onClick={()=>void change({type:'remove',id:removal.id}).then(()=>{
            remove(undefined);choose('')
          }).catch(e=>{remove(undefined);setError(feedback(e))})}>Eliminar</button></footer></div>
    </LearningDialog>}
    {reviews && <Review cards={reviews} change={change} finish={()=>practice(false)} close={()=>{practice(false);review(undefined)}}/>}
    {exam && <Exam quiz={exam} change={change} finish={()=>practice(false)} close={()=>{practice(false);take(undefined)}}/>}
  </div>
}
