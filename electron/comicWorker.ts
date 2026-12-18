import { extractCbz } from './cbz'
import { parentPort, workerData } from 'node:worker_threads'
import { open, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createExtractorFromFile } from 'node-unrar-js'
import { comicImageMime, MAX_COMIC_BYTES, MAX_COMIC_EXPANDED_BYTES, MAX_COMIC_PAGE_BYTES, MAX_COMIC_PAGES } from './comic'

async function run(){
  const {archive,destination}=workerData as {archive:string;destination:string}
  if((await stat(archive)).size>MAX_COMIC_BYTES)throw new Error('El cómic supera los 512 MB.')
  if (archive.endsWith('.cbz')) {
    try {
      parentPort!.postMessage({count:await extractCbz(archive, destination)})
    } catch (error) {
      const known = error instanceof Error && /^(El CBZ|Una página|El contenido|Tamaño de página|Este archivo)/.test(error.message)
      parentPort!.postMessage({error:known ? error.message : 'El archivo CBZ está dañado o usa un formato no compatible.'})
    }
    return
  }
  // File-based extraction avoids holding a whole manga plus its pages in RAM.
  // The RAR library can create only explicit, numbered files under destination.
  const paths=new Map<string,string>()
  const extractor=await createExtractorFromFile({filepath:archive,targetPath:destination,filenameTransform:name=>{
    const file=paths.get(name.replace(/\\/g,'/'))
    if(!file)throw new Error('El CBR intentó extraer una entrada no autorizada.')
    return file
  }})
  const list=extractor.getFileList()
  if(list.arcHeader.flags.volume||list.arcHeader.flags.headerEncrypted)throw new Error('Los CBR cifrados o divididos en varios volúmenes no son compatibles.')
  const images:{name:string;size:number}[]=[]
  let total=0,entries=0,archiveTotal=0
  for(const entry of list.fileHeaders){
    if(++entries>12000)throw new Error('El CBR contiene demasiadas entradas.')
    if (!entry.flags.directory) {
      if (!Number.isSafeInteger(entry.unpSize) || entry.unpSize < 0) throw new Error('Tamaño de entrada CBR no válido.')
      archiveTotal += entry.unpSize
      if (archiveTotal > MAX_COMIC_EXPANDED_BYTES) throw new Error('El contenido total del CBR supera los 2 GB descomprimidos.')
    }
    const parts=entry.name.replace(/\\/g,'/').split('/')
    if(entry.flags.directory||parts.some(part=>part.startsWith('.')||part.toLowerCase()==='__macosx')||! /\.(jpe?g|png|webp|gif)$/i.test(entry.name))continue
    if(entry.flags.encrypted)throw new Error('El CBR contiene páginas protegidas por contraseña.')
    if(!Number.isSafeInteger(entry.unpSize)||entry.unpSize<1||entry.unpSize>MAX_COMIC_PAGE_BYTES)throw new Error('Una página del CBR supera el límite de 32 MB o no es válida.')
    if(images.length>=MAX_COMIC_PAGES)throw new Error('El CBR supera las 3000 páginas.')
    total+=entry.unpSize
    if(total>MAX_COMIC_EXPANDED_BYTES)throw new Error('El contenido de las páginas supera los 2 GB descomprimidos.')
    images.push({name:entry.name,size:entry.unpSize})
  }
  if(!images.length)throw new Error('El CBR no contiene imágenes JPG, PNG, WebP o GIF.')
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  images.sort((a,b)=>collator.compare(a.name.replace(/\\/g,'/'),b.name.replace(/\\/g,'/'))||(a.name<b.name?-1:a.name>b.name?1:0))
  const pages=new Map(images.map((image,index)=>[image.name.replace(/\\/g,'/'),{index:index+1,size:image.size}]))
  if(pages.size!==images.length)throw new Error('El CBR contiene nombres de páginas repetidos.')
  for(const [name,page] of pages)paths.set(name,page.index+'.page')
  await mkdir(destination,{recursive:true})
  const seen=new Set<number>()
  for(const item of extractor.extract({files:header=>pages.has(header.name.replace(/\\/g,'/'))&&!header.flags.directory}).files){
    const page=pages.get(item.fileHeader.name.replace(/\\/g,'/'))
    if(!page||seen.has(page.index))throw new Error('El CBR contiene una página de imagen no válida.')
    const file=await open(join(destination,page.index+'.page'),'r')
    try{
      const info=await file.stat()
      const header=Buffer.alloc(32)
      const {bytesRead}=await file.read(header,0,header.length,0)
      if(!info.isFile()||info.size!==page.size||info.size>MAX_COMIC_PAGE_BYTES||!comicImageMime(header.subarray(0,bytesRead)))throw new Error('El CBR contiene una página de imagen no válida.')
    }finally{await file.close()}
    seen.add(page.index)
  }
  if(seen.size!==images.length)throw new Error('No se pudieron extraer todas las páginas del CBR.')
  parentPort!.postMessage({count:images.length})
}
run().catch(error=>{
  const reason=typeof error?.reason==='string'?error.reason:''
  parentPort!.postMessage({error:reason.startsWith('ERAR_')?(reason.includes('PASSWORD')?'El CBR está protegido por contraseña.':'El archivo CBR no se pudo descomprimir; puede estar dañado o usar un formato no compatible.'):error instanceof Error?error.message:'No se pudo extraer el CBR.'})
})
