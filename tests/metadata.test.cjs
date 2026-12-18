const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { Library } = require('../dist-electron/library.js')
const { OpenLibrary } = require('../dist-electron/openLibrary.js')
const { isbn, asISBN13, findISBN, publicationDate, validPublication, bookQuery, bestMatch } = require('../dist-electron/metadata.js')
const { summarize, emptyHistory } = require('../dist-electron/readingStats.js')

const code = '9780140328721'
const edition = 'OL7353617M'
const jpeg = Uint8Array.from([255,216,255,224,0,16,74,70,73,70,0,1,1,0,255,217])
const source = { title: 'Libro de ejemplo', author: 'Ejemplo de autor', isbn: code, edition, editions: 1 }
const query = { title:'Libro de ejemplo', author:'Ejemplo de autor' }
const search = (editions = 1) => ({ docs: [{
  key: '/works/OL45804W', title: 'Another title', author_name: [source.author], subject: ['Fantasy'],
  isbn: ['9788408163435'], publisher: ['Wrong edition'],
  editions: { numFound: editions, docs: [{ key: '/books/' + edition, title: source.title,
    isbn: ['0140328726', code], publisher: ['Puffin'], publish_date: ['1988'], cover_i: 42 }] }
}] })
const mock = async url => {
  const request = new URL(url)
  if (request.pathname === '/search.json') return Response.json(search())
  if (request.pathname === '/api/books') return Response.json({
    [request.searchParams.get('bibkeys')]: { details: { key: '/books/' + edition, publish_date: 'October 1, 1988', number_of_pages: 96 } }
  })
  if (request.pathname === '/works/OL45804W.json') return Response.json({
    key: '/works/OL45804W', description: {value:'<p>Sinopsis del libro.</p>'}, subjects: ['Adventure', 'Fantasy']
  })
  if (request.pathname === '/b/id/42-L.jpg') return new Response(jpeg, {headers:{'content-type':'image/jpeg'}})
  throw new Error('Unexpected request')
}
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'bookshelf-metadata-'))
  t.after(() => rm(root, {recursive:true,force:true}))
  const folder = join(root, 'library')
  const library = new Library(folder)
  await library.init()
  const file = join(root,'un_libro.pdf')
  await writeFile(file,'%PDF-1.4\n')
  const {books:[{id}]} = await library.import([file])
  return {root, folder, library, id}
}

test('normalizes ISBNs, validates check digits and preserves partial dates', () => {
  assert.equal(isbn('URN:ISBN:978-0-14-032872-1'),code)
  assert.equal(isbn('0-8044-2957-x'),'080442957X')
  assert.equal(isbn('9780140328722'),undefined)
  assert.equal(isbn('0000000000000'),undefined)
  assert.equal(asISBN13('0140328726'),code)
  assert.equal(findISBN('Publication | ISBN-13: 978-0-14-032872-1', '9780140328722'),code)
  assert.equal(findISBN('urn:uuid:sample'),undefined)
  assert.equal(publicationDate('Oct 11, 2016'),'2016-10-11')
  assert.equal(publicationDate('11 de octubre de 2016'),'2016-10-11')
  assert.equal(publicationDate('enero 2022'),'2022-01')
  assert.equal(publicationDate('2021'),'2021')
  assert.equal(validPublication('2023-02-29'),false)
  assert.equal(validPublication('2024-02-29'),true)
  assert.equal(validPublication('2024-13'),false)
})

test('uses only edition-specific identifiers and fields, reuses cached requests and requests large covers',async () => {
  const calls=[]
  const api = new OpenLibrary(async (url,init) => {
    calls.push({url,init})
    return mock(url)
  },0)
  assert.deepEqual(bookQuery({...source,synopsis:'private note'}),{isbn:code})
  const matches = await api.search({isbn:code})
  assert.equal(matches.length,1)
  assert.equal(matches[0].isbn,code)
  assert.equal(matches[0].publisher,'Puffin')
  assert.equal(new URL(calls[0].url).searchParams.get('q'),'isbn:'+code)
  assert.ok(!calls[0].url.includes('private'))
  await api.search({isbn:code})
  assert.equal(calls.length,1)
  const data = await api.details(edition)
  assert.equal(data.edition,edition)
  assert.equal(data.title,source.title)
  assert.equal(data.author,source.author)
  assert.equal(data.pageCount,96)
  assert.equal(data.synopsis,'Sinopsis del libro.')
  assert.equal(data.publicationDate,'1988-10-01')
  assert.equal(data.genre,'Aventura')
  assert.deepEqual(data.additionalGenres,['Fantasía'])
  assert.deepEqual(new Uint8Array(data.cover),jpeg)
  assert.ok(calls.every(({init})=>init.redirect==='manual' && init.credentials==='omit'))
  assert.ok(calls.some(({url})=>url==='https://covers.openlibrary.org/b/id/42-L.jpg?default=false'))
  assert.deepEqual(await api.search({isbn:'9788408163435'}),[])
  await assert.rejects(api.search({isbn:'9780140328722'}),/ISBN/)
  await assert.rejects(api.details('https://untrusted.invalid/'),/buscar/)
})

