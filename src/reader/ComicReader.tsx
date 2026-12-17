import { useEffect, useRef, useState } from 'react'
import type { Book } from '../../electron/types'
import { emptyControls } from './model'
import type { ControlsRef, ReaderSettings, SavePosition, ReaderPageUi } from './model'
import { attachPageGestures } from './pageGestures'
import { ReaderProgress } from './ReaderProgress'

interface Props extends ReaderPageUi {
  book:Book;settings:ReaderSettings;controls:ControlsRef;onPosition:SavePosition
}
type Size={width:number;height:number}
function ComicImage({id,page,size,settings,onReady}:{id:string;page:number;size:Size;settings:ReaderSettings;onReady:(page:number)=>void}){
  const [image,setImage]=useState<{url:string;width:number;height:number}>()
  const [error,setError]=useState('')
  const ready=useRef(onReady);ready.current=onReady
  useEffect(()=>{
    let active=true,url:string|undefined
    setImage(undefined);setError('')
    const load=async()=>{
      try{
        const result=await window.bookshelf!.readComicPage(id,page)
        if(!active)return
        url=URL.createObjectURL(new Blob([result.bytes],{type:result.mime}))
        const img=new Image()
        img.src=url
        await img.decode()
        if(!active)return
        if(!img.naturalWidth||!img.naturalHeight)throw new Error('Imagen no válida')
        setImage({url,width:img.naturalWidth,height:img.naturalHeight})
        ready.current(page)
      }catch(err){if(active)setError(err instanceof Error?err.message:'No se pudo leer la página.')}
    }
    void load()
    return()=>{active=false;if(url)URL.revokeObjectURL(url)}
  },[id,page])
  if(error)return <div className="reader-message comic-page-error" role="alert">Página {page}: {error}</div>
  if(!image)return <div className="reader-message comic-page-loading" role="status">Cargando página {page}…</div>
  const fit=settings.fit==='actual'?1:settings.fit==='width'?size.width/image.width:Math.min(size.width/image.width,size.height/image.height)
  const scale=Math.max(.001,fit*settings.pdfScale/100)
  return <img className="comic-page" src={image.url} alt={'Página '+page} draggable={false} style={{width:Math.max(1,Math.floor(image.width*scale)),height:Math.max(1,Math.floor(image.height*scale))}}/>
}
export function ComicReader({book,settings,controls,onPosition,progress,progressVisible,onActivity,onPageInfo,onPages}:Props){
  const total=book.comicPages||0
  const initial=book.location?.kind==='cbr'?book.location.page:1
  const [page,setPage]=useState(Math.max(1,Math.min(initial,total)))
  const viewport=useRef<HTMLDivElement>(null)
  const [size,setSize]=useState<Size>({width:720,height:700})
  const [loaded,setLoaded]=useState<Set<number>>(()=>new Set())
  const activity=useRef(onActivity);activity.current=onActivity
  const save=useRef(onPosition);save.current=onPosition
  const report=useRef(onPageInfo);report.current=onPageInfo
  const lastSaved=useRef('')
  const spread=settings.spread&&size.width>=580
  const anchor=spread&&page>1&&page%2===1?page-1:page
  const last=spread&&anchor>1?Math.min(anchor+1,total):anchor
  const pages=last>anchor?[anchor,last]:[anchor]
  const order=settings.direction==='rtl'?[...pages].reverse():pages
  const shown=pages.join(':')
  useEffect(()=>{
    const el=viewport.current
    if(!el)return
    const resize=()=>setSize({width:Math.max(1,el.clientWidth-32),height:Math.max(1,el.clientHeight-32)})
    resize()
    const observer=new ResizeObserver(resize);observer.observe(el)
    return()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!viewport.current)return
    const el=viewport.current
    return attachPageGestures(el,{surface:()=>el,paper:()=>{
      const images=[...el.querySelectorAll('.comic-page')].map(img=>img.getBoundingClientRect())
      if(!images.length)return null
      const left=Math.min(...images.map(r=>r.left)),right=Math.max(...images.map(r=>r.right)),top=Math.min(...images.map(r=>r.top)),bottom=Math.max(...images.map(r=>r.bottom))
      return new DOMRect(left,top,right-left,bottom-top)
    },activity:()=>activity.current(),turn:direction=>controls.current.next(direction)})
  },[controls])
  useEffect(()=>{
    controls.current={
      next:physical=>{
        const forward=physical*(settings.direction==='rtl'?-1:1)>0
        if(forward){if(last<total)setPage(last+1)}
        else if(anchor>1)setPage(Math.max(1,anchor-(spread?2:1)))
      },
      jump:location=>{if(location.kind==='cbr'&&Number.isSafeInteger(location.page))setPage(Math.max(1,Math.min(total,location.page)))},
      search:async()=>[]
    }
    return()=>{controls.current={...emptyControls}}
  },[controls,settings.direction,anchor,last,total,spread])
  useEffect(()=>{
    viewport.current?.scrollTo({top:0,left:0})
    if(total)report.current({current:anchor,total})
  },[anchor,total])
  useEffect(()=>{
    if(!total||!pages.every(p=>loaded.has(p))){onPages([]);return}
    onPages(pages.map(String))
    if(lastSaved.current===shown)return
    lastSaved.current=shown
    save.current({location:{kind:'cbr',page:anchor},progress:Math.round(last/total*100),status:last===total?'Leído':'En lectura'})
  },[shown,loaded,total,anchor,last,onPages])
  // Keep the ready set bounded to the current spread; keyed pages revoke their
  // image URLs on unmount. If a former page is revisited, wait for its decode.
  useEffect(()=>setLoaded(prev=>new Set([...prev].filter(p=>pages.includes(p)))),[shown])
  const ready=(p:number)=>setLoaded(prev=>new Set([...prev,p]))
  return <div className="comic-layout">
    <div className={'comic-viewport'+(settings.fit==='page'&&settings.pdfScale<=100?' fit-page':'')} ref={viewport}>
      {!total?<div className="reader-message" role="alert">Este cómic no contiene páginas disponibles.</div>:<div className="comic-spread">{order.map(p=><ComicImage key={p} id={book.id} page={p} size={{width:Math.max(1,(size.width-(pages.length-1)*8)/pages.length),height:size.height}} settings={settings} onReady={ready}/>)}</div>}
    </div>
    {!!total&&<ReaderProgress progress={progress} visible={progressVisible}/>}
  </div>
}
