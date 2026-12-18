import { Worker } from 'node:worker_threads'
import { join } from 'node:path'

export const MAX_COMIC_BYTES = 512 * 1024 * 1024
export const MAX_COMIC_PAGE_BYTES = 32 * 1024 * 1024
export const MAX_COMIC_PAGES = 3000
export const MAX_COMIC_EXPANDED_BYTES = 2 * 1024 * 1024 * 1024

export function isRar(bytes: Uint8Array): boolean {
  const b=Buffer.from(bytes)
  return b.subarray(0,7).equals(Buffer.from([82,97,114,33,26,7,0])) ||
    b.subarray(0,8).equals(Buffer.from([82,97,114,33,26,7,1,0]))
}
export function comicImageMime(bytes: Uint8Array): string | undefined {
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(b.length<12)return
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg'
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png'
  if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp'
  if(['GIF87a','GIF89a'].includes(b.toString('ascii',0,6)))return 'image/gif'
}

// Decode untrusted archives outside the Electron main thread. The worker writes
// only numbered page files; archive filenames are never used as filesystem paths.
export function extractComic(archive:string, destination:string):Promise<number>{
  return new Promise((resolve,reject)=>{
    const worker=new Worker(join(__dirname,'comicWorker.js'),{workerData:{archive,destination},resourceLimits:{maxOldGenerationSizeMb:256}})
    let done=false
    const finish=(error?:Error,count?:number)=>{
      if(done)return
      done=true
      clearTimeout(timer)
      // Wait until the worker has released its file handles before cleanup.
      void worker.terminate().then(()=>error?reject(error):resolve(count!),reject)
    }
    const timer=setTimeout(()=>finish(new Error('Se agotó el tiempo de extracción del cómic.')),180_000)
    worker.once('message',(message:{count?:number;error?:string})=>{
      if(!Number.isSafeInteger(message.count)||!message.count||message.count<1||message.count>MAX_COMIC_PAGES)finish(new Error(message.error||'No se pudo extraer el cómic.'))
      else finish(undefined,message.count)
    })
    worker.once('error',()=>finish(new Error('No se pudo extraer el cómic. Comprueba que el archivo no esté dañado.')))
    worker.once('exit',()=>{if(!done)finish(new Error('La extracción del cómic terminó inesperadamente.'))})
  })
}
