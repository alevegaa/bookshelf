import { useEffect, useRef, useState } from 'react'
import { TextLayer } from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { openLocalPdf } from '../localPdf'
import type { Annotation, Book, PageRect } from '../../electron/types'
import { emptyControls, highlightColors } from './model'
import { countWords, type Turn } from '../../electron/pace'
import { pdfChapters, remainingPages } from './chapter'
import { attachPageGestures } from './pageGestures'
import { ReaderProgress } from './ReaderProgress'
import type { ControlsRef, ReaderSettings, SavePosition, SearchHit, TextSelection, ReaderPageUi } from './model'

interface Props extends ReaderPageUi {
  book:Book;settings:ReaderSettings;controls:ControlsRef;onPosition:SavePosition;annotations:Annotation[];onSelection:(selection:TextSelection)=>void
}
type Size={width:number;height:number}
function PdfPage({pdf,page,size,settings,annotations,onSelection,onRendered}:{pdf:PDFDocumentProxy;page:number;size:Size;settings:ReaderSettings;annotations:Annotation[];onSelection:(selection:TextSelection)=>void;onRendered:(words:number)=>void}){
  const canvasRef=useRef<HTMLCanvasElement>(null)
  const textRef=useRef<HTMLDivElement>(null)
  const shell=useRef<HTMLDivElement>(null)
  const [dimensions,setDimensions]=useState<Size>()
  const [error,setError]=useState('')
  const [rendering,setRendering]=useState(true)
  const rendered=useRef(onRendered);rendered.current=onRendered
  useEffect(()=>{
    let active=true
    let task:RenderTask|undefined
    let layer:TextLayer|undefined
    const textContainer=textRef.current
    setRendering(true);setError('');textContainer?.replaceChildren()
    const draw=async()=>{
      try{
        const pdfPage=await pdf.getPage(page)
        if(!active||!canvasRef.current||!textContainer)return
        const raw=pdfPage.getViewport({scale:1})
        const fit=settings.fit==='actual'?1:settings.fit==='width'?size.width/raw.width:Math.min(size.width/raw.width,size.height/raw.height)
        const viewport=pdfPage.getViewport({scale:Math.max(.05,fit*settings.pdfScale/100)})
        const pixels=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16000000/(viewport.width*viewport.height)))
        const canvas=canvasRef.current
        canvas.width=Math.max(1,Math.floor(viewport.width*pixels));canvas.height=Math.max(1,Math.floor(viewport.height*pixels))
        canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px'
        setDimensions({width:viewport.width,height:viewport.height})
        const context=canvas.getContext('2d')
        if(!context)throw new Error('No se puede dibujar el documento.')
        task=pdfPage.render({canvasContext:context,viewport,transform:[pixels,0,0,pixels,0,0]})
        await task.promise
        if(!active)return
        setRendering(false)
        let words=0
        try{
          const text=await pdfPage.getTextContent()
          if(!active)return
          words=countWords(text.items.map(item=>'str' in item?item.str:'').join(' '))
          textContainer.style.setProperty('--scale-factor',String(viewport.scale))
          textContainer.style.setProperty('--total-scale-factor',String(viewport.scale))
          layer=new TextLayer({textContentSource:text,container:textContainer,viewport})
          await layer.render()
        }catch{/* scanned PDFs have no selectable text, canvas remains readable */}
        if(active)rendered.current(words)
      }catch(err){if(active){setRendering(false);setError(err instanceof Error?err.message:'No se pudo dibujar la página.')}}
    }
    void draw()
    return()=>{active=false;task?.cancel();layer?.cancel();textContainer?.replaceChildren()}
  },[pdf,page,size.width,size.height,settings.fit,settings.pdfScale])
  const select=()=>{
    const chosen=window.getSelection()
    if(!chosen||chosen.isCollapsed||!chosen.rangeCount||!shell.current||!textRef.current)return
    const range=chosen.getRangeAt(0)
    if(!textRef.current.contains(range.startContainer)||!textRef.current.contains(range.endContainer))return
    const text=chosen.toString().trim()
    if(!text)return
    const bounds=shell.current.getBoundingClientRect()
    const rects:PageRect[]=Array.from(range.getClientRects()).slice(0,200).flatMap(rect=>{
      const x=Math.max(0,Math.min(1,(rect.left-bounds.left)/bounds.width)),y=Math.max(0,Math.min(1,(rect.top-bounds.top)/bounds.height))
      const width=Math.min(1-x,rect.width/bounds.width),height=Math.min(1-y,rect.height/bounds.height)
      return width>0&&height>0?[{x,y,width,height}]:[]
    })
    if(rects.length){onSelection({location:{kind:'pdf',page,rects},text:text.slice(0,4000)});chosen.removeAllRanges()}
  }
  return <div className="pdf-sheet-wrapper">{error?<div className="reader-message" role="alert">{error}</div>:<div className="pdf-sheet" ref={shell} style={dimensions?{width:dimensions.width,height:dimensions.height}:undefined}>
    <canvas ref={canvasRef} className="pdf-page" aria-label={'Página '+page}/>
    <div className="pdf-highlights" aria-hidden="true">{annotations.flatMap(mark=>mark.location.kind==='pdf'&&mark.location.page===page&&mark.kind!=='bookmark'?(mark.location.rects||[]).map((rect,i)=><i key={mark.id+':'+i} style={{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.width*100+'%',height:rect.height*100+'%',background:highlightColors[mark.color||'yellow']}}/>):[])}</div>
    <div ref={textRef} className="textLayer" onMouseUp={select} onKeyUp={e=>{if(e.shiftKey)select()}}/>
    {rendering&&<div className="pdf-rendering" role="status">Cargando página…</div>}
  </div>}</div>
}
async function searchPdf(pdf:PDFDocumentProxy,query:string,signal:AbortSignal):Promise<SearchHit[]>{
  const result:SearchHit[]=[]
  const needle=query.toLocaleLowerCase()
  for(let page=1;page<=pdf.numPages&&!signal.aborted&&result.length<200;page++){
    const content=await(await pdf.getPage(page)).getTextContent()
    const text=content.items.map(item=>'str' in item?item.str:'').join(' ').replace(/\s+/g,' ')
    const normalized=text.toLocaleLowerCase()
    let index=normalized.indexOf(needle)
    while(index>=0&&result.length<200){
      result.push({location:{kind:'pdf',page},label:'Página '+page,text:(index>45?'…':'')+text.slice(Math.max(0,index-45),index+needle.length+55)+(index+needle.length+55<text.length?'…':'')})
      index=normalized.indexOf(needle,index+Math.max(1,needle.length))
    }
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  return result
}
export function PdfReader({book,settings,controls,onPosition,annotations,onSelection,progress,progressVisible,onActivity,onPageInfo,onPages}:Props){
  const viewportRef=useRef<HTMLDivElement>(null)
  const activity=useRef(onActivity);activity.current=onActivity
  const [pdf,setPdf]=useState<PDFDocumentProxy>()
  const initialPage=useRef(book.location?.kind==='pdf'?book.location.page:1)
  const [page,setPage]=useState(initialPage.current)
  const [size,setSize]=useState<Size>({width:720,height:700})
  const [error,setError]=useState('')
  const save=useRef(onPosition);save.current=onPosition
  const spread=settings.spread&&size.width>=580
  const numPages=pdf?.numPages||1
  const pages=spread&&page<numPages?[page,page+1]:[page]
  const readyPages=useRef(new Map<number,number>())
  const motion=useRef<Turn>('layout')
  const [chapters,setChapters]=useState<number[]>([])
  useEffect(()=>{
    if(!pdf)return
    const abort=new AbortController()
    void pdfChapters(pdf,abort.signal).then(result=>{if(!abort.signal.aborted)setChapters(result)}).catch(()=>{})
    return()=>abort.abort()
  },[pdf])
  const [ready,setReady]=useState(0)
  useEffect(()=>{
    const element=viewportRef.current
    if(!element)return
    const observer=new ResizeObserver(()=>setSize({width:Math.max(140,element.clientWidth-48),height:Math.max(140,element.clientHeight-48)}))
    observer.observe(element);return()=>observer.disconnect()
  },[])
  useEffect(()=>{
    const element=viewportRef.current
    if(!element)return
    return attachPageGestures(element,{
      surface:()=>element,
      paper:()=>{
        const sheets=element.querySelectorAll('.pdf-sheet')
        if(!sheets.length)return null
        const first=sheets[0].getBoundingClientRect(),last=sheets[sheets.length-1].getBoundingClientRect()
        return new DOMRect(first.left,first.top,last.right-first.left,Math.max(first.height,last.height))
      },
      activity:()=>activity.current(),
      turn:direction=>controls.current.next(direction)
    })
  },[controls])
  useEffect(()=>{if(pdf)onPageInfo({current:page,total:pdf.numPages,...remainingPages(page,pdf.numPages,chapters)})},[pdf,page,onPageInfo,chapters])
  useEffect(()=>{
    let active=true
    const task=openLocalPdf(book.id)
    task.promise.then(value=>{if(active){setPage(Math.min(value.numPages,initialPage.current));setPdf(value)}}).catch(err=>{if(active)setError(err instanceof Error?err.message:'PDF no compatible o protegido.')})
    return()=>{active=false;void task.destroy().catch(()=>{})}
  },[book.id])
  useEffect(()=>{
    if(!pdf)return
    controls.current={
      next:direction=>{motion.current=direction>0?'next':'back';setPage(value=>Math.min(pdf.numPages,Math.max(1,value+direction*(spread?2:1))))},
      jump:location=>{motion.current='jump';if(location.kind==='pdf')setPage(Math.max(1,Math.min(pdf.numPages,location.page)))},
      search:(query,signal)=>searchPdf(pdf,query,signal)
    }
    return()=>{controls.current={...emptyControls}}
  },[pdf,controls,spread])
  useEffect(()=>{viewportRef.current?.scrollTo({top:0,left:0})},[page])
  const onRendered=(p:number,words:number)=>{
    if(readyPages.current.has(p))return
    readyPages.current.set(p,words)
    setReady(n=>n+1)
  }
  useEffect(()=>{
    if(!pdf)return
    readyPages.current=new Map([...readyPages.current].filter(([p])=>pages.includes(p)))
    if(!pages.every(p=>readyPages.current.has(p))){onPages([]);return}
    onPages(pages.map(String),{turn:motion.current,words:pages.reduce((n,p)=>n+(readyPages.current.get(p)??0),0)})
    motion.current='layout'
    const last=Math.min(numPages,page+(spread?1:0))
    save.current({location:{kind:'pdf',page},progress:Math.round(last/numPages*100),status:last===numPages?'Leído':'En lectura'})
  },[pdf,page,spread,ready,onPages,numPages])
  return <div className="pdf-layout">
    <div ref={viewportRef} className={'pdf-viewport'+(settings.fit==='page'&&settings.pdfScale<=100?' fit-page':'')}>
      {error?<div className="reader-message" role="alert"><h2>No se pudo leer el PDF</h2><p>{error}</p></div>:!pdf?<div className="reader-message" role="status">Cargando PDF…</div>:<div className="pdf-spread">{pages.map(p=><PdfPage key={p} pdf={pdf} page={p} size={{width:(size.width-(pages.length-1)*16)/pages.length,height:size.height}} settings={settings} annotations={annotations} onSelection={onSelection} onRendered={words=>onRendered(p,words)}/>)}</div>}
    </div>
    {pdf&&!error&&<ReaderProgress progress={progress} visible={progressVisible}/>}
  </div>
}
