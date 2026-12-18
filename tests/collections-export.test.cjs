const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm, readFile, readdir, realpath } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const { Library } = require('../dist-electron/library')
const { matchingBooks, parseSmart } = require('../dist-electron/collections')
const { catalogExport, exportOptions } = require('../dist-electron/catalogExport')
const { emptyHistory } = require('../dist-electron/readingStats')

const rule = (field,value,operator='eq')=>({field,value,operator})
const all = (...rules) => ({mode:'all',rules})
const pdf = {id:randomUUID(),title:'La ruta del sur',format:'pdf',author:'María León',genre:'Aventura',additionalGenres:['Poesía'],
  progress:56,status:'En lectura',favorite:true,pageCount:302,publisher:'Faro',publicationDate:'2011-07-12',
  journal:{rating:4.5,review:'Lectura interesante.',recommended:true,quotes:[]}}
const undecided = {...pdf,id:randomUUID(),format:'epub',title:'Viajes',author:'Pedro',additionalGenres:[],journal:undefined,progress:0,favorite:false}

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'bookshelf-collections-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  const folder = join(root,'library')
  const lib = new Library(folder)
  await lib.init()
  const file = join(root,'mapas.pdf')
  await writeFile(file,'%PDF-1.6\nA')
  return {root,folder,lib,file}
}

test('smart filters use all or any, normalized search, secondary genres, numeric thresholds and review status',()=>{
  const books = [pdf,undecided]
  const criteria = [
    rule('status','En lectura'),rule('author','maria','contains'),rule('genre','POESIA'),rule('rating','4.5','gte'),
    rule('format','PDF'),rule('favorite','Sí'),rule('progress','60','lte'),rule('publisher','FARO'),
    rule('pages','300','gte'),rule('year','2011'),rule('recommended','Sí'),rule('review','Sí'),
  ]
  assert.deepEqual(matchingBooks(books,parseSmart(all(...criteria))),[pdf])
  assert.deepEqual(matchingBooks(books,all(rule('title','del','excludes'),rule('genre','Poesía','ne'))),[undecided])
  assert.deepEqual(matchingBooks(books,{mode:'any',rules:[rule('recommended','Sin indicar'),rule('format','PDF')]}),books)
  assert.deepEqual(matchingBooks(books,all(rule('rating','4','lte'))),[])
})

test('collections follow edits, metadata, imports, deletion and backup restoration without storing stale members',async t=>{
  const {root,folder,lib,file} = await fixture(t)
  const smart = all(rule('format','PDF'),rule('status','Pendiente'))
  const [shelf] = await lib.saveCollection(null,{name:'Por leer',smart,bookIds:[]})
  const {books:[{id}],collections} = await lib.import([file],shelf.id)
  assert.deepEqual(collections[0].bookIds,[id])
  const [,manual] = await lib.saveCollection(null,{name:'Manuales',bookIds:[id]})
  await lib.update(id,{status:'Leído'})
  assert.deepEqual(lib.listCollections().map(c=>c.bookIds),[[],[id]])
  assert.equal((await lib.import([file],shelf.id)).duplicates[0].linked,false)
  await lib.saveCollection(shelf.id,{name:'Por autor',smart:all(rule('author','Pérez','contains')),bookIds:[]})
  await lib.applyMetadata(id,{author:'M. Pérez'},null)
  await lib.setBookCollections(id,[])
  assert.deepEqual(lib.listCollections().map(c=>c.bookIds),[[id],[]])
  await lib.setBookCollections(id,[manual.id])
  const stored = JSON.parse(await readFile(join(folder,'catalog.json'),'utf8'))
  assert.deepEqual(stored.collections.map(c=>c.bookIds),[[],[id]])
  const backup = await lib.exportBackup(root)
  await lib.deleteBook(id)
  assert.deepEqual(lib.listCollections().map(c=>c.bookIds),[[],[]])
  await lib.restoreBackup(backup)
  const reopened = new Library(folder)
  await reopened.init()
  assert.deepEqual(reopened.listCollections().map(c=>c.bookIds),[[id],[id]])
  await reopened.update(id,{author:'Martín'})
  assert.deepEqual(reopened.listCollections().map(c=>c.bookIds),[[],[id]])
})

