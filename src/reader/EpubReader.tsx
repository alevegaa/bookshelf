import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ePub, { EpubCFI } from 'epubjs'
import type { Rendition, Location as EpubLocation, NavItem, Contents } from 'epubjs'
import type { Annotation, Book } from '../../electron/types'
import { emptyControls, highlightColors } from './model'
import { countWords, type Turn } from '../../electron/pace'
import { wordIndex, remainingText } from './chapter'
import { attachPageGestures } from './pageGestures'
import { ReaderProgress } from './ReaderProgress'
import type { ControlsRef, ReaderSettings, SavePosition, SearchHit, TextSelection, Theme, ReaderPageUi } from './model'

interface Props extends ReaderPageUi {
  book:Book;data:ArrayBuffer;settings:ReaderSettings;tocOpen:boolean;controls:ControlsRef;onPosition:SavePosition
  annotations:Annotation[];onSelection:(selection:TextSelection)=>void;onEscape:()=>void;onFocus:(fullscreen:boolean)=>void
}
const palette:Record<Theme,{background:string;color:string}>={light:{background:'#ffffff',color:'#20262c'},sepia:{background:'#f5ead5',color:'#372c20'},dark:{background:'#20252d',color:'#e5e2dc'}}
const fonts={original:'',serif:'Georgia, "Times New Roman", serif',sans:'Segoe UI, Arial, sans-serif',mono:'Consolas, monospace'}
const flatten=(items:NavItem[],depth=0):{href:string;label:string;depth:number}[]=>items.flatMap(item=>[{href:item.href,label:item.label.trim()||'Capítulo',depth},...flatten(item.subitems||[],depth+1)])
const pathPart=(href:string)=>{try{return decodeURIComponent(href.split('#')[0]).replace(/^\.\//,'')}catch{return href.split('#')[0]}}
// A single replaceable stylesheet avoids the conflicting <style> elements
// injected by successive epub.js themes. Apply it both to newly loaded
// documents and immediately to all visible pages.
function applyStyle(contents:Contents,settings:ReaderSettings){
  const doc=contents.document
  const colors=palette[settings.theme]
  let node=doc.getElementById('bookshelf-reader-style')
  if(!node||node.localName!=='style'){
    node=doc.createElementNS('http://www.w3.org/1999/xhtml','style')
    node.id='bookshelf-reader-style'
    doc.head?.appendChild(node)
  }
  const css=`
    ${Object.entries(highlightColors).map(([name, color]) =>
      '::highlight(bookshelf-' + name + ') { background-color: ' + color + '77; }').join('\n')}
    html, html body {background-color:${colors.background} !important;color:${colors.color} !important;}
    html body :is(p,h1,h2,h3,h4,h5,h6,li,span,blockquote,div,td,th,pre,dl,dt,dd,em,strong,small) {color:${colors.color} !important;}
    html body {font-size:${settings.epubScale}% !important;}
    html body, html body :is(p,li,blockquote) {line-height:${settings.lineHeight} !important;}
    ${fonts[settings.font]?'html body, html body :is(p,h1,h2,h3,h4,h5,h6,li,span,blockquote,div,td,th,pre) {font-family:'+fonts[settings.font]+' !important;}':''}
  `
  if(node.textContent!==css)node.textContent=css
  // Override an inline body background too (some EPUBs declare !important).
  // Do not touch column geometry or publisher background images.
  for(const element of [doc.documentElement,doc.body]){
    if(!element)continue
    for(const [property,value] of [['background-color',colors.background],['color',colors.color]]){
      const style=element.style
      style.setProperty(property,value,'important')
    }
  }
}
// Paint live ranges in the iframe. Their positions track reflow, font loads
// and panel resizing without changing the DOM that persisted CFIs reference.
function applyMarks(contents: Contents, marks: Annotation[]) {
  const view = contents.document?.defaultView
  if (!view) return
  const colors = new Map<string, Highlight>()
  for (const mark of marks) {
    if (mark.location.kind !== 'epub' || mark.kind === 'bookmark' || !mark.text) continue
    const {cfi} = mark.location
    if (!cfi.startsWith('epubcfi(' + contents.cfiBase + '!')) continue
    try {
      const color = mark.color || 'yellow'
      const group = colors.get(color) ?? new view.Highlight()
      group.add(contents.range(cfi))
      colors.set(color, group)
    } catch { /* An old CFI may no longer resolve in this edition. */ }
  }
  for (const name of Object.keys(highlightColors)) {
    const group = colors.get(name)
    if (group) view.CSS.highlights.set('bookshelf-' + name, group)
    else view.CSS.highlights.delete('bookshelf-' + name)
  }
}

// Use the CFIs that epub.js has actually paginated, rather than restarting
// a whole chapter each time the reader advances to the next screen.
function pageText(rendition: Rendition, location: EpubLocation) {
  const start = rendition.getRange(location.start.cfi)
  const end = rendition.getRange(location.end.cfi)
  if (!start || !end) return ''
  const range = start.cloneRange()
  const doc = start.startContainer.ownerDocument
  if (doc && doc === end.endContainer.ownerDocument) {
    if (location.start.displayed.page === 1 && location.end.displayed.page === location.end.displayed.total) {
      range.selectNodeContents(doc.body)
    } else range.setEnd(end.endContainer, end.endOffset)
    return readableText(range)
  }
  const last = end.cloneRange()
  const other = end.endContainer.ownerDocument
  if (!doc || !other) return ''
  range.setEnd(doc.body, doc.body.childNodes.length)
  last.setStart(other.body, 0)
  return readableText(range) + ' ' + readableText(last)
}

function readableText(range: Range) {
  const fragment = range.cloneContents()
  fragment.querySelectorAll('script,style,noscript,svg,[hidden],[aria-hidden="true"]').forEach(node => node.remove())
  fragment.querySelectorAll('p,br,li,h1,h2,h3,h4,h5,h6,div,blockquote,tr').forEach(node => node.after(' '))
  return fragment.textContent?.trim() ?? ''
}

async function searchEpub(data:ArrayBuffer,query:string,signal:AbortSignal):Promise<SearchHit[]>{
  const publication=ePub({replacements:'blobUrl'})
  const result:SearchHit[]=[]
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    await Promise.race([publication.open(data,'binary').then(()=>publication.opened),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('No se pudo preparar la búsqueda.')),20000)})])
    const count=(publication.spine.last()?.index??-1)+1
    for(let i=0;i<count&&!signal.aborted&&result.length<200;i++){
      const section=publication.spine.get(i)
      if(!section)continue
      try{
        await section.load(publication.load.bind(publication))
        const hits=section.find(query) as unknown as {cfi:string;excerpt:string}[]
        for(const hit of hits){if(result.length>=200)break;result.push({location:{kind:'epub',cfi:hit.cfi},text:hit.excerpt,label:'Capítulo '+(i+1)})}
      }catch{/* skip unreadable section */}finally{section.unload()}
      await new Promise(resolve=>setTimeout(resolve,0))
    }
    return result
  }finally{if(timer)clearTimeout(timer);try{publication.destroy()}catch{/* unreadable archive */}}
}
export function EpubReader({book,data,settings,tocOpen,controls,onPosition,annotations,onSelection,onEscape,onFocus,progress,progressVisible,onActivity,onPageInfo,onPages}:Props){
  const host=useRef<HTMLDivElement>(null)
  const surface=useRef<HTMLDivElement>(null)
  const activity=useRef(onActivity);activity.current=onActivity
  const pageInfo=useRef(onPageInfo);pageInfo.current=onPageInfo
  const renditionRef=useRef<Rendition|null>(null)
  const prefs=useRef(settings);prefs.current=settings
  const save=useRef(onPosition);save.current=onPosition
  const selection=useRef(onSelection);selection.current=onSelection
  const focus=useRef(onFocus);focus.current=onFocus
  const escape=useRef(onEscape);escape.current=onEscape
  const marksRef=useRef(annotations);marksRef.current=annotations
  const initialLocation=useRef(book.location?.kind==='epub'?book.location.cfi:undefined)
  const latestRef=useRef<EpubLocation>()
  const [items,setItems]=useState<ReturnType<typeof flatten>>([])
  const itemsRef=useRef(items);itemsRef.current=items
  const [activeIndex,setActiveIndex]=useState(-1)
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  const busy=useRef(false)
  const layoutPrefs=useRef<ReaderSettings>()
  const layoutAnchor=useRef<string>()
  const reflowTimer=useRef<ReturnType<typeof setTimeout>>()
  const cancelReflow=()=>{clearTimeout(reflowTimer.current);reflowTimer.current=undefined;layoutAnchor.current=undefined}

  const updateIndex=(location:EpubLocation)=>{
    if(!location?.start?.href)return
    const entries=itemsRef.current
    const matches=entries.map((item,index)=>({item,index})).filter(({item})=>pathPart(item.href)===pathPart(location.start.href))
    if(!matches.length){setActiveIndex(-1);return}
    const rendition=renditionRef.current
    const views=rendition?rendition.getContents() as unknown as Contents[]:[]
    const contents=Array.isArray(views)?views.find(c=>c.cfiBase&&location.start.cfi.includes(c.cfiBase)):undefined
    const comparator=new EpubCFI()
    let active=matches.find(({item})=>!item.href.includes('#'))?.index??matches[0].index
    for(const {item,index} of matches){
      const fragment=item.href.split('#')[1]
      if(!fragment||!contents)continue
      try{
        const element=contents.document.getElementById(decodeURIComponent(fragment))
        if(element&&comparator.compare(contents.cfiFromNode(element),location.start.cfi)<=0)active=index
      }catch{/* malformed anchor */}
    }
    setActiveIndex(active)
  }
  useEffect(()=>{
    const element=host.current
    if(!element)return
    let disposed=false
    const publication=ePub({replacements:'blobUrl'})
    let rendition:Rendition|undefined
    let timer:ReturnType<typeof setTimeout>|undefined
    let totalChapters=1,locationsReady=false
    const wordCounts=new Map<number,number>()
    let motion:Turn='layout'
    const fail=(err:unknown)=>{
      if(disposed)return
      onPages([])
      setError(err instanceof Error?err.message:'El EPUB está dañado o no es compatible.')
    }
    const progress=(location:EpubLocation)=>{
      if(disposed||!location?.start?.cfi)return
      latestRef.current=location
      const start=location.start
      let fraction=locationsReady?publication.locations.percentageFromCfi(start.cfi):(start.index+(Math.max(1,start.displayed?.page||1)-1)/Math.max(1,start.displayed?.total||1))/totalChapters
      let words=0, remaining={}
      if(rendition){
        try {
          words=countWords(pageText(rendition,location))
          const range=rendition.getRange(start.cfi)
          if(range){
            const anchors=itemsRef.current.filter(item=>item.href.includes('#') && pathPart(item.href)===pathPart(start.href)).map(item=>item.href.split('#')[1])
            let more=0,bookLength=0
            if(locationsReady)for(const [index,count] of wordCounts){
              if(index>start.index)more+=count
              bookLength+=count
            }
            const left=remainingText(range,anchors,locationsReady?more:undefined)
            // Percentages from coarse EPUB locations jump straight to 99% in
            // short books. Use the same word offsets as the remaining time.
            if(bookLength && left.bookWords!==undefined && wordCounts.has(start.index))
              fraction=1-left.bookWords/bookLength
            remaining=left
          }
        } catch { /* A fixed-layout or image EPUB may have no text range. */ }
      }
      const percent=location.atEnd?100:Math.min(99,Math.max(0,Math.round((Number.isFinite(fraction)?fraction:0)*100)))
      const current=start.displayed?.page||1,total=start.displayed?.total||1
      const bookPages=locationsReady && ![...wordCounts.values()].some(Boolean) ? totalChapters-start.index : undefined
      pageInfo.current({current,total,chapter:true,chapterPages:total-current+1,bookPages,...remaining})
      updateIndex(location)
      // EPUB pages are relative to the spine item and the current layout.
      const first=start.index+':'+(start.displayed?.page||1)
      const end=location.end
      const last=end?.displayed?.page ? end.index+':'+end.displayed.page : first
      onPages(first===last?[first]:[first,last],{words,turn:motion})
      motion='layout'
      save.current({location:{kind:'epub',cfi:start.cfi},progress:percent,status:percent===100?'Leído':'En lectura'})
    }
    const turn=async(direction:-1|1)=>{if(!rendition||disposed||busy.current)return;cancelReflow();busy.current=true;motion=direction===1?'next':'back';try{await(direction===-1?rendition.prev():rendition.next())}catch(err){fail(err)}finally{busy.current=false}}
    const go=async(target:string)=>{if(!rendition||disposed||busy.current)return;cancelReflow();busy.current=true;motion='jump';try{await rendition.display(target)}catch(err){fail(err)}finally{busy.current=false}}
    const gestures={surface:()=>surface.current,paper:()=>host.current?.getBoundingClientRect()||null,activity:()=>activity.current(),turn:(direction:-1|1)=>void turn(direction)}
    const detach=surface.current?attachPageGestures(surface.current,gestures):()=>{}
    controls.current={
      pageKey: () => latestRef.current?.start.cfi,
      readPage: () => {
        const location = latestRef.current
        if (!rendition || !location?.end?.cfi || busy.current) return
        try {
          return {key:location.start.cfi, text:pageText(rendition,location), atEnd:!!location.atEnd}
        } catch { return }
      },
      next:direction=>void turn(direction),jump:location=>{if(location.kind==='epub')void go(location.cfi)},search:(query,signal)=>searchEpub(data,query,signal)}
    const resize=new ResizeObserver(()=>{if(rendition&&latestRef.current&&!busy.current&&element.clientWidth>0&&element.clientHeight>0)rendition.resize(element.clientWidth,element.clientHeight)})
    resize.observe(element)
    async function open(){
      try{
        await Promise.race([publication.open(data,'binary').then(()=>publication.opened),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('El EPUB no pudo cargarse. Comprueba que sea un archivo válido y sin DRM.')),20000)})])
        if(timer)clearTimeout(timer)
        if(disposed)return
        totalChapters=Math.max(1,(publication.spine.last()?.index??0)+1)
        publication.spine.hooks.content.register((doc:Document,section:{index:number;linear:boolean})=>{
          if(section.linear && !wordCounts.has(section.index)) wordCounts.set(section.index,wordIndex(doc).length)
          doc.querySelectorAll('script, iframe, frame, object, embed, form, meta[http-equiv="refresh"]').forEach(node=>node.remove())
          const head=doc.querySelector('head')
          if(head){const meta=doc.createElementNS('http://www.w3.org/1999/xhtml','meta');meta.setAttribute('http-equiv','Content-Security-Policy');meta.setAttribute('content',"default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; media-src blob: data:");head.insertBefore(meta,head.firstChild)}
        })
        rendition=publication.renderTo(element!,{width:element!.clientWidth,height:element!.clientHeight,spread:prefs.current.spread?'always':'none',minSpreadWidth:600,flow:'paginated',allowScriptedContent:false})
        renditionRef.current=rendition
        layoutPrefs.current=prefs.current
        rendition.hooks.content.register((contents:Contents)=>{
          applyStyle(contents,prefs.current)
          applyMarks(contents,marksRef.current)
          attachPageGestures(contents.document,{...gestures,frame:()=>contents.window.frameElement})
          contents.document.addEventListener('keydown',(event:KeyboardEvent)=>{
            if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();void turn(event.key==='ArrowLeft'?-1:1)}
            if(event.key==='F11'||(!event.ctrlKey&&!event.altKey&&!event.metaKey&&event.key.toLowerCase()==='f')){
              event.preventDefault()
              if (!event.repeat) focus.current(event.key==='F11')
            }
            if(event.key==='Escape'){event.preventDefault();escape.current()}
          })
        })
        rendition.on('selected',(cfi:string,contents:Contents)=>{
          const selected=contents.window.getSelection()
          const selectedText=selected?.toString().trim()
          if(selectedText){selection.current({location:{kind:'epub',cfi},text:selectedText.slice(0,4000)});selected?.removeAllRanges()}
        })
        rendition.on('relocated',progress);rendition.on('displayError',fail)
        try{await rendition.display(initialLocation.current)}catch(err){if(!initialLocation.current)throw err;await rendition.display()}
        if(disposed)return
        setReady(true)
        publication.loaded.navigation.then(nav=>{if(!disposed){const entries=flatten(nav.toc||[]);itemsRef.current=entries;setItems(entries);if(latestRef.current)updateIndex(latestRef.current)}}).catch(()=>{})
        publication.locations.generate(1600).then(()=>{if(!disposed){locationsReady=true;if(latestRef.current)progress(latestRef.current)}}).catch(()=>{})
      }catch(err){fail(err)}
    }
    void open()
    return()=>{disposed=true;detach();cancelReflow();if(timer)clearTimeout(timer);resize.disconnect();controls.current={...emptyControls};renditionRef.current=null;latestRef.current=undefined;try{publication.destroy()}catch{/* incomplete archive */}element.replaceChildren()}
  },[data,controls,onPages])
  useLayoutEffect(()=>{
    const rendition=renditionRef.current
    if(!rendition||!ready)return
    const views=rendition.getContents() as unknown as Contents[]
    if(Array.isArray(views))views.forEach(c=>applyStyle(c,settings))
  },[settings.theme,settings.font,settings.epubScale,settings.lineHeight,ready])
  // A color/texture change never changes pagination. Only typography or
  // spread changes need a deferred relocation to the current text position.
  useEffect(()=>{
    const rendition=renditionRef.current
    if(!rendition||!ready)return
    const previous=layoutPrefs.current
    layoutPrefs.current=settings
    if(!previous)return
    const spreadChanged=previous.spread!==settings.spread
    const typographyChanged=previous.font!==settings.font||previous.epubScale!==settings.epubScale||previous.lineHeight!==settings.lineHeight
    if(!spreadChanged&&!typographyChanged)return
    if(!layoutAnchor.current)layoutAnchor.current=latestRef.current?.start.cfi
    if(spreadChanged)rendition.spread(settings.spread?'always':'none',600)
    clearTimeout(reflowTimer.current)
    reflowTimer.current=setTimeout(()=>{
      const target=layoutAnchor.current
      cancelReflow()
      if(target&&!busy.current&&renditionRef.current===rendition){
        busy.current=true
        void rendition.display(target).catch(()=>{}).finally(()=>{busy.current=false})
      }
    },220)
  },[settings.font,settings.epubScale,settings.lineHeight,settings.spread,ready])
  useEffect(() => {
    if (!ready || !renditionRef.current) return
    const views = renditionRef.current.getContents() as unknown as Contents[]
    if (Array.isArray(views)) views.forEach(view => applyMarks(view, annotations))
  }, [annotations, ready])
  const goto=(href:string)=>{
    const rendition=renditionRef.current
    if(!rendition||busy.current)return
    cancelReflow();busy.current=true
    void rendition.display(href).catch(()=>setError('No se pudo abrir el capítulo.')).finally(()=>{busy.current=false})
  }
  return <div className="epub-layout">
    {tocOpen&&<aside className="reader-toc"><h3>Índice</h3>{items.length?items.map((item,index)=><button key={index} className={index===activeIndex?'current':''} aria-current={index===activeIndex?'location':undefined} style={{paddingLeft:12+Math.min(item.depth,5)*12}} onClick={()=>goto(item.href)}>{item.label}</button>):<p>No hay índice disponible.</p>}</aside>}
    <div ref={surface} className="epub-surface" style={{padding:settings.margin+'px'}}>
      {error&&<div className="reader-message reader-overlay" role="alert"><h2>No se pudo leer el EPUB</h2><p>{error}</p></div>}
      {!error&&!ready&&<div className="reader-message reader-overlay" role="status">Preparando el EPUB…</div>}
      <div className="epub-page" ref={host} aria-label="Contenido del libro" style={{maxWidth:settings.spread?settings.pageWidth*1.6:settings.pageWidth}}/>
      {ready&&!error&&<ReaderProgress progress={progress} visible={progressVisible}/>}
    </div>
  </div>
}
