const test=require('node:test')
const assert=require('node:assert/strict')
const {mkdtemp, mkdir, writeFile, rm, readFile}=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {randomUUID}=require('node:crypto')
const {Library}=require('../dist-electron/library')
const {StudyClock,defaultPlan}=require('../dist-electron/study')
const {emptyLearning,changeLearning,parseLearning,addActivity,schedule}=require('../dist-electron/learning')
const {localDay}=require('../dist-electron/readingStats')

const start=new Date(2026,1,1,10,30).getTime()
const day=localDay(new Date(start))
const base={id:'',bookId:'',topic:'Unidad 1'}
const card={...base,kind:'card',question:'¿Dónde?',answer:'Aquí',sourceId:'',interval:99,due:start-9999}
const task={...base,kind:'task',title:'Leer el capítulo',day,done:false}
const quiz={...base,kind:'quiz',title:'Repaso',questions:[
  {prompt:'2 + 3',options:['5','8'],correct:0},
  {prompt:'1 + 3',options:['3','4','7'],correct:1}
]}
const save=(item)=>({type:'save',item})
const material=item=>changeLearning(emptyLearning(),[],save(item),start)
const min=60000

async function setup(t) {
  const parent=await mkdtemp(join(tmpdir(),'bookshelf-study-'))
  t.after(()=>rm(parent,{recursive:true,force:true}))
  const folder=join(parent,'library')
  const library=new Library(folder)
  await library.init()
  const file=join(parent,'study.pdf')
  await writeFile(file,'%PDF-1.4\n')
  const {books:[{id}]}=await library.import([file])
  return {folder,parent,library,id}
}

test('study positions, time and notes stay independent of leisure progress, streaks and completion', async t=>{
  const {library,id,folder}=await setup(t)
  const finish={status:'Leído',progress:100,location:{kind:'pdf',page:12}}
  const fresh=await library.update(id,finish,true)
  assert.equal(fresh.progress,0)
  assert.equal(fresh.status,'Pendiente')
  assert.equal(fresh.location,undefined)
  assert.equal(fresh.studyLocation.page,12)
  assert.equal(fresh.finishedOn,undefined)
  assert.equal(fresh.lastReadAt,undefined)
  const leisure=await library.update(id,{status:'En lectura',location:{kind:'pdf',page:2},progress:17})
  const annotations=['bookmark','highlight','note'].map(kind=>({kind,location:finish.location,id:randomUUID(),
    study:true,text:'Artículo',topic:'Ejemplo',note:'Resumen',createdAt:new Date().toISOString()}))
  await Promise.all([library.update(id,{annotations}),library.recordStudy(day,{studyMs:3*3600000,cycles:7}),
    library.update(id,{...finish,location:{kind:'pdf',page:11}},true)])
  const back=new Library(folder)
  await back.init()
  const [book]=back.list()
  assert.equal(book.studyLocation.page,11)
  assert.equal(book.location.page,2)
  assert.equal(book.progress,17)
  assert.equal(book.lastReadAt,leisure.lastReadAt)
  assert.equal(book.annotations[0].topic,'Ejemplo')
  assert.deepEqual((await back.getReadingHistory()).byBook,{})
  const {progress}=back.getAchievements()
  assert.equal(progress.marathon,0)
  assert.equal(progress.streak,0)
  assert.equal(progress.margin,0)
  assert.equal((await back.getLearning()).days[day].cycles,7)
  const done=await back.update(id,finish)
  assert.equal(done.finishedOn,localDay())
  assert.equal(done.studyLocation.page,11)
})

test('card review is scheduled locally and cannot be graded twice or rescheduled by edits',()=>{
  let data=material(card)
  const first=data.materials[0]
  assert.equal(first.interval,0)
  assert.equal(first.due,start)
  const cmd={type:'review',id:first.id,grade:'again'}
  data=changeLearning(data,[],cmd,start)
  const retry=start+10*min
  assert.equal(data.materials[0].due,retry)
  assert.throws(()=>changeLearning(data,[],cmd,retry-1))
  data=changeLearning(data,[],{...cmd,grade:'good'},retry)
  const next=new Date(2026,1,2).getTime()
  assert.equal(data.materials[0].due,next)
  assert.equal(data.days[day].reviews,2)
  assert.equal(data.days[day].remembered,1)
  data=changeLearning(data,[],save({...first,question:'¿Cuándo?',due:0}),retry)
  assert.equal(data.materials[0].due,next)
  assert.equal(schedule(0,'hard',start).due,start+60*min)
  assert.equal(schedule(1,'good',next).interval,3)
  assert.ok(schedule(3,'easy',start).interval>schedule(3,'good',start).interval)
  assert.equal(schedule(300,'easy',start).interval,365)
})

