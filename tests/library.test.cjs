const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { Library } = require('../dist-electron/library.js')

test('imports managed copies, restores positions and rejects unknown IDs', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bookshelf-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pdfPath = path.join(root, 'sample.pdf')
  const epubPath = path.join(root, 'sample.epub')
  const invalidPath = path.join(root, 'invalid.pdf')
  const pdf = Buffer.from('%PDF-1.4\n')
  const epub = Buffer.from([0x50, 0x4b, 3, 4])
  await Promise.all([writeFile(pdfPath,pdf), writeFile(epubPath,epub), writeFile(invalidPath,'invalid')])
  const library = new Library(path.join(root,'library'))
  await library.init()
  const result = await library.import([pdfPath,epubPath,invalidPath])
  assert.equal(result.books.length,2)
  assert.equal(result.errors.length,1)
  const pdfBook = result.books.find(b=>b.format==='pdf')
  const epubBook = result.books.find(b=>b.format==='epub')
  await rm(pdfPath)
  assert.deepEqual(Buffer.from(await library.read(pdfBook.id)), pdf)
  await Promise.all([
    library.update(pdfBook.id,{ location:{ kind:'pdf',page:12 }, progress:40,status:'En lectura' }),
    library.update(epubBook.id,{ location:{ kind:'epub',cfi:'epubcfi(/6/2!/4/2/1:0)'},progress:15,status:'En lectura',favorite:true })
  ])
  const reopened = new Library(path.join(root,'library'))
  await reopened.init()
  assert.equal(reopened.list().find(b=>b.id===pdfBook.id).location.page,12)
  assert.equal(reopened.list().find(b=>b.id===epubBook.id).favorite,true)
  await assert.rejects(reopened.read('../sample.pdf'))
  await assert.rejects(reopened.update('x',{}))
})

