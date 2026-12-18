import type { Worker } from 'tesseract.js'
import { createWorker, OEM, PSM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import core from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'

// Read the two bundled models in the worker. Never send text or images to a CDN.
export async function createOcr(signal:AbortSignal){
  const langPath=new URL('./ocr/',window.location.href).href
  signal.throwIfAborted()
  const corePath=core.replace(/\?.*$/,'')
  const worker=await createWorker('spa+eng',OEM.LSTM_ONLY,{langPath,
    workerPath,corePath,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}
  })
  if(signal.aborted){await worker.terminate();signal.throwIfAborted()}
  return worker
}

export function canvasFor(width:number,height:number,zoom:number){
  const canvas=document.createElement('canvas')
  const scale=Math.min(zoom,2200/Math.max(width,height),Math.sqrt(3600000/(width*height)))
  canvas.width=Math.max(1,Math.floor(width*scale))
  canvas.height=Math.max(1,Math.floor(height*scale))
  const context=canvas.getContext('2d',{alpha:false})
  if(!context)throw new Error('No se pudo preparar la página.')
  context.fillStyle='white'
  context.fillRect(0,0,canvas.width,canvas.height)
  return {canvas,context,scale}
}

export async function imagePage(blob:Blob){
  const bitmap=await createImageBitmap(blob)
  try {
    const {canvas,context}=canvasFor(bitmap.width,bitmap.height,2)
    context.drawImage(bitmap,0,0,canvas.width,canvas.height)
    return canvas
  }finally{bitmap.close()}
}
export async function recognize(worker:Worker,canvas:HTMLCanvasElement,sparse:boolean){
  if(canvas.width<20||canvas.height<20)return ''
  await worker.setParameters({tessedit_pageseg_mode:sparse?PSM.SPARSE_TEXT:PSM.AUTO,user_defined_dpi:'200'})
  const result=await worker.recognize(canvas)
  return result.data.text
}
