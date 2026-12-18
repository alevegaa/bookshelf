import type { PDFDocumentProxy } from 'pdfjs-dist'
import { countWords } from '../../electron/pace'

// Offsets belong to the live document. Scaling and switching between single
// and double pages changes the visible CFIs but not these text positions.
const indexed=new WeakMap<Document,ReturnType<typeof indexWords>>()
function indexWords(doc:Document) {
  const starts=new WeakMap<Node,number>()
  let length=0
  const root=doc.querySelector('body')??doc.documentElement
  const iterator=doc.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode:node=>node.nodeType===1 && (node as Element).matches('script,style,noscript,svg,[hidden],[aria-hidden="true"]')?
      NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
  })
  let node:Node|null
  while((node=iterator.nextNode())){
    starts.set(node,length)
    if(node.nodeType===3) length+=countWords(node.nodeValue??'')
  }
  return {length,offset(node:Node,offset=0){
    if(node.nodeType===3) return (starts.get(node)??0)+countWords(node.nodeValue?.slice(0,offset)??'')
    return starts.get(node.childNodes[offset]??node)??0
  }}
}
export function wordIndex(doc:Document) {
  const prior=indexed.get(doc)
  if(prior) return prior
  const index=indexWords(doc)
  indexed.set(doc,index)
  return index
}

export function remainingText(range:Range, anchors:string[], moreWords?:number){
  const doc=range.startContainer.ownerDocument
  if(!doc)return {}
  const index=wordIndex(doc)
  const offset=index.offset(range.startContainer,range.startOffset)
  let end=index.length
  for(const anchor of anchors){
    try{
      const target=doc.getElementById(decodeURIComponent(anchor))
      if(!target) continue
      const next=index.offset(target)
      if(next>offset && next<end) end=next
    }catch{/* malformed table of contents anchor */}
  }
  return {chapterWords:Math.max(0,end-offset),bookWords:moreWords===undefined?undefined:Math.max(0,index.length-offset)+moreWords}
}

export async function pdfChapters(pdf:PDFDocumentProxy, signal:AbortSignal){
  const outline=await pdf.getOutline()
  const starts=new Set<number>()
  const entries=[...(outline??[])]
  // Some producers wrap the entire outline in a single document title.
  if(entries.length===1 && entries[0].items?.length) entries.push(...entries[0].items)
  for(const entry of entries.slice(0,2000)){
    if(signal.aborted)break
    try{
      const dest=typeof entry.dest==='string'?await pdf.getDestination(entry.dest):entry.dest
      if(!dest?.length)continue
      const index=typeof dest[0]==='number'?dest[0]:await pdf.getPageIndex(dest[0])
      if(Number.isInteger(index)&&index>=0&&index<pdf.numPages) starts.add(index+1)
    }catch{/* Skip broken or external destinations. */}
  }
  return [...starts].sort((a,b)=>a-b)
}

export function remainingPages(current:number,total:number,chapters:number[]){
  const bookPages=total-current+1
  const chapterPages=chapters.length && chapters[0]<=current ?
    (chapters.find(start=>start>current)??total+1)-current:undefined
  return {bookPages,chapterPages}
}