test('invalid rules, switching type and forcing a smart membership through IPC are rejected',async t=>{
  const {lib,file} = await fixture(t)
  const {books:[{id}]} = await lib.import([file])
  const draft = {name:'Pendientes',smart:all(rule('status','Pendiente')),bookIds:[]}
  const [shelf] = await lib.saveCollection(null,draft)
  for (const smart of [null,all(),all(rule('genre','  ')),all(rule('rating','4.7')),all(rule('author','hi','gte')),
    all(rule('unknown','text')),all(rule('format','ZIP')),all(rule('progress','105')),all(...Array(13).fill(rule('favorite','Sí')))]) {
    await assert.rejects(lib.saveCollection(shelf.id,{...draft,smart}))
  }
  await assert.rejects(lib.saveCollection(shelf.id,{name:'Manual',bookIds:[]}))
  await assert.rejects(lib.setBookCollections(id,[shelf.id]))
  await assert.rejects(lib.removeFromCollection(shelf.id,[id]))
  assert.deepEqual(lib.listCollections()[0].bookIds,[id])
})

test('CSV preserves Spanish text, quotes and line breaks and protects formula-like cells',()=>{
  const item = {...pdf,title:'=SUM(A1)',author:'  @Nombre',publisher:'Ediciones "El Faro"; S.L.',synopsis:'uno, dos\ntres'}
  const options = {format:'csv',separator:';',includeNotes:false}
  const csv = catalogExport([item],[],emptyHistory(),{},options)
  assert.equal(csv.charCodeAt(0),0xfeff)
  assert.ok(csv.includes('"\'=SUM(A1)";"\'  @Nombre"'))
  assert.ok(csv.includes('"Ediciones ""El Faro""; S.L."'))
  assert.ok(csv.includes('"uno, dos\ntres"'))
  assert.ok(csv.includes('"Aventura | Poesía"') && csv.includes('"4,5"'))
  assert.ok(!csv.includes(pdf.journal.review))
  const other = catalogExport([item],[],emptyHistory(),{},{...options,separator:',',includeNotes:true})
  assert.ok(other.includes('"Título","Autor"') && other.includes('"4.5"') && other.includes(pdf.journal.review))
  assert.equal(catalogExport([],[],emptyHistory(),{},options).trim().split('\n').length,1)
})

test('file export contains current memberships, statistics and optional notes but never book bytes or internal paths',async t=>{
  const {lib,root,folder,file} = await fixture(t)
  const options = {format:'json',separator:',',includeNotes:false}
  const {books:[{id}]} = await lib.import([file])
  const mark = {id:randomUUID(),kind:'note',location:{kind:'pdf',page:1},note:'Texto privado',createdAt:new Date().toISOString()}
  await lib.saveCollection(null,{name:'Terminados',bookIds:[],smart:all(rule('status','Leído'))})
  await lib.update(id,{journal:pdf.journal,status:'Leído',annotations:[mark]})
  await lib.recordReading(id,'2025-02-01',{ms:12345,pages:['1','2']})
  await lib.setReadingGoal(2025,12)
  const path = join(root,'export.json')
  // Windows can supply an 8.3 alias for the temporary directory.
  const exported = await lib.exportCatalog(path,options)
  assert.equal(await realpath(exported),await realpath(path))
  const raw = await readFile(path,'utf8')
  for (const value of ['Texto privado',folder,file,'%PDF-',pdf.journal.review]) assert.ok(!raw.includes(value))
  const data = JSON.parse(raw)
  assert.deepEqual(data.books[0].collections,['Terminados'])
  assert.deepEqual(data.collections[0].bookIds,[id])
  assert.equal(data.books[0].rating,4.5)
  assert.equal(data.books[0].readingMs,12345)
  assert.equal(data.books[0].pagesRead,2)
  assert.equal(data.reading.goals['2025'],12)
  assert.ok(data.achievements.first)
  await lib.exportCatalog(path,{...options,includeNotes:true})
  const notes = JSON.parse(await readFile(path,'utf8')).books[0]
  assert.equal(notes.annotations[0].note,mark.note)
  assert.equal(notes.review,pdf.journal.review)
  const csvPath = join(root,'export.csv')
  await lib.exportCatalog(csvPath,{...options,format:'csv',includeNotes:true})
  assert.ok((await readFile(csvPath,'utf8')).includes(mark.note))
  await assert.rejects(lib.exportCatalog(join(folder,'catalog.json'),options))
  await assert.rejects(lib.exportCatalog(join(root,'bad.exe'),options))
  assert.throws(()=>exportOptions({...options,format:'txt'}))
  assert.throws(()=>exportOptions({...options,includeNotes:1}))
  assert.throws(()=>exportOptions({...options,separator:'"'}))
  assert.ok(!(await readdir(root)).some(path=>path.endsWith('.tmp')))
})
