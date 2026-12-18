const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm, readFile, mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const { Library } = require('../dist-electron/library')
const { achievements, measureAchievements, parseUnlocks } = require('../dist-electron/achievements')
const { emptyHistory, localDay } = require('../dist-electron/readingStats')

const book = (fields={}) => ({
  id:randomUUID(), format:'pdf', status:'Pendiente', title:'El libro', author:'Autor', addedAt:'2024-01-01',
  favorite:false, progress:0, genre:'Sin categoría', ...fields,
})
const today = '2025-03-31'
const measure = (books, byBook={}) => measureAchievements(books,{byBook,goals:{}},{},undefined,false,today)
const entry = ms => ({ms,pages:[]})

test('the 8 public milestones unlock at the stated thresholds, including undated completions',()=>{
  assert.equal(achievements.filter(item=>!item.secret).length,8)
  const books = Array.from({length:100},(_,i)=>book({status:i<50?'Leído':'Pendiente'}))
  for (const [id, count] of [['first',1],['ten',10],['fifty',50],['collector',100]]) {
    assert.equal(measure(books.slice(0,count-1)).unlocked[id],undefined)
    assert.equal(measure(books.slice(0,count)).unlocked[id],today)
  }
  assert.equal(measure(books).progress.ten,10)
  assert.equal(measure([book({status:'Leído',finishedOn:'2030-01-01'})]).unlocked.first,undefined)
})

test('only written reviews and genres of actual readings count, regardless of case',()=>{
  const books = Array.from({length:9},(_,i)=>book({genre:'género '+i,status:'Leído',journal:{review:'Reseña'}}))
  const extra = book({genre:'Misterio',additionalGenres:['misterio','GÉNERO 1'],journal:{review:'  ',rating:5}})
  books.push(extra,book({status:'Leído'}), book({genre:'Terror'}))
  const before = measure(books)
  assert.equal(before.progress.critic,9)
  assert.equal(before.progress.explorer,9)
  extra.journal.review='Otra reseña'
  const after = measure(books,{[extra.id]:{[today]:entry(1)}})
  assert.equal(after.unlocked.explorer,today)
  assert.equal(after.unlocked.critic,today)
  assert.equal(measure([book({genre:'Misterio',additionalGenres:['misterio','MISTERIO','Terror'],status:'En lectura',progress:12})]).progress.explorer,2)
})

test('3 hours must be on the same calendar day but can span different books',()=>{
  const a = book(), b = book()
  const byBook = {
    [a.id]:{'2025-03-29':entry(7200000),'2025-03-30':entry(3600000),'2025-04-01':entry(14400000)},
    [b.id]:{'2025-03-29':entry(3599999)},
  }
  assert.equal(measure([a,b],byBook).progress.marathon,10799999)
  assert.equal(measure([a,b],byBook).unlocked.marathon,undefined)
  byBook[b.id]['2025-03-29'].ms++
  assert.equal(measure([a,b],byBook).unlocked.marathon,today)
})

test('best streak can cross years, empty days and multiple books cannot inflate it',()=>{
  const a = book(), b = book(), days = {}
  for (let i=0;i<30;i++) days[new Date(Date.UTC(2024,11,15+i)).toISOString().slice(0,10)] = entry(5)
  const byBook = {[a.id]:days,[b.id]:{'2025-01-01':entry(1)}}
  days['2024-12-31'] = entry(0)
  assert.equal(measure([a,b],byBook).progress.streak,16)
  assert.equal(measure([a,b],byBook).unlocked.streak,undefined)
  days['2024-12-31'].pages=['1']
  assert.equal(measure([a,b],byBook).unlocked.streak,today)
})

test('three secrets require distinct formats, quotes from different books and all marks on the same book',()=>{
  const books = ['epub','pdf','cbr'].map(format=>book({format,status:'Leído',journal:{quotes:[{text:'Mi frase'}]}}))
  books[0].annotations=[{kind:'note'},{kind:'bookmark'}]
  books[1].annotations=[{kind:'highlight'}]
  const before = measure(books.slice(0,2))
  for (const item of achievements.filter(item=>item.secret)) assert.equal(before.unlocked[item.id],undefined)
  books[0].annotations.push({kind:'highlight'})
  const result = measure(books)
  for (const id of ['formats','quotes','margin']) assert.equal(result.unlocked[id],today)
})

