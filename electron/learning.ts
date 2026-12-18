import { localDay, validDay } from './readingStats'
import type { Book } from './types'

export type Purpose = 'reading' | 'study' | 'practice'
interface Base { id:string; bookId:string; topic:string }
export interface Card extends Base {
  kind:'card'; question:string; answer:string; sourceId:string; due:number; interval:number
}
export interface Note extends Base { kind:'note'; title:string; body:string }
export interface Task extends Base { kind:'task'; title:string; day:string; done:boolean }
export interface Question { prompt:string; options:string[]; correct:number }
export interface Quiz extends Base { kind:'quiz'; title:string; questions:Question[] }
export type Material = Card | Note | Task | Quiz
export type Grade = 'again' | 'hard' | 'good' | 'easy'
export interface Result { quizId:string; title:string; day:string; at:number; correct:number; total:number }
export interface StudyDay { studyMs:number; restMs:number; cycles:number; reviews:number; remembered:number }
export interface Learning {
  materials:Material[]
  results:Result[]
  days:Record<string,StudyDay>
}
export type LearningCommand =
  | {type:'save'; item:Material}
  | {type:'remove'; id:string}
  | {type:'review'; id:string; grade:Grade}
  | {type:'submit'; id:string; answers:number[]}

export const emptyLearning = ():Learning => ({materials:[],results:[],days:{}})
export const emptyDay = ():StudyDay => ({studyMs:0,restMs:0,cycles:0,reviews:0,remembered:0})
export const grades:Grade[] = ['again','hard','good','easy']

// A failed recall comes back today. Longer intervals use local calendar days,
// so changing to daylight saving time doesn't shift the next review date.
export function schedule(interval:number, grade:Grade, now:number) {
  if (grade === 'again') return {interval:0, due:now + 10*60000}
  if (grade==='hard' && !interval) return {interval:0, due:now + 60*60000}
  const days = grade === 'hard' ? Math.max(1,Math.ceil(interval*1.2))
    : grade === 'good' ? (interval ? Math.max(3,Math.round(interval*2.2)) : 1)
    : Math.max(4,Math.round(interval*3.2))
  const date = new Date(now)
  date.setHours(0,0,0,0)
  date.setDate(date.getDate()+Math.min(365,days))
  return {interval:Math.min(365,days), due:date.getTime()}
}

function check(condition:unknown, message='Datos de estudio no válidos.'):asserts condition {
  if (!condition) throw new Error(message)
}
function number(n:number, max=Number.MAX_SAFE_INTEGER) {
  check(Number.isSafeInteger(n) && n>=0 && n<=max)
  return n
}
function text(s:string, max:number, optional=false) {
  check(typeof s==='string' && s.length<=max && (optional || s.trim()), 'Revisa los campos obligatorios y su longitud.')
  return s.trim()
}
function uuid(id:string) {
  check(typeof id==='string' && /^[a-f0-9-]{36}$/i.test(id))
  return id
}
function clean(item:Material, known:Set<string>):Material {
  check(item && typeof item==='object')
  const base = {id:uuid(item.id), bookId:item.bookId, topic:text(item.topic,80,true)}
  check(base.bookId==='' || known.has(base.bookId), 'El libro ya no existe.')
  switch(item.kind) {
    case 'card':
      return {...base,kind:item.kind,question:text(item.question,1000),answer:text(item.answer,8000),
        sourceId:item.sourceId ? uuid(item.sourceId) : '', due:number(item.due,8640000000000000),interval:number(item.interval,365)}
    case 'note':
      return {...base,kind:item.kind,title:text(item.title,160),body:text(item.body,20000)}
    case 'task':
      check(validDay(item.day) && typeof item.done==='boolean','Selecciona un día válido.')
      return {...base,kind:item.kind,title:text(item.title,160),day:item.day,done:item.done}
    case 'quiz': {
      check(Array.isArray(item.questions) && item.questions.length && item.questions.length<=100)
      const questions = item.questions.map(q=>{
        check(q && Array.isArray(q.options) && q.options.length>=2 && q.options.length<=6)
        const options = q.options.map(s=>text(s,500))
        check(new Set(options.map(s=>s.toLowerCase())).size===options.length,'Hay respuestas repetidas en una pregunta.')
        return {prompt:text(q.prompt,1000),options,correct:number(q.correct,options.length-1)}
      })
      return {...base,kind:item.kind,title:text(item.title,160),questions}
    }
    default: throw new Error('Tipo de material no válido.')
  }
}

