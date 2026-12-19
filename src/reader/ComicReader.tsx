import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Book } from '../../electron/types'
import { stripIndex, stripOffsets } from '../../electron/readerTools'
import { emptyControls } from './model'
import type { ControlsRef, ReaderSettings, SavePosition, ReaderPageUi } from './model'
import { attachPageGestures } from './pageGestures'
import { ReaderProgress } from './ReaderProgress'

interface Props extends ReaderPageUi {
  book:Book;settings:ReaderSettings;controls:ControlsRef;onPosition:SavePosition
}
type Size={width:number;height:number}
function ComicImage({id,page,size,settings,onReady,onVisible}:{id:string;page:number;size:Size;settings:ReaderSettings;onReady:(page:number,ratio:number)=>void;onVisible?:(page:number)=>void}){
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
        ready.current(page,img.naturalHeight/img.naturalWidth)
      }catch(err){if(active)setError(err instanceof Error?err.message:'No se pudo leer la página.')}
    }
    void load()
    return()=>{active=false;if(url)URL.revokeObjectURL(url)}
  },[id,page])
  useEffect(() => {
    if (image && onVisible) onVisible(page)
  }, [image, onVisible, page])
  if(error)return <div className="reader-message comic-page-error" role="alert">Página {page}: {error}</div>
  if(!image)return <div className="reader-message comic-page-loading" role="status">Cargando página {page}…</div>
  if (settings.continuous) return <img className="comic-page" src={image.url} alt={'Página '+page} draggable={false}/>
  const fit=settings.fit==='actual'?1:settings.fit==='width'?size.width/image.width:Math.min(size.width/image.width,size.height/image.height)
  const scale=Math.max(.001,fit*settings.pdfScale/100)
  return <img className="comic-page" src={image.url} alt={'Página '+page} draggable={false} style={{width:Math.max(1,Math.floor(image.width*scale)),height:Math.max(1,Math.floor(image.height*scale))}}/>
}
export function ComicReader(props: Props) {
  return props.settings.continuous && props.book.comicPages
    ? <VerticalComicReader {...props}/> : <PagedComicReader {...props}/>
}

