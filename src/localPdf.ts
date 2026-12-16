import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport } from 'pdfjs-dist'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { LibraryApi } from '../electron/types'

GlobalWorkerOptions.workerSrc = workerUrl
const RANGE_BYTES = 1024 * 1024
const IPC_BYTES = 4 * 1024 * 1024

class LocalPdfTransport extends PDFDataRangeTransport {
  private active = true
  constructor(length:number, private readonly api:LibraryApi, private readonly id:string, private readonly fail:(error:unknown)=>void) {
    super(length, null, true)
  }
  requestDataRange(begin:number,end:number) {
    if(!this.active)return
    void this.readRange(begin,end).catch(error=>{
      if(this.active){this.abort();this.fail(error)}
    })
  }
  private async readRange(begin:number,end:number) {
    if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(end)||begin<0||end<=begin||end>this.length)throw new Error('Rango de PDF inválido')
    // PDF.js can request several adjacent chunks at once. Keep each IPC
    // request small, even for an unusually large embedded object.
    if(end-begin<=IPC_BYTES){
      const bytes=await this.api.readPdfRange(this.id,begin,end)
      if(!this.active)return
      if(bytes.byteLength!==end-begin)throw new Error('Lectura incompleta del PDF')
      this.onDataRange(begin,new Uint8Array(bytes))
      return
    }
    const bytes=new Uint8Array(end-begin)
    for(let offset=begin;offset<end&&this.active;offset+=IPC_BYTES){
      const stop=Math.min(end,offset+IPC_BYTES)
      const part=await this.api.readPdfRange(this.id,offset,stop)
      if(part.byteLength!==stop-offset)throw new Error('Lectura incompleta del PDF')
      bytes.set(new Uint8Array(part),offset-begin)
    }
    if(this.active)this.onDataRange(begin,bytes)
  }
  abort(){this.active=false}
}

export interface LocalPdfLoading {
  promise:Promise<PDFDocumentProxy>
  destroy():Promise<void>
}

export function openLocalPdf(id:string):LocalPdfLoading {
  let transport:LocalPdfTransport|undefined
  let task:PDFDocumentLoadingTask|undefined
  let closed=false
  let destruction:Promise<void>|undefined
  let rejectFailure:(error:unknown)=>void=()=>{}
  const failure=new Promise<never>((_,reject)=>{rejectFailure=reject})
  const destroy=():Promise<void>=>{
    closed=true
    transport?.abort()
    if(!destruction)destruction=task?task.destroy().catch(()=>{}):Promise.resolve()
    return destruction
  }
  const open=async()=>{
    const api=window.bookshelf
    if(!api)throw new Error('Abre BookShelf como aplicación de escritorio.')
    const length=await api.pdfSize(id)
    if(closed)throw new Error('Lectura cancelada')
    transport=new LocalPdfTransport(length,api,id,error=>{rejectFailure(error);void destroy()})
    task=getDocument({range:transport,length,rangeChunkSize:RANGE_BYTES,disableAutoFetch:true,disableStream:true,isEvalSupported:false,enableXfa:false})
    return task.promise
  }
  return {promise:Promise.race([open(),failure]),destroy}
}
