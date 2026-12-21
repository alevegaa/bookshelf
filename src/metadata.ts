import { isComic } from '../electron/types'
import { description, findISBN, publicationDate } from '../electron/metadata'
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
      metadata.publisher = info.publisher
      metadata.isbn = findISBN(info.identifier)
      metadata.synopsis = description(info.description)
      metadata.publicationDate = publicationDate(info.pubdate)
      try {
        const opf = await epub.load(epub.path.toString()) as Document
        const ns = 'http://purl.org/dc/elements/1.1/'
        const values = (tag:string) => Array.from(opf.getElementsByTagNameNS(ns,tag)).map(el=>el.textContent?.trim()||'').filter(Boolean)
        metadata.title = values('title')[0] || metadata.title
        metadata.author = values('creator').join(', ') || metadata.author
        metadata.subjects = values('subject')
        metadata.isbn = findISBN(...values('identifier'), ...values('source')) || metadata.isbn
        metadata.publisher = values('publisher')[0] || metadata.publisher
        metadata.synopsis = description(values('description')[0]) || metadata.synopsis
        metadata.publicationDate = publicationDate(values('date')[0]) || metadata.publicationDate
        const series=opf.querySelector('meta[name="calibre:series"]')?.getAttribute('content')||
          opf.querySelector('meta[property="belongs-to-collection"]')?.textContent
        const volume=Number(opf.querySelector('meta[name="calibre:series_index"]')?.getAttribute('content')||
          opf.querySelector('meta[property="group-position"]')?.textContent)
        if(series&&Number.isInteger(volume)&&volume>0)metadata.embeddedVolume={name:series,number:volume}
        const pages = opf.querySelector('meta[property="schema:numberOfPages"], meta[name="calibre:pages"]')
        const count = Number(pages?.getAttribute('content') || pages?.textContent)
        if (Number.isSafeInteger(count) && count > 0) metadata.pageCount = count
      } catch { /* Metadata already parsed by epub.js is still useful. */ }
      try {
        const url = await epub.coverUrl()
        if (url && /^(blob:|data:)/i.test(url)) {
          const image = await (await fetch(url)).blob()
          cover = await imageToCover(image)
        }
      } catch { /* Book metadata remains useful without a cover. */ }
    } finally { if(timer) clearTimeout(timer); try {epub.destroy()} catch {/* incomplete archive */} }
  } else if(isComic(book.format)){
    const api=window.bookshelf
    if(!api)throw new Error('Biblioteca no disponible')
    const page=await api.readComicPage(book.id,1)
    cover=await imageToCover(new Blob([page.bytes],{type:page.mime}))
    metadata.subjects=['Cómic y manga']
    metadata.pageCount=book.comicPages
  } else {
    const task = openLocalPdf(book.id)
    try {
      const pdf = await task.promise
      metadata.pageCount = pdf.numPages
      try {
        const { info, metadata:xmp } = await pdf.getMetadata()
        const fields = info as Record<string,unknown>
        const value = (field:unknown) => typeof field === 'string' ? field.trim() : Array.isArray(field) ? field.filter(v=>typeof v==='string').join(', ') : undefined
        metadata.title = value(xmp?.get('dc:title')) || value(fields.Title)
        metadata.author = value(xmp?.get('dc:creator')) || value(fields.Author)
        metadata.publisher = value(xmp?.get('dc:publisher')) || value(fields.Publisher)
        metadata.synopsis = description(value(xmp?.get('dc:description')))
        metadata.publicationDate = publicationDate(value(xmp?.get('dc:date')) || fields.PublicationDate)
        metadata.isbn = findISBN(value(xmp?.get('prism:isbn')), value(xmp?.get('dc:identifier')), fields.ISBN, fields.Keywords, fields.Subject)
        metadata.subjects = [value(fields.Subject)||'', ...(value(xmp?.get('dc:subject'))||'').split(',')]
      } catch { /* PDF may not have bibliographic data. */ }
      if (!metadata.isbn) {
        // Only look for explicitly labelled identifiers on the opening pages, locally.
        for (let n = 1; n <= Math.min(4, pdf.numPages); n++) {
          try {
            const text = (await (await pdf.getPage(n)).getTextContent()).items
              .map(item => 'str' in item ? item.str : '').join(' ').slice(0, 12000)
            metadata.isbn = findISBN(...(text.match(/ISBN(?:-1[03])?[\s:]*[\dXx‐‑– -]{10,35}/gi) ?? []))
            if (metadata.isbn) break
          } catch { break }
        }
      }
      const page = await pdf.getPage(1)
      const raw = page.getViewport({scale:1})
      const viewport = page.getViewport({scale:Math.min(1050/raw.width,1500/raw.height)})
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
    const scale=Math.min(1,1050/image.naturalWidth,1500/image.naturalHeight)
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