function PagedComicReader({book,settings,controls,onPosition,progress,progressVisible,onActivity,onPageInfo,onPages}:Props){
  const total=book.comicPages||0
  const kind=book.format==='cbz'?'cbz':'cbr'
  const initial=book.location?.kind===kind?book.location.page:1
  const [page,setPage]=useState(Math.max(1,Math.min(initial,total)))
  const viewport=useRef<HTMLDivElement>(null)
  const [size,setSize]=useState<Size>({width:720,height:700})
  const [loaded,setLoaded]=useState<Set<number>>(()=>new Set())
  const activity=useRef(onActivity);activity.current=onActivity
  const save=useRef(onPosition);save.current=onPosition
  const report=useRef(onPageInfo);report.current=onPageInfo
  const lastSaved=useRef('')
  const motion=useRef<'next'|'back'|'layout'>('layout')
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
        if(forward){if(last<total){motion.current='next';setPage(last+1)}}
        else if(anchor>1){motion.current='back';setPage(Math.max(1,anchor-(spread?2:1)))}
      },
      jump:location=>{if(location.kind===kind&&Number.isSafeInteger(location.page))setPage(Math.max(1,Math.min(total,location.page)))},
      search:async()=>[]
    }
    return()=>{controls.current={...emptyControls}}
  },[controls,settings.direction,anchor,last,total,spread])
  useEffect(()=>{
    viewport.current?.scrollTo({top:0,left:0})
    if(total)report.current({current:anchor,total,bookPages:total-anchor+1})
  },[anchor,total])
  useEffect(()=>{
    if(!total||!pages.every(p=>loaded.has(p))){onPages([]);return}
    onPages(pages.map(String),{turn:motion.current})
    motion.current='layout'
    if(lastSaved.current===shown)return
    lastSaved.current=shown
    save.current({location:{kind,page:anchor},progress:Math.round(last/total*100),status:last===total?'Leído':'En lectura'})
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

function VerticalComicReader({book, settings, controls, onPosition, onPageInfo, onPages, progress, progressVisible, onActivity}: Props) {
  const total = book.comicPages!
  const kind = book.format === 'cbz' ? 'cbz' : 'cbr'
  const initial = book.location?.kind === kind ? book.location.page : 1
  const [anchor, setAnchor] = useState({index: Math.max(0, Math.min(total, initial) - 1), fraction: 0})
  const [size, setSize] = useState<Size>({width:720, height:700})
  const [ratios, setRatios] = useState(new Map<number, number>())
  const [decodedPage, setDecodedPage] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const save = useRef(onPosition)
  save.current = onPosition
  const width = Math.round(Math.max(100, Math.min(size.width - 24, 860)) * settings.pdfScale / 100)
  const starts = useMemo(() => stripOffsets(total, width, size.height, ratios), [total, width, size.height, ratios])
  const first = anchor.index
  const rowHeight = starts[first + 1] - starts[first]
  const top = starts[first] + anchor.fraction * rowHeight
  const current = stripIndex(starts, top + Math.min(size.height / 4, rowHeight / 2)) + 1
  const from = Math.max(0, first - 1)
  const to = Math.min(total - 1, stripIndex(starts, top + size.height) + 1)
  const height = Math.max(starts[total], starts[total - 1] + size.height)

  useLayoutEffect(() => {
    const el = viewport.current!
    const resize = () => setSize({width: el.clientWidth, height: el.clientHeight})
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Keep the same point in the top page when an earlier image decodes or the
  // window changes size. A normal wheel event must never reset momentum.
  useLayoutEffect(() => {
    const el = viewport.current!
    if (Math.abs(el.scrollTop - top) > 0.5) el.scrollTop = top
  }, [top])
  const scroll = () => {
    const y = viewport.current!.scrollTop
    const index = stripIndex(starts, y)
    setAnchor({index, fraction: (y - starts[index]) / (starts[index + 1] - starts[index])})
    onActivity()
  }
  const measure = (page: number, ratio: number) => {
    setRatios(prev => prev.get(page - 1) === ratio ? prev : new Map(prev).set(page - 1, ratio))
  }
  useEffect(() => {
    const jump = (page: number) => {
      if (Number.isSafeInteger(page)) setAnchor({index: Math.max(0, Math.min(total, page) - 1), fraction: 0})
    }
    controls.current = {
      ...emptyControls,
      jump: location => { if (location.kind === kind) jump(location.page) },
      next: direction => jump(current + direction),
      scroll: key => {
        if (key === 'Home') return jump(1)
        if (key === 'End') return jump(total)
        const distance = key.startsWith('Page') ? size.height * .85 : 72
        viewport.current?.scrollBy(0, key.endsWith('Up') ? -distance : distance)
      }
    }
    return () => { controls.current = {...emptyControls} }
  }, [controls, current, total, size.height])

  useEffect(() => {
    onPageInfo({current,total,bookPages:total-current+1})
    if (current !== decodedPage) { onPages([]); return }
    onPages([String(current)],{turn:'next'})
    save.current({location:{kind, page:current}, progress:Math.round(current / total * 100),
      status:current === total ? 'Leído' : 'En lectura'})
  }, [current, decodedPage, total, onPageInfo, onPages])

  return <div className="comic-layout">
    <div className="comic-viewport comic-vertical" ref={viewport} onScroll={scroll} onPointerMove={onActivity}
      tabIndex={0} role="region" aria-label="Lectura vertical continua">
      <div className="comic-strip" style={{width, height}}>
        {Array.from({length:to - from + 1}, (_, offset) => {
          const index = offset + from
          const page = index + 1
          return <div key={page} className="strip-sheet" style={{top:starts[index], height:starts[index + 1] - starts[index] - 6}}>
            <ComicImage id={book.id} page={page} size={size} settings={settings} onReady={measure}
              onVisible={current === page ? setDecodedPage : undefined}/>
          </div>
        })}
      </div>
    </div>
    <ReaderProgress progress={progress} visible={progressVisible}/>
  </div>
}