test('quiz scores come from stored questions and survive edits and removal',()=>{
  let data=material(quiz)
  const old=data.materials[0]
  const submit={type:'submit',id:old.id,answers:[0,0],correct:2}
  for(const answers of [[0],[1,8],[-1,1],[0.2,0],[1,2,1]]) {
    assert.throws(()=>changeLearning(data,[],{...submit,answers}))
  }
  data=changeLearning(data,[],submit,start)
  data=changeLearning(data,[],{...submit,answers:[0,1]},start+min)
  data=changeLearning(data,[],save({...old,title:'Otro examen'}))
  data=changeLearning(data,[],{type:'remove',id:old.id})
  assert.deepEqual(data.results.map(r=>[r.correct,r.total,r.title]),[[2,2,'Repaso'],[1,2,'Repaso']])
  assert.deepEqual(parseLearning(data,[]),data)
})

test('invalid plans and material, unknown references and malformed backup records are rejected',()=>{
  for (const bad of [{...card,question:' '},{...card,bookId:randomUUID()},{...task,day:'2025-02-29'},
    {...quiz,questions:[]},{...quiz,questions:[{...quiz.questions[0],correct:2}]},
    {...quiz,questions:[{...quiz.questions[0],options:['A',' a ']}]},
    {...base,kind:'note',title:'',body:'text'}]) assert.throws(()=>material(bad))
  const good=material(task)
  assert.throws(()=>parseLearning({...good,materials:[...good.materials,...good.materials]},[]))
  assert.throws(()=>parseLearning({...good,days:{[day]:{studyMs:-1}}},[]))
  assert.throws(()=>parseLearning({...good,results:[{quizId:randomUUID(),title:'T',at:start,day,correct:3,total:2}]},[]))
  assert.throws(()=>addActivity(good,day,{restMs:NaN}))
  assert.throws(()=>changeLearning(good,[],{type:'time',ms:123}))
  assert.deepEqual(parseLearning(undefined,[]),emptyLearning())
})

test('cross-midnight Pomodoros charge elapsed work and rest once, excluding manual pauses and skipped cycles',()=>{
  let data=emptyLearning()
  const clock=new StudyClock(()=>{},(day,delta)=>{data=addActivity(data,day,delta)})
  const midnight=new Date(2026,2,28).getTime()
  clock.update({type:'start',plan:{...defaultPlan,study:2,rest:1,rounds:2}},midnight-min)
  clock.update(undefined,midnight-2000)
  clock.update({type:'pause'},midnight+15000)
  clock.update(undefined,midnight+min)
  clock.update({type:'resume'},midnight+75000)
  clock.update(undefined,midnight+2*min)
  clock.update(undefined,midnight+2*min)
  clock.update(undefined,midnight+3*min)
  clock.update({type:'skip'},midnight+3*min+1000)
  clock.update({type:'stop'},midnight+3*min+2000)
  assert.equal(data.days['2026-03-27'].studyMs,min)
  const d=data.days['2026-03-28']
  assert.equal(d.studyMs,min+1000)
  assert.equal(d.restMs,min+1000)
  assert.equal(d.cycles,1)
})

test('late timer wake-ups preserve every completed interval and the optional final break',()=>{
  let data=emptyLearning()
  const clock=new StudyClock(()=>{},(day,delta)=>{data=addActivity(data,day,delta)})
  clock.update({type:'start',plan:{...defaultPlan,study:23,rest:7,finalRest:false}},start)
  clock.update(undefined,start+180*min)
  assert.equal(data.days[day].cycles,4)
  assert.equal(data.days[day].studyMs,92*min)
  assert.equal(data.days[day].restMs,21*min)
})

test('backup and restore preserve cards, notebook, tasks, results and study activity, without exporting them publicly',async t=>{
  const {parent,library,id}=await setup(t)
  const note={...base,kind:'note',bookId:id,title:'Resumen',body:'Contenido privado'}
  await Promise.all([library.changeLearning(save(note)),library.changeLearning(save({...card,bookId:id,sourceId:randomUUID()})),
    library.changeLearning(save(task)),library.changeLearning(save(quiz)),library.recordStudy(day,{studyMs:min})])
  const data=await library.getLearning()
  const plan=data.materials.find(t=>t.kind==='task')
  await library.changeLearning(save({...plan,done:true}))
  await library.changeLearning({type:'submit',id:data.materials.find(t=>t.kind==='quiz').id,answers:[0,1]})
  const expected=await library.getLearning()
  const backups=join(parent,'backups')
  await mkdir(backups)
  const backup=await library.exportBackup(backups)
  const output=join(parent,'public.json')
  await library.exportCatalog(output,{format:'json',separator:',',includeNotes:false})
  assert.doesNotMatch(await readFile(output,'utf8'),/Contenido privado|learning|materials/)
  await library.deleteBook(id)
  const unlinked=await library.getLearning()
  assert.ok(unlinked.materials.every(i=>!i.bookId))
  assert.equal(unlinked.materials.find(i=>i.kind==='card').sourceId,'')
  await library.restoreBackup(backup)
  assert.deepEqual(await library.getLearning(),expected)
})
