import ePub from 'epubjs'
import type Section from 'epubjs/types/section'
import type { Worker } from 'tesseract.js'
import { isComic, type Book, type LibraryApi, type Location } from '../../electron/types'
import { makeMatcher, type Snippet } from '../../electron/textSearch'
import { openLocalPdf } from '../localPdf'

export type Passage = Snippet & { location:Location; label:string; ocr:boolean }
export type Group = {book:Book; hits:Passage[]; count:number}
export type ScanState = {groups:Group[]; message:string; done:number; total:number; issues:string[]; skipped:number}

const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0))
const limit=50

// A search owns at most one open book and one recognizer. Bound work on a
// corrupt section so it cannot block the rest of the library indefinitely.
function until<T>(task:Promise<T>,signal:AbortSignal,ms=25000):Promise<T>{
  let timer:ReturnType<typeof setTimeout>
  let cancel:()=>void
  const stop=new Promise<never>((_,reject)=>{
    cancel=()=>reject(new Error('Búsqueda cancelada.'))
    timer=setTimeout(()=>reject(new Error('Se agotó el tiempo de espera.')),ms)
    signal.addEventListener('abort',cancel,{once:true})
    if(signal.aborted)cancel()
  })
  return Promise.race([task,stop]).finally(()=>{
    signal.removeEventListener('abort',cancel)
    clearTimeout(timer)
  })
}

function sectionText(section:Section) {
  const doc=section.document
  const root=doc.querySelector('body')??doc.documentElement
  const tree=doc.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  const runs:{node:Node;offset:number}[]=[]
  let node:Node|null, text='', last:Element|null=null
  while((node=tree.nextNode())){
    const parent=node.parentElement
    if(!parent||parent.closest('style,script,noscript,[hidden],[aria-hidden="true"]'))continue
    const block=parent.closest('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,div,section')
    if(last && last!==block)text+=' '
    last=block
    runs.push({node,offset:text.length})
    text+=node.nodeValue
  }
  const point=(position:number)=>{
    let low=0,high=runs.length-1
    while(low<high){
      const mid=Math.ceil((low+high)/2)
      if(runs[mid].offset>position)high=mid-1
      else low=mid
    }
    const run=runs[low]
    return {node:run.node,offset:Math.min(position-run.offset,run.node.nodeValue!.length)}
  }
  return {text,location(start:number,end:number):Location{
    const range=doc.createRange(),a=point(start),b=point(end-1)
    range.setStart(a.node,a.offset)
    range.setEnd(b.node,Math.min(b.offset+1,b.node.nodeValue!.length))
    return {kind:'epub',cfi:section.cfiFromRange(range)}
  }}
}

// Image text stays in this screen's memory, bounded and discarded on exit.
export class ImageCache {
  private cache=new Map<string,string>()
  private size=0
  get(key:string){return this.cache.get(key)}
  put(key:string,value:string){
    if(value.length>100000)return
    this.size+=value.length-(this.cache.get(key)?.length??0)
    this.cache.set(key,value)
    while(this.cache.size>2400||this.size>3000000){
      const first=this.cache.keys().next().value!
      this.size-=this.cache.get(first)!.length
      this.cache.delete(first)
    }
  }
}

