const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm, readdir, copyFile } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const { Library } = require('../dist-electron/library')
const { measureAchievements } = require('../dist-electron/achievements')
const { emptyHistory } = require('../dist-electron/readingStats')
const { cbz, png } = require('./comic-fixtures.cjs')

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'bookshelf-cbz-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  const folder = join(root,'library')
  const lib = new Library(folder)
  await lib.init()
  return {root,folder,lib}
}

test('CBZ uses natural ordering, original files, bookmarks, page validation, duplicate checks and backup restore',async t=>{
  const {root,folder,lib} = await fixture(t)
  const file = join(root,'El mapa.CBZ')
  const cover = png([112,0,90]), second = png([50,80,40])
  await writeFile(file,await cbz([['tomo/10.PNG',second],['tomo/2.png',cover],['__MACOSX/._trash.png',cover],['ComicInfo.xml','<xml/>']]))
  const renamed = join(root,'copia.cbz')
  await copyFile(file,renamed)
  const {books:[book],duplicates,errors} = await lib.import([file,renamed])
  assert.deepEqual(errors,[])
  assert.equal(duplicates.length,1)
  assert.equal(book.format,'cbz')
  assert.equal(book.comicPages,2)
  assert.equal(book.genre,'Cómic y manga')
  const {id} = book
  assert.deepEqual(Buffer.from((await lib.readComicPage(id,1)).bytes),cover)
  await assert.rejects(lib.read(id))
  await assert.rejects(lib.readComicPage(id,3))
  await assert.rejects(lib.recordReading(id,'2025-01-03',{ms:5,pages:['3']}))
  await lib.recordReading(id,'2025-01-03',{ms:5,pages:['2']})
  const location = {kind:'cbz',page:2}
  const mark = {id:randomUUID(),kind:'bookmark',location,createdAt:new Date().toISOString()}
  await lib.update(id,{location,annotations:[mark],progress:100,status:'Leído'})
  await lib.update(id,{location:{kind:'cbz',page:3}})
  const backup = await lib.exportBackup(root)
  await lib.deleteBook(id)
  await lib.organize({type:'restore',id})
  assert.deepEqual(Buffer.from((await lib.readComicPage(id,2)).bytes),second)
  await lib.deleteBook(id)
  await lib.organize({type:'purge',id})
  assert.deepEqual(await readdir(join(folder,'comics')),[])
  await lib.restoreBackup(backup)
  const [restored] = lib.list()
  assert.deepEqual(restored.location,location)
  assert.deepEqual(restored.annotations[0].location,location)
  assert.deepEqual(Buffer.from((await lib.readComicPage(id,2)).bytes),second)
  const formats = types => measureAchievements(types.map(format=>({...restored,format,id:randomUUID()})),emptyHistory()).progress.formats
  assert.equal(formats(['cbr','cbz','pdf']),2)
  assert.equal(formats(['epub','cbz','pdf']),3)
})

test('invalid CBZ images, broken archives, misplaced EPUB and damaged stored data are rejected without leftover pages',async t=>{
  const {root,folder,lib} = await fixture(t)
  const page = png([255,85,5],5,7)
  const bad = await cbz([['p.png',page]],'STORE')
  bad[bad.indexOf(page)+24] ^= 1
  const files=[bad, Buffer.from('PK...'), await cbz([['a.txt','empty']]),await cbz([['a.png',page],['b.png','corrupt']]),
    await cbz([['META-INF/container.xml','<xml/>'],['p.png',page]])]
  for (const data of files) {
    const file = join(root,'inválido.cbz')
    await writeFile(file,data)
    const result = await lib.import([file])
    assert.equal(result.errors.length,1)
    assert.equal(result.books.length,0)
  }
  assert.deepEqual(await readdir(join(folder,'comics')),[])
  assert.deepEqual(await readdir(join(folder,'books')),[])
})
