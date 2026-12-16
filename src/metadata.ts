import ePub from 'epubjs'
import { openLocalPdf } from './localPdf'
import type { Book, ExtractedMetadata } from '../electron/types'

export async function inspectBook(book: Book): Promise<{metadata: ExtractedMetadata; cover: ArrayBuffer | null}> {
  const metadata: ExtractedMetadata = {}
  let cover: ArrayBuffer | null = null
  if (book.format === 'epub') {
    const api=window.bookshelf
    if(!api)throw new Error('Biblioteca no disponible')
    const data=await api.readBook(book.id)
    const epub = ePub({replacements:'blobUrl'})
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([epub.open(data,'binary').then(()=>epub.opened), new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tiempo de espera agotado')),20000)})])
      const info = await epub.loaded.metadata
      metadata.title = info.title
      metadata.author = info.creator
      try {
        const opf = await epub.load(epub.path.toString()) as Document
        const ns = 'http://purl.org/dc/elements/1.1/'
        const values = (tag:string) => Array.from(opf.getElementsByTagNameNS(ns,tag)).map(el=>el.textContent?.trim()||'').filter(Boolean)
        metadata.title = values('title')[0] || metadata.title
        metadata.author = values('creator').join(', ') || metadata.author
        metadata.subjects = values('subject')
      } catch { /* Metadata already parsed by epub.js is still useful. */ }
      try {
        const url = await epub.coverUrl()
        if (url && /^(blob:|data:)/i.test(url)) {
          const image = await (await fetch(url)).blob()
          cover = await imageToCover(image)
        }
      } catch { /* Book metadata remains useful without a cover. */ }
    } finally { if(timer) clearTimeout(timer); try {epub.destroy()} catch {/* incomplete archive */} }
  } else if(book.format==='cbr'){
    const api=window.bookshelf
    if(!api)throw new Error('Biblioteca no disponible')
    const page=await api.readComicPage(book.id,1)
    cover=await imageToCover(new Blob([page.bytes],{type:page.mime}))
    metadata.subjects=['Cómic y manga']
  } else {
    const task = openLocalPdf(book.id)
    try {
      const pdf = await task.promise
      try {
        const { info, metadata:xmp } = await pdf.getMetadata()
        const fields = info as Record<string,unknown>
        const value = (field:unknown) => typeof field === 'string' ? field.trim() : Array.isArray(field) ? field.filter(v=>typeof v==='string').join(', ') : undefined
        metadata.title = value(xmp?.get('dc:title')) || value(fields.Title)
        metadata.author = value(xmp?.get('dc:creator')) || value(fields.Author)
        metadata.subjects = [value(fields.Subject)||'', ...(value(xmp?.get('dc:subject'))||'').split(',')]
      } catch { /* PDF may not have bibliographic data. */ }
      const page = await pdf.getPage(1)
      const raw = page.getViewport({scale:1})
      const viewport = page.getViewport({scale:Math.min(700/raw.width,900/raw.height)})
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d')
      if (context) {
        try {
          await page.render({canvasContext:context,viewport}).promise
          cover = await canvasBuffer(canvas)
        } catch { /* Cover is optional. */ }
      }
    } finally { await task.destroy().catch(()=>{}) }
  }
  return {metadata,cover}
}
async function imageToCover(blob: Blob): Promise<ArrayBuffer | null> {
  const url=URL.createObjectURL(blob)
  try {
    const image=new Image()
    image.src=url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) return null
    const scale=Math.min(1,700/image.naturalWidth,1000/image.naturalHeight)
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    const context=canvas.getContext('2d')
    if(!context) return null
    context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(image,0,0,canvas.width,canvas.height)
    return canvasBuffer(canvas)
  } finally { URL.revokeObjectURL(url) }
}
async function canvasBuffer(canvas: HTMLCanvasElement): Promise<ArrayBuffer | null> {
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.86))
  return blob ? blob.arrayBuffer() : null
}