test('extracts metadata without losing manual changes, stores covers and annotations across restart', async t => {
  const { randomUUID } = require('node:crypto')
  const root = await mkdtemp(path.join(os.tmpdir(), 'bookshelf-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = path.join(root, 'sample.epub')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=', 'base64')
  await writeFile(file, Buffer.from([0x50,0x4b,3,4]))
  await writeFile(path.join(root, 'cover.png'), png)
  const library = new Library(path.join(root, 'data'))
  await library.init()
  const { books } = await library.import([file])
  const id = books[0].id
  const meta = { title:'Título original',author:'Autora original',subjects:['Science fiction'] }
  const cover = Uint8Array.from(png).buffer
  let book = await library.applyMetadata(id, meta, cover)
  assert.equal(book.title,meta.title)
  assert.equal(book.author,meta.author)
  assert.equal(book.genre,'Ciencia ficción')
  assert.equal(book.coverSource,'automatic')
  assert.equal(book.metadataScanned,true)
  assert.equal(await library.readCover(id),'data:image/png;base64,'+png.toString('base64'))
  const mark = {id:randomUUID(), kind:'note',location:{kind:'epub',cfi:'epubcfi(/6/2!/4/2/1:0)'},text:'Fragmento',note:'Nota de prueba',color:'pink',createdAt:new Date().toISOString()}
  await library.update(id,{title:'Mi título',author:'Mi autor',genre:'Mi género',annotations:[mark]})
  book = await library.customCover(id,path.join(root,'cover.png'))
  assert.equal(book.coverSource,'custom')
  const version = book.coverVersion
  book = await library.applyMetadata(id,meta,cover)
  assert.equal(book.title,'Mi título')
  assert.equal(book.author,'Mi autor')
  assert.equal(book.genre,'Mi género')
  assert.equal(book.coverVersion,version)
  assert.equal(book.coverSource,'custom')
  const reopened = new Library(path.join(root,'data'))
  await reopened.init()
  assert.deepEqual(reopened.list()[0].annotations,[mark])
  assert.equal(reopened.list()[0].genre,'Mi género')
  assert.equal(await reopened.readCover(id),'data:image/png;base64,'+png.toString('base64'))
  await assert.rejects(reopened.customCover(id,file))
})

test('imports PDFs over 400 MiB and restricts access to bounded ranges', async t => {
  const { open } = require('node:fs/promises')
  const { standardGenres, detectGenre } = require('../dist-electron/genres.js')
  assert(standardGenres.includes('Oposiciones'))
  assert.equal(detectGenre(['Temario de oposiciones']),'Oposiciones')
  const root = await mkdtemp(path.join(os.tmpdir(), 'bookshelf-large-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  const filename=path.join(root,'temario.pdf')
  const length=420*1024*1024
  const head=Buffer.from('%PDF-1.4\n')
  const tail=Buffer.from('%%EOF')
  const file=await open(filename,'w')
  try {
    await file.write(head,0,head.length,0)
    await file.write(tail,0,tail.length,length-tail.length)
  } finally { await file.close() }
  const tooLarge=path.join(root,'too-large.pdf')
  const limitFile=await open(tooLarge,'w')
  try {
    await limitFile.write(head)
    await limitFile.truncate(1024*1024*1024+1)
  } finally { await limitFile.close() }
  const library=new Library(path.join(root,'data'))
  await library.init()
  const {books,errors}=await library.import([filename,tooLarge])
  assert.equal(books.length,1)
  assert.equal(errors.length,1)
  assert.match(errors[0],/1 GB/)
  const id=books[0].id
  assert.equal(await library.pdfSize(id),length)
  assert.deepEqual(Buffer.from(await library.readPdfRange(id,0,head.length)),head)
  assert.deepEqual(Buffer.from(await library.readPdfRange(id,length-tail.length,length)),tail)
  await assert.rejects(library.read(id),/bloques/)
  for(const [begin,end] of [[-1,2],[1,1],[0,4*1024*1024+1],[length-1,length+1],[0,1.5]]) {
    await assert.rejects(library.readPdfRange(id,begin,end))
  }
  await assert.rejects(library.readPdfRange('../temario.pdf',0,1))
})

test('migrates the former catalog and persists named collections with shared membership', async t => {
  const { randomUUID } = require('node:crypto')
  const { readFile } = require('node:fs/promises')
  const root = await mkdtemp(path.join(os.tmpdir(), 'bookshelf-collections-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  const ids = [randomUUID(),randomUUID(),randomUUID()]
  const old = ids.map((id,i)=>({id,title:'Libro '+i,author:'Autor',format:'pdf',genre:'Oposiciones',status:'En lectura',progress:30,favorite:false,location:{kind:'pdf',page:15},addedAt:new Date().toISOString()}))
  await writeFile(path.join(root,'catalog.json'),JSON.stringify(old))
  const library=new Library(root)
  await library.init()
  assert.deepEqual(library.list(),old)
  assert.deepEqual(library.listCollections(),[])
  const [oposiciones] = await library.saveCollection(null,{name:'  Oposiciones  ',bookIds:[ids[0],ids[1],ids[0]]})
  assert.equal(oposiciones.name,'Oposiciones')
  assert.deepEqual(oposiciones.bookIds,ids.slice(0,2))
  const [,saga] = await library.saveCollection(null,{name:'Saga',bookIds:[]})
  await assert.rejects(library.saveCollection(null,{name:'oposiciones',bookIds:[]}),/Ya existe/)
  await assert.rejects(library.saveCollection(null,{name:' ',bookIds:[]}),/nombre/)
  await assert.rejects(library.saveCollection(null,{name:'a'.repeat(81),bookIds:[]}),/nombre/)
  await assert.rejects(library.saveCollection(null,{name:'No existe',bookIds:[randomUUID()]}),/libros/)
  await assert.rejects(library.setBookCollections(ids[0],[randomUUID()]),/colección/)
  await library.setBookCollections(ids[0],[oposiciones.id,saga.id])
  await library.saveCollection(saga.id,{name:'Saga renombrada',bookIds:[ids[0],ids[2]]})
  const reopened = new Library(root)
  await reopened.init()
  assert.deepEqual(reopened.list(),old)
  assert.deepEqual(reopened.listCollections(),[{...oposiciones},{...saga,name:'Saga renombrada',bookIds:[ids[0],ids[2]]}])
  await reopened.deleteCollection(oposiciones.id)
  assert.equal(reopened.list().length,3)
  assert.equal(reopened.listCollections().length,1)
  await reopened.setBookCollections(ids[0],[])
  assert.deepEqual(reopened.listCollections()[0].bookIds,[ids[2]])
  const saved=JSON.parse(await readFile(path.join(root,'catalog.json'),'utf8'))
  assert.equal(saved.version,2)
  assert.deepEqual(saved.books,old)
  assert.deepEqual(saved.collections,reopened.listCollections())
})

test('deleting a book removes only its managed files and associations, preserving originals and other books', async t => {
  const { readFile, access } = require('node:fs/promises')
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-delete-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const data=path.join(root,'data')
  const original=path.join(root,'original.pdf')
  const other=path.join(root,'other.pdf')
  const bytes=Buffer.from('%PDF-1.4\n')
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=','base64')
  const cover=path.join(root,'original.png')
  await Promise.all([writeFile(original,bytes),writeFile(other,Buffer.from('%PDF-1.5\n')),writeFile(cover,png)])
  const library=new Library(data)
  await library.init()
  const {books}=await library.import([original,other])
  const a=books.find(b=>b.title==='original'),b=books.find(b=>b.title==='other')
  await library.customCover(a.id,cover)
  await library.update(a.id,{progress:54,location:{kind:'pdf',page:9}})
  await library.saveCollection(null,{name:'Temario',bookIds:[a.id,b.id]})
  await library.saveCollection(null,{name:'Lecturas',bookIds:[a.id]})
  const result=await library.deleteBook(a.id)
  await access(path.join(data,'books',a.id+'.pdf'))
  await access(path.join(data,'covers',a.id+'.cover'))
  assert.deepEqual((await library.organize({type:'purge',id:a.id})).warnings,[])
  assert.deepEqual(result.warnings,[])
  assert.deepEqual(result.books.map(book=>book.id),[b.id])
  assert.deepEqual(result.collections.map(c=>c.bookIds),[[b.id],[]])
  await assert.rejects(access(path.join(data,'books',a.id+'.pdf')),{code:'ENOENT'})
  await assert.rejects(access(path.join(data,'covers',a.id+'.cover')),{code:'ENOENT'})
  assert.deepEqual(await readFile(original),bytes)
  assert.deepEqual(await readFile(cover),png)
  assert.deepEqual(Buffer.from(await library.read(b.id)),await readFile(other))
  await assert.rejects(library.deleteBook('../original.pdf'))
  await assert.rejects(library.deleteBook(a.id))
  const reopened=new Library(data)
  await reopened.init()
  assert.deepEqual(reopened.list(),result.books)
  assert.deepEqual(reopened.listCollections(),result.collections)
})

test('imports directly into a collection and removes selected memberships without deleting books',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-collection-import-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const library=new Library(path.join(root,'data'));await library.init()
  const [a]=await library.saveCollection(null,{name:'Oposiciones',bookIds:[]})
  const [,b]=await library.saveCollection(null,{name:'Otra colección',bookIds:[]})
  const file=path.join(root,'sample.pdf'),invalid=path.join(root,'invalid.pdf')
  await writeFile(file,'%PDF-1.4\n');await writeFile(invalid,'invalid')
  const result=await library.import([file,invalid],a.id)
  assert.equal(result.errors.length,1)
  const id=result.books[0].id
  assert.deepEqual(result.collections.find(c=>c.id===a.id).bookIds,[id])
  assert.deepEqual(result.collections.find(c=>c.id===b.id).bookIds,[])
  await library.setBookCollections(id,[a.id,b.id])
  await library.update(id,{progress:23,location:{kind:'pdf',page:4}})
  const groups=await library.removeFromCollection(a.id,[id])
  assert.deepEqual(groups.find(c=>c.id===a.id).bookIds,[])
  assert.deepEqual(groups.find(c=>c.id===b.id).bookIds,[id])
  assert.equal(library.list()[0].progress,23)
  assert.equal(Buffer.from(await library.read(id)).toString(),'%PDF-1.4\n')
  await assert.rejects(library.import([file],'no-existe'))
  const reopened=new Library(path.join(root,'data'));await reopened.init()
  assert.deepEqual(reopened.listCollections(),groups)
})

test('imports RAR4 and RAR5 comics in natural page order, persists positions and removes only managed pages',async t=>{
  const {sampleComic,rar4,rar5}=require('./comic-fixtures.cjs')
  const {readFile,access,readdir}=require('node:fs/promises')
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-comic-test-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const library=new Library(path.join(root,'data'));await library.init()
  const [group]=await library.saveCollection(null,{name:'Manga',bookIds:[]})
  for(const [index,builder] of [rar4,rar5].entries()){
    const {pages,archive}=sampleComic(builder)
    const original=path.join(root,'Manga '+index+'.cbr')
    await writeFile(original,archive)
    const result=await library.import([original],group.id)
    assert.deepEqual(result.errors,[])
    const book=result.books.find(b=>b.title==='Manga '+index)
    assert.equal(book.format,'cbr');assert.equal(book.comicPages,5);assert.equal(book.genre,'Cómic y manga')
    assert(result.collections[0].bookIds.includes(book.id))
    for(let i=1;i<=5;i++){
      const page=await library.readComicPage(book.id,i)
      assert.equal(page.mime,'image/png')
      assert.deepEqual(Buffer.from(page.bytes),pages[i-1])
    }
    await assert.rejects(library.readComicPage(book.id,0))
    await assert.rejects(library.readComicPage(book.id,6))
    await assert.rejects(library.readComicPage('../file',1))
    await assert.rejects(library.read(book.id))
    const mark={id:require('node:crypto').randomUUID(),kind:'bookmark',location:{kind:'cbr',page:3},createdAt:new Date().toISOString()}
    await library.update(book.id,{location:{kind:'cbr',page:3},progress:60,annotations:[mark],status:'En lectura'})
    await library.update(book.id,{location:{kind:'cbr',page:99}})
    const reopened=new Library(path.join(root,'data'));await reopened.init()
    const saved=reopened.list().find(b=>b.id===book.id)
    assert.deepEqual(saved.location,{kind:'cbr',page:3});assert.deepEqual(saved.annotations[0].location,mark.location)
    assert.deepEqual(Buffer.from((await reopened.readComicPage(book.id,3)).bytes),pages[2])
    await library.deleteBook(book.id)
    await library.organize({type:'purge',id:book.id})
    await assert.rejects(access(path.join(root,'data','comics',book.id)),{code:'ENOENT'})
    assert.deepEqual(await readFile(original),archive)
  }
  const bad=path.join(root,'bad.cbr'),empty=path.join(root,'empty.cbr')
  await writeFile(bad,rar4([['1.png',Buffer.from('not an image')]]))
  await writeFile(empty,rar4([['readme.txt',Buffer.from('no pages')]]))
  const invalid=await library.import([bad,empty],group.id)
  assert.equal(invalid.errors.length,2);assert.equal(invalid.books.length,0)
  assert.deepEqual(await readdir(path.join(root,'data','comics')),[])
  assert.deepEqual(await readdir(path.join(root,'data','books')),[])
})

test('reading journals persist independently of progress, collections, favourites and metadata',async t=>{
  const { randomUUID }=require('node:crypto')
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-journal-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const library=new Library(path.join(root,'data'));await library.init()
  const file=path.join(root,'sample.pdf')
  const other=path.join(root,'other.pdf')
  await writeFile(file,'%PDF-1.4\n');await writeFile(other,'%PDF-1.5\n')
  const result=await library.import([file,other])
  const book=result.books.find(b=>b.title==='sample'),second=result.books.find(b=>b.title==='other')
  assert.equal(book.journal,undefined)
  const quote={id:randomUUID(),text:' Una frase original de prueba. ',reference:' Página 12 '}
  const journal={rating:4.5,recommended:true,review:' Buena lectura de ejemplo. ',quotes:[quote]}
  const updated=await library.update(book.id,{journal})
  const expected={rating:4.5,recommended:true,review:journal.review.trim(),quotes:[{...quote,text:quote.text.trim(),reference:quote.reference.trim()}]}
  assert.deepEqual(updated.journal,expected)
  const [collection]=await library.saveCollection(null,{name:'Lecturas',bookIds:[book.id]})
  await library.update(book.id,{progress:40,status:'En lectura',favorite:true,location:{kind:'pdf',page:12}})
  await library.applyMetadata(book.id,{author:'Otro autor'},null,true)
  const captured={id:randomUUID(),text:'Segunda frase original.',reference:'Página 13'}
  const captured2={id:randomUUID(),text:'Tercera frase original.',reference:''}
  await Promise.all([
    library.update(book.id,{appendQuote:captured}),
    library.update(book.id,{progress:60}),
    library.update(book.id,{appendQuote:captured2}),
    library.update(book.id,{appendQuote:captured})
  ])
  await library.removeFromCollection(collection.id,[book.id])
  const reopened=new Library(path.join(root,'data'));await reopened.init()
  const stored=reopened.list().find(b=>b.id===book.id)
  assert.deepEqual(stored.journal,{...expected,quotes:[...expected.quotes,captured,captured2]})
  assert.equal(stored.progress,60);assert.equal(stored.favorite,true);assert.equal(stored.location.page,12)
  assert.equal(reopened.list().find(b=>b.id===second.id).journal,undefined)
  const edited={rating:2,recommended:false,review:'Reseña editada.',quotes:[{...captured,text:'Frase editada.'}]}
  await reopened.update(book.id,{journal:edited})
  assert.deepEqual(reopened.list().find(b=>b.id===book.id).journal,edited)
  // All fields are optional for the user. An empty record removes the stored journal.
  await reopened.update(book.id,{journal:{rating:null,recommended:null,review:'',quotes:[]}})
  const cleared=new Library(path.join(root,'data'));await cleared.init()
  assert.equal(cleared.list().find(b=>b.id===book.id).journal,undefined)
  assert.equal(cleared.list().find(b=>b.id===book.id).progress,60)
})

test('journal validation rejects invalid ratings, recommendations and quotes without changing a saved record',async t=>{
  const {randomUUID}=require('node:crypto')
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-journal-validation-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const library=new Library(path.join(root,'data'));await library.init()
  const file=path.join(root,'sample.pdf');await writeFile(file,'%PDF-1.4\n')
  const [book]=(await library.import([file])).books
  const quote={id:randomUUID(),text:'Una frase.',reference:''}
  const good={rating:5,recommended:null,review:'Una reseña.',quotes:[quote]}
  await library.update(book.id,{journal:good})
  for(const journal of [
    null,{}, {...good,rating:0},{...good,rating:6},{...good,rating:2.25},{...good,rating:0.1},{...good,rating:5.5},{...good,rating:NaN},{...good,rating:Infinity},{...good,rating:'5'},
    {...good,recommended:'sí'},{...good,review:'x'.repeat(20001)},{...good,quotes:'texto'},
    {...good,quotes:[{...quote,id:'../file'}]},{...good,quotes:[{...quote,text:'   '}]},
    {...good,quotes:[{...quote,text:'x'.repeat(4001)}]},{...good,quotes:[{...quote,reference:'x'.repeat(301)}]},
    {...good,quotes:[quote,quote]},{...good,quotes:Array.from({length:201},()=>({...quote,id:randomUUID()}))}
  ])await assert.rejects(library.update(book.id,{journal}))
  await assert.rejects(library.update(book.id,{appendQuote:{...quote,text:''}}))
  await assert.rejects(library.update(book.id,{journal:good,appendQuote:quote}))
  assert.deepEqual(library.list()[0].journal,good)
})

test('ratings accept all ten half-star increments and survive catalog reload',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'bookshelf-half-stars-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const library=new Library(path.join(root,'data'));await library.init()
  const file=path.join(root,'book.pdf');await writeFile(file,'%PDF-1.4\n')
  const [book]=(await library.import([file])).books
  const journal={rating:null,recommended:true,review:'Una reseña.',quotes:[]}
  for(let n=1;n<=10;n++){
    const rating=n/2
    const saved=await library.update(book.id,{journal:{...journal,rating}})
    assert.equal(saved.journal.rating,rating)
    const reopened=new Library(path.join(root,'data'));await reopened.init()
    assert.deepEqual(reopened.list()[0].journal,{...journal,rating})
  }
  await library.update(book.id,{journal:{...journal,rating:0.5}})
  const reopened=new Library(path.join(root,'data'));await reopened.init()
  assert.equal(reopened.list()[0].journal.rating,0.5)
  await reopened.update(book.id,{journal})
  assert.equal(reopened.list()[0].journal.rating,null)
  assert.equal(reopened.list()[0].journal.review,journal.review)
})

test('library ordering is stable, natural, independent from storage, and puts unrated books last in both directions',()=>{
  const {sortBooks,parseBookSort,bookSortOptions}=require('../dist-electron/librarySort.js')
  const base=(id,title,author,progress,journal)=>({id,title,author,progress,journal})
  const books=[
    base('z','Zorro','Alba',0),
    base('ten','Libro 10','Nuria',60,{rating:3.5}),
    base('a','Árbol','Autor desconocido',100,{rating:4.5}),
    base('two','Libro 2','Nuria',60,{rating:3.5}),
    base('n','Nave','Álvaro',10,{rating:null}),
    base('m','Manga','Autor desconocido',20,{rating:0.5})
  ]
  const ids=(sort,list=books)=>sortBooks(list,sort).map(book=>book.id)
  assert.deepEqual(ids('recent'),['z','ten','a','two','n','m'])
  assert.deepEqual(ids('recent-asc'),['m','n','two','a','ten','z'])
  assert.deepEqual(ids('title-asc'),['a','two','ten','m','n','z'])
  assert.deepEqual(ids('title-desc'),['z','n','m','ten','two','a'])
  assert.deepEqual(ids('author-asc'),['z','n','two','ten','a','m'])
  assert.deepEqual(ids('author-desc'),['two','ten','n','z','a','m'])
  assert.deepEqual(ids('progress-desc'),['a','two','ten','m','n','z'])
  assert.deepEqual(ids('progress-asc'),['z','n','m','two','ten','a'])
  assert.deepEqual(ids('rating-desc'),['a','two','ten','m','n','z'])
  assert.deepEqual(ids('rating-asc'),['m','two','ten','a','n','z'])
  assert.deepEqual(ids('rating-desc',books.filter(b=>['z','m','a'].includes(b.id))),['a','m','z'])
  assert.deepEqual(books.map(b=>b.id),['z','ten','a','two','n','m'])
  assert.equal(parseBookSort(null),'recent')
  assert.equal(parseBookSort('invalid'),'recent')
  for(const option of bookSortOptions)assert.equal(parseBookSort(option.value),option.value)
})

test('sort control has five criteria and reverses each without losing existing preferences',()=>{
  const {parseBookSort,bookSortOptions,getBookSortOption,reverseBookSort,isAscendingBookSort}=require('../dist-electron/librarySort.js')
  assert.equal(bookSortOptions.length,5)
  assert.deepEqual(bookSortOptions.map(option=>option.label),['Fecha de incorporación','Título','Autor','Progreso','Valoración'])
  for(const option of bookSortOptions){
    assert.equal(parseBookSort(option.value),option.value)
    assert.equal(parseBookSort(option.reverse),option.reverse)
    assert.equal(getBookSortOption(option.reverse),option)
    assert.equal(getBookSortOption(option.value),option)
    assert.equal(reverseBookSort(option.value),option.reverse)
    assert.equal(reverseBookSort(option.reverse),option.value)
    assert.notEqual(isAscendingBookSort(option.value),isAscendingBookSort(option.reverse))
  }
})