export async function scanLibrary(api:LibraryApi,books:Book[],query:string,images:boolean,cache:ImageCache,
  signal:AbortSignal,notify:(state:ScanState)=>void){
  const match=makeMatcher(query)
  const groups=new Map<string,Group>()
  const issues=new Set<string>()
  const scans=new Map<Book,number[]>()
  let done=0,skipped=0,lastSent=-Infinity
  let worker:Worker|undefined
  let ocrFailed=false
  const total=books.length
  const report=(message:string,force=false)=>{
    if(signal.aborted || (!force && performance.now()-lastSent<110))return
    lastSent=performance.now()
    notify({message,done,total,skipped,issues:[...issues],groups:[...groups.values()].map(g=>({...g,hits:[...g.hits]}))})
  }
  const include=(book:Book,page:number)=>{
    if(!images){skipped++;return}
    const pages=scans.get(book)??[]
    pages.push(page)
    scans.set(book,pages)
  }
  const add=(book:Book,text:string,label:string,locate:(start:number,end:number)=>Location,ocr=false)=>{
    const group=groups.get(book.id)??{book,count:0,hits:[]}
    group.count+=match(text,(snippet,start,end)=>{
      group.hits.push({...snippet,label,location:locate(start,end),ocr})
    },limit-group.hits.length)
    if(group.count)groups.set(book.id,group)
  }
  const imageText=async(key:string,source:()=>Promise<HTMLCanvasElement>,sparse:boolean)=>{
    const saved=cache.get(key)
    if(saved!==undefined)return saved
    signal.throwIfAborted()
    const ocr=await import('./ocr')
    const canvas=await until(source(),signal)
    try {
      if(canvas.width<20||canvas.height<20)return ''
      if(!worker){
        if(ocrFailed)throw new Error('Reconocimiento no disponible.')
        try{
          const init=ocr.createOcr(signal)
          try{worker=await until(init,signal)}
          catch(err){void init.then(w=>w.terminate()).catch(()=>{});throw err}
        }catch(err){
          ocrFailed=true
          issues.add('No se pudo iniciar el reconocimiento de imágenes.')
          throw err
        }
      }
      signal.throwIfAborted()
      const text=await until(ocr.recognize(worker,canvas,sparse),signal,40000)
      cache.put(key,text)
      return text
    }finally{canvas.width=canvas.height=0}
  }
  const epub=async(book:Book,imagesOnly?:number[])=>{
    const publication=ePub({replacements:'none'})
    try{
      const data=await until(api.readBook(book.id),signal)
      await until(publication.open(data,'binary').then(()=>publication.opened),signal)
      const chapters:Section[]=[]
      publication.spine.each((section:Section)=>chapters.push(section))
      const queue=imagesOnly??chapters.map(s=>s.index)
      for(const i of queue){
        signal.throwIfAborted()
        const section=chapters[i]
        if(!section)continue
        report((imagesOnly?'Reconociendo imágenes · ':'')+book.title+' · Sección '+(i+1)+' de '+chapters.length)
        try{
          await until(Promise.resolve(section.load(publication.load.bind(publication))),signal)
          const doc=section.document
          doc.querySelectorAll('script,iframe,frame,object,embed,form,meta[http-equiv="refresh"]').forEach(el=>el.remove())
          const label=doc.querySelector('h1,h2,h3')?.textContent?.trim().slice(0,90)||'Sección '+(i+1)
          const pictures=doc.querySelectorAll('img,image')
          if(!imagesOnly){
            const content=sectionText(section)
            add(book,content.text,label,content.location)
            if(pictures.length && content.text.trim().length<80)include(book,i)
          }else{
            for(const image of pictures){
              const src=image.getAttribute('src')||image.getAttribute('href')||image.getAttribute('xlink:href')
              if(!src || /^(?:[a-z]+:|\/\/)/i.test(src))continue
              const path=new URL(src,new URL(section.url,'https://archive.invalid/')).pathname
              const text=await imageText(book.id+'|'+path,async()=>{
                const blob=await publication.archive.getBlob(path)
                return (await import('./ocr')).imagePage(blob)
              },true)
              add(book,text,label,()=>({kind:'epub',cfi:section.cfiFromElement(image)}),true)
            }
          }
        }catch{signal.throwIfAborted();issues.add(book.title)}
        finally{section.unload()}
        await tick()
      }
    }finally{try{publication.destroy()}catch{/* failed to open */}}
  }
  const pdf=async(book:Book,imagesOnly?:number[])=>{
    const task=openLocalPdf(book.id)
    try{
      const doc=await until(task.promise,signal)
      for(let i=0;i<(imagesOnly?.length??doc.numPages);i++){
        signal.throwIfAborted()
        const n=imagesOnly?imagesOnly[i]:i+1
        report((imagesOnly?'Reconociendo imágenes · ':'')+book.title+' · Página '+n+' de '+doc.numPages)
        try{
          const page=await until(doc.getPage(n),signal)
          try{
            let text=''
            if(imagesOnly){
              text=await imageText(book.id+'|'+n,async()=>{
                const {canvasFor}=await import('./ocr')
                const raw=page.getViewport({scale:1})
                const {canvas,context,scale}=canvasFor(raw.width,raw.height,2.4)
                const render=page.render({canvasContext:context,viewport:page.getViewport({scale})})
                try{await until(render.promise,signal)}catch(err){render.cancel();throw err}
                return canvas
              },false)
            }else{
              const content=await until(page.getTextContent(),signal)
              text=content.items.map(item=>'str' in item?item.str:'').join(' ')
              if(!/[\p{L}]{2,}/u.test(text))include(book,n)
            }
            add(book,text,'Página '+n,()=>({kind:'pdf',page:n}),!!imagesOnly)
          }finally{page.cleanup()}
        }catch{signal.throwIfAborted();issues.add(book.title)}
        if(i%8===0)await tick()
      }
    }finally{await task.destroy()}
  }
  const comic=async(book:Book)=>{
    const format=book.format
    if(!isComic(format))return
    for(let n=1;n<=(book.comicPages??0);n++){
      signal.throwIfAborted()
      report('Reconociendo imágenes · '+book.title+' · Página '+n+' de '+book.comicPages)
      try{
        const text=await imageText(book.id+'|'+n,async()=>{
          const {mime,bytes}=await until(api.readComicPage(book.id,n),signal)
          return (await import('./ocr')).imagePage(new Blob([bytes],{type:mime}))
        },true)
        add(book,text,'Página '+n,()=>({kind:format,page:n}),true)
      }catch{signal.throwIfAborted();issues.add(book.title)}
      if(ocrFailed)break
      if(n%8===0)await tick()
    }
  }
  try{
    // Do the fast, native-text pass first so a manga can't hold up every EPUB.
    for(const book of books){
      signal.throwIfAborted()
      report('Buscando en '+book.title)
      try{
        if(book.format==='epub')await epub(book)
        else if(book.format==='pdf')await pdf(book)
        else if(images)scans.set(book,[])
        else skipped+=book.comicPages??0
      }catch{signal.throwIfAborted();issues.add(book.title)}
      if(!scans.has(book))done++
      await tick()
    }
    for(const [book,pages] of scans){
      signal.throwIfAborted()
      if(ocrFailed){skipped+=pages.length||(book.comicPages??0);continue}
      report('Reconociendo imágenes · '+book.title)
      try{
        if(book.format==='epub')await epub(book,pages)
        else if(book.format==='pdf')await pdf(book,pages)
        else await comic(book)
      }catch{signal.throwIfAborted();issues.add(book.title)}
      done++
    }
    report('Búsqueda terminada',true)
  }finally{if(worker)await (worker as Worker).terminate().catch(()=>{})}
}