export function parseLearning(value:unknown, books:Book[]):Learning {
  if (value===undefined) return emptyLearning()
  const data = value as Learning
  check(data && Array.isArray(data.materials) && Array.isArray(data.results) && data.days &&
    typeof data.days==='object' && !Array.isArray(data.days))
  const known = new Set(books.map(b=>b.id))
  const materials = data.materials.map(item=>clean(item,known))
  check(new Set(materials.map(m=>m.id)).size===materials.length)
  const results = data.results.map(r=>{
    check(r && validDay(r.day) && r.total>0)
    return {quizId:uuid(r.quizId),title:text(r.title,160),day:r.day,at:number(r.at,8640000000000000),
      correct:number(r.correct,r.total),total:number(r.total,100)}
  })
  const days:Record<string,StudyDay> = {}
  for(const [date,d] of Object.entries(data.days)) {
    check(validDay(date) && d && typeof d==='object')
    days[date] = {studyMs:number(d.studyMs),restMs:number(d.restMs),cycles:number(d.cycles),
      reviews:number(d.reviews),remembered:number(d.remembered,d.reviews)}
  }
  return {materials,results,days}
}

export function addActivity(data:Learning, day:string, delta:Partial<StudyDay>):Learning {
  check(validDay(day))
  const entry = {...(data.days[day] ?? emptyDay())}
  for(const key of Object.keys(entry) as (keyof StudyDay)[]) entry[key] = number(entry[key]+number(delta[key] ?? 0))
  return {...data,days:{...data.days,[day]:entry}}
}

// Elapsed time, review dates and scores come from the main process only.
export function changeLearning(data:Learning, books:Book[], cmd:LearningCommand, now=Date.now()):Learning {
  check(cmd && typeof cmd==='object')
  const day = localDay(new Date(now))
  const items = data.materials
  if (cmd.type==='save') {
    const raw = cmd.item
    check(raw && typeof raw==='object')
    const old = items.find(m=>m.id===raw.id)
    check(raw.id==='' || old?.kind===raw.kind,'Este material ya no existe.')
    let item = {...raw,id:old?.id ?? crypto.randomUUID()}
    if (item.kind==='card') {
      const previous = old?.kind==='card' ? old : undefined
      item = {...item,due:previous?.due ?? now,interval:previous?.interval ?? 0}
    }
    const saved = clean(item, new Set(books.map(b=>b.id)))
    return {...data,materials:old ? items.map(m=>m===old?saved:m) : [saved,...items]}
  }
  const item = items.find(m=>m.id===cmd.id)
  check(item,'Este material ya no existe.')
  if(cmd.type==='remove') return {...data,materials:items.filter(m=>m!==item)}
  if(cmd.type==='review') {
    check(item.kind==='card' && grades.includes(cmd.grade))
    check(item.due<=now,'Esta tarjeta ya está programada para otro momento.')
    const revised = {...item,...schedule(item.interval,cmd.grade,now)}
    const measured = addActivity(data,day,{reviews:1,remembered:cmd.grade==='again'?0:1})
    return {...measured,materials:items.map(m=>m===item?revised:m)}
  }
  if(cmd.type==='submit') {
    check(item.kind==='quiz' && Array.isArray(cmd.answers) && cmd.answers.length===item.questions.length)
    const correct = item.questions.filter((q,i)=>number(cmd.answers[i],q.options.length-1)===q.correct).length
    const result = {quizId:item.id,title:item.title,at:now,day,correct,total:item.questions.length}
    return {...data,results:[result,...data.results]}
  }
  throw new Error('Operación de estudio desconocida.')
}

export function unlinkBook(data:Learning, bookId:string):Learning {
  return {...data,materials:data.materials.map(m=>m.bookId!==bookId?m:
    m.kind==='card'?{...m,bookId:'',sourceId:''}:{...m,bookId:''})}
}
