import type { Book } from './types'

export type Pace = { words:number; wordMs:number; pages:number; pageMs:number }
export type Turn = 'next'|'back'|'jump'|'layout'|'listening'|'close'
export type PageMeasure = { words?:number; turn?:Turn }
export type Remaining = { bookWords?:number; chapterWords?:number; bookPages?:number; chapterPages?:number }
export const noPace = ():Pace => ({words:0,wordMs:0,pages:0,pageMs:0})

export function validPace(value:unknown): value is Pace {
  if (!value || typeof value!=='object') return false
  const p=value as Pace
  return [p.words,p.wordMs,p.pages,p.pageMs].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e14)
    && !!p.pages && !!p.pageMs && !!p.words===!!p.wordMs && p.wordMs<=p.pageMs
}

export function combinePace(a:Pace|undefined,b:Pace):Pace {
  const prior=a??noPace()
  return {words:prior.words+b.words,wordMs:prior.wordMs+b.wordMs,
    pages:prior.pages+b.pages,pageMs:prior.pageMs+b.pageMs}
}

export function countWords(text:string):number {
  return text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[’'‐-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)?.length??0
}

export function adjacent(last:string, first:string) {
  const a=last.split(':').map(Number), b=first.split(':').map(Number)
  if (a.length!==b.length) return false
  if (a.length===1) return b[0]===a[0]+1
  return a[0]===b[0] ? b[1]===a[1]+1 : b[0]===a[0]+1 && b[1]===1
}

// Only the page we actually leave is sampled. Repaints, jumps, a brief look at
// the last page, pauses and time spent decoding the next sheet earn no sample.
export class PaceMeter {
  private view?: {id:string; keys:string[]; ms:number; words:number; ignored:boolean}
  reset(){ this.view=undefined }
  elapsed(id:string,ms:number){ if(this.view?.id===id) this.view.ms+=ms }
  report(id:string, keys:string[], info:PageMeasure={}):Pace|undefined {
    if(info?.turn==='close'){this.reset();return}
    if(!keys.length) return
    const prev=this.view
    const words=typeof info?.words==='number' && Number.isSafeInteger(info.words) && info.words>0 && info.words<=50000 ? info.words : 0
    if(prev?.id===id && keys.join(',')===prev.keys.join(',')){
      if (info?.turn==='listening' || prev.words!==words) prev.ignored=true
      return
    }
    this.view={id,keys,ms:0,words,ignored:info?.turn==='listening'}
    if(prev?.id!==id || prev.ignored || info?.turn!=='next' ||
        !adjacent(prev.keys[prev.keys.length-1],keys[0]) || prev.ms<3000 || prev.ms>=300000) return
    const wpm=prev.words*60000/prev.ms
    if (wpm>1000) return
    const withText=prev.words>=3 && wpm>=10
    return {pages:prev.keys.length,pageMs:prev.ms,words:withText?prev.words:0,wordMs:withText?prev.ms:0}
  }
}

export function paceFor(books:Book[],book:Book) {
  // Word rates can travel across text formats. Page geometry cannot.
  let words=0,wordMs=0,pages=0,pageMs=0
  for(const other of books){
    if (!other.pace) continue
    words+=other.pace.words; wordMs+=other.pace.wordMs
    if(other.format===book.format){pages+=other.pace.pages;pageMs+=other.pace.pageMs}
  }
  const own=book.pace
  return {
    wpm:own?.words?own.words*60000/own.wordMs:wordMs?words*60000/wordMs:0,
    msPerPage:own?.pages?own.pageMs/own.pages:pages?pageMs/pages:0,
    ownWords:!!own?.words, ownPages:!!own?.pages
  }
}
export function estimate(remaining:Remaining,pace:ReturnType<typeof paceFor>){
  const time=(words?:number,pages?:number)=>{
    if(words && pace.wpm) return 60000*words/pace.wpm
    if(pages && pace.msPerPage) return pages*pace.msPerPage
  }
  return {book:time(remaining.bookWords,remaining.bookPages),chapter:time(remaining.chapterWords,remaining.chapterPages)}
}
