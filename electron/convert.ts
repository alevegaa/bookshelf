import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import type { SourceFormat } from './types'

export async function convert(path:string, format:SourceFormat, output:string) {
  const temp=await mkdtemp(join(tmpdir(),'bookshelf-convert-'))
  try {
    const worker=new Worker(join(__dirname,'convertWorker.js'),{
      workerData:{path,format,output,temp},resourceLimits:{maxOldGenerationSizeMb:384}
    })
    try {
      await new Promise<void>((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Se agotó el tiempo de conversión.')),60000)
        worker.once('exit',code=>{
          clearTimeout(timeout)
          if(code!==0) reject(new Error('No se pudo convertir el libro.'))
        })
        worker.once('error',()=>reject(new Error('No se pudo procesar el libro.')))
        worker.once('message',({error})=>error?reject(new Error(error)):resolve())
      })
    } finally {await worker.terminate()}
  } finally {await rm(temp,{recursive:true,force:true})}
}