test('ignore malformed or unknown unlocks and keep legitimate historical achievements',()=>{
  assert.deepEqual(parseUnlocks({ten:'previous',collector:'2024-02-29',critic:'2024-02-30',other:today,formats:5}),
    {ten:'previous',collector:'2024-02-29'})
  assert.deepEqual(parseUnlocks(null),{})
  assert.deepEqual(measureAchievements([],emptyHistory(),{ten:today}).progress.ten,10)
})

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'bookshelf-awards-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const folder = join(root,'library')
  const events = []
  const library = new Library(folder,state=>events.push(state))
  await library.init()
  const file = join(root,'libro.pdf')
  await writeFile(file,'%PDF-1.4\nA')
  return {root,folder,library,file,events}
}

test('live unlocks persist across edits, deletion, restart and backup restore, without repeated events',async t=>{
  const {root,folder,library,file,events} = await fixture(t)
  const {books:[{id}]} = await library.import([file,file])
  assert.equal(library.getAchievements().progress.collector,1)
  await Promise.all([library.update(id,{status:'Leído'}),library.update(id,{favorite:true})])
  assert.equal(events.filter(e=>e.unlocked.first).length,1)
  assert.equal(events.at(-1).unlocked.first,localDay())
  events.at(-1).unlocked.first = 'changed'
  await library.update(id,{status:'Pendiente'})
  await library.deleteBook(id)
  const stored = JSON.parse(await readFile(join(folder,'catalog.json'),'utf8'))
  assert.deepEqual(stored.achievements,{first:localDay()})
  const reopened = new Library(folder)
  await reopened.init()
  const backup = await reopened.exportBackup(root)
  await library.restoreBackup(backup)
  assert.deepEqual(library.getAchievements().unlocked,{first:localDay()})
  assert.equal(library.getAchievements().progress.first,1)
  assert.equal(library.getAchievements().progress.ten,0)
})

test('old backups are indexed before backfill and repeated files cannot unlock extra achievements',async t=>{
  const {root,library,events} = await fixture(t)
  const source = join(root,'legacy')
  await mkdir(join(source,'books'),{recursive:true})
  await mkdir(join(source,'covers'))
  const books = Array.from({length:10},()=>book({status:'Leído',journal:{review:'Reseña'}}))
  for (const b of books) await writeFile(join(source,'books',b.id+'.pdf'),'%PDF-1.4\nA')
  await writeFile(join(source,'catalog.json'),JSON.stringify(books))
  await library.restoreBackup(source)
  const {progress,unlocked} = library.getAchievements()
  assert.equal(events.length,0)
  assert.deepEqual(unlocked,{first:'previous'})
  assert.equal(progress.critic,1)
  assert.equal(progress.collector,1)
  assert.equal(progress.ten,1)
  assert.equal(library.list().length,10)
})

test('reading flushes trigger an award once the combined time reaches three hours',async t=>{
  const {library,file,folder,events} = await fixture(t)
  const {books:[b]} = await library.import([file])
  const reading = {byBook:{[b.id]:{[today]:entry(10799999)}},goals:{}}
  await writeFile(join(folder,'catalog.json'),JSON.stringify({version:2,books:[b],collections:[],reading}))
  await library.init()
  assert.equal(library.getAchievements().unlocked.marathon,undefined)
  await library.recordReading(b.id,today,{ms:1,pages:['1']})
  assert.equal(events.at(-1).unlocked.marathon,localDay())
})

test('a failed catalog write cannot unlock an achievement or notify the renderer',async t=>{
  const {folder,library,file,events} = await fixture(t)
  const {books:[{id}]} = await library.import([file])
  const backupPath = join(folder,'catalog.json.previous')
  await mkdir(backupPath)
  await assert.rejects(library.update(id,{status:'Leído'}))
  assert.equal(library.getAchievements().unlocked.first,undefined)
  assert.equal(events.some(e=>e.unlocked.first),false)
  assert.equal(library.list()[0].status,'Pendiente')
  await rm(backupPath,{recursive:true})
  await library.update(id,{status:'Leído'})
  assert.equal(library.getAchievements().unlocked.first,localDay())
})