test('ambiguous matches require a decision and title matching does not invent an edition',async () => {
  assert.equal(bestMatch(query,[source,{...source,edition:'OL1M'}]),undefined)
  assert.equal(bestMatch({title:source.title,author:'Other'},[source]),undefined)
  assert.equal(bestMatch({title:'LÍBRO de ejemplo',author:'Autor, ejemplo de'},[source]),source)
  assert.equal(bestMatch({isbn:'0140328726'},[source]),source)
  const api = new OpenLibrary(async url=>url.includes('search.json')?Response.json(search(42)):mock(url),0)
  const result = await api.automatic({...query,coverSource:'custom'})
  assert.equal(result.author,source.author)
  assert.equal(result.isbn,undefined)
  assert.equal(result.publisher,undefined)
  assert.equal(result.pageCount,undefined)
  assert.equal(result.publicationDate,undefined)
  assert.equal(result.cover,undefined)
  assert.equal(result.synopsis,'Sinopsis del libro.')
  assert.equal(await api.automatic({title:'Otro',author:'Autor desconocido'}),undefined)
})

test('partial results, unavailable services, oversize responses and unsafe redirects are handled',async () => {
  const calls=[]
  const api = new OpenLibrary(async url=>{
    calls.push(url)
    if (url.includes('/works/')) throw new Error('unavailable')
    if (url.startsWith('https://covers.')) return Response.redirect('https://example.com/redirected',302)
    return mock(url)
  },0)
  const data = await api.automatic({...source})
  assert.equal(data.partial,true)
  assert.equal(data.cover,undefined)
  assert.equal(data.pageCount,96)
  assert.ok(!calls.some(url=>url.includes('example.com')))
  const bad = new OpenLibrary(async ()=>new Response('{}',{headers:{'content-type':'application/json','content-length':'5000000'}}),0)
  await assert.rejects(bad.search(query),/consultar/)
  const offline = new OpenLibrary(async ()=>{throw new Error('private data')},0)
  await assert.rejects(offline.search(query),/conexión/)
  let attempts = 0
  const limited = new OpenLibrary(async ()=>{attempts++;return new Response(null,{status:429})},0)
  await assert.rejects(limited.search(query),/limitado/)
  await assert.rejects(limited.search(query),/limitado/)
  assert.equal(attempts,1)
})

test('manual fields, empty corrections and a chosen cover survive automatic updates, restarts and backup',async t=>{
  const {root,folder,library,id}=await setup(t)
  const original=await library.applyMetadata(id,{title:'Archivo',isbn:code,pageCount:200,subjects:['History','Fantasy']},null)
  assert.deepEqual(original.additionalGenres,['Fantasía'])
  const chosen=await library.update(id,{publisher:'Mi editorial',synopsis:'',pageCount:null,genre:'Misterio',
    additionalGenres:['Aventura','aventura','Misterio'],metadataCover:jpeg.buffer,progress:27})
  const result=await library.applyOnlineMetadata(original,{...source,publisher:'Nueva',synopsis:'Descripción',
    genre:'Drama',publicationDate:'1988',pageCount:96,cover:jpeg.buffer})
  assert.equal(result.publisher,'Mi editorial')
  assert.equal(result.pageCount,undefined)
  assert.equal(result.synopsis,undefined)
  assert.equal(result.publicationDate,'1988')
  assert.equal(result.genre,'Misterio')
  assert.deepEqual(result.additionalGenres,['Aventura'])
  assert.equal(result.progress,27)
  assert.equal(result.coverSource,'custom')
  assert.equal(result.coverVersion,chosen.coverVersion)
  assert.equal(result.openLibraryId,edition)
  const backup=await library.exportBackup(root)
  await library.update(id,{publisher:'Changed'})
  await library.restoreBackup(backup)
  const reload = new Library(folder)
  await reload.init()
  const [book]=reload.list()
  assert.equal(book.publisher,'Mi editorial')
  assert.equal(book.publicationDate,'1988')
  assert.equal(book.isbn,code)
  assert.ok(book.manualMetadata.includes('synopsis'))
  const summary=summarize([{...book,finishedOn:'2025-01-02'}],emptyHistory(),2025,'2025-01-03')
  assert.deepEqual(summary.genres.map(row=>row.label),['Aventura','Misterio'])
})

test('rejects invalid edits and discards late results after changing the book identity or deleting it',async t=>{
  const {library,id}=await setup(t)
  for(const patch of [{pageCount:0},{pageCount:3.14},{isbn:'12345'},{publicationDate:'2024-04-31'},{metadataCover:new ArrayBuffer(16)}]) {
    await assert.rejects(library.update(id,patch))
  }
  const old=library.metadataSnapshot(id)
  await library.update(id,{title:'Mi título'})
  assert.equal(await library.applyOnlineMetadata(old,source),null)
  assert.equal(library.list()[0].title,'Mi título')
  await library.deleteBook(id)
  assert.equal(await library.applyOnlineMetadata(old,source),null)
  assert.equal(library.list().length,0)
})
