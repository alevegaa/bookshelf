import type { Book } from './types'

export type Volume = { name:string; number:number; order?:number }
export const seriesKey = (name:string) => name.normalize('NFD').replace(/\p{M}/gu,'')
  .toLocaleLowerCase('es').replace(/[\s._–—-]+/g,' ').trim()
export const validNumber = (n:unknown):n is number => typeof n==='number' && Number.isInteger(n) && n>=1 && n<=9999
export function validVolume(v:Volume) {
  return v && typeof v.name==='string' && v.name.length<=160 && !!seriesKey(v.name) &&
    validNumber(v.number) && (v.order===undefined || validNumber(v.order))
}

// Prefer explicit series metadata. Keep filenames useful after a title lookup.
export function inferVolume(raw:string):Volume|undefined {
  const title = raw.slice(0,500).replace(/_/g,' ').replace(/^\[[^\]]+\]\s*/,'').trim()
  const explicit = /^(.*?)[\s.·([–—-]+(?:tomo|vol(?:ume|umen)?|libro|book|parte|n[º°o]|v|t|#)\.?\s*#?\s*0*(\d{1,4})(?=$|[\s.)\]–—:-])/i
  const match = title.match(explicit) ?? title.match(/^(.*?)\s*#\s*(\d{1,4})\b/) ??
    title.match(/^(.*?)[\s.[(–—-]+(\d{1,3})(?:[)\]]|$|\s+[-–—:])/)
  if (!match) return
  const name = match[1].replace(/[\s.·([–—:-]+$/,'').trim()
  const number = Number(match[2])
  if (name.length>=2 && name.length<=160 && validNumber(number) && !/^\d+$/.test(name)) return {name,number}
}
export function volumeOf(b:Book) {
  if (b.volume!==undefined) return b.volume ?? undefined
  return b.embeddedVolume ?? inferVolume(b.title) ?? inferVolume(b.originalTitle||'')
}

export function groupSeries(books:Book[], totals:Record<string,number>) {
  const groups = new Map<string,{key:string;name:string;items:{book:Book;volume:Volume}[]}>()
  for (const book of books) {
    const volume=volumeOf(book)
    if (!volume) continue
    const key=seriesKey(volume.name)
    const group=groups.get(key) ?? {key,name:volume.name,items:[]}
    group.items.push({book,volume})
    groups.set(key,group)
  }
  return [...groups.values()].map(group=>{
    group.items.sort(({volume:a},{volume:b})=>(a.order??a.number)-(b.order??b.number)||a.number-b.number)
    const owned=new Set(group.items.map(i=>i.volume.number))
    const total=Object.hasOwn(totals,group.key)?totals[group.key]:0
    const last=Math.max(total,...owned)
    const missing:number[]=[]
    for(let i=1;i<=last;i++) if(!owned.has(i)) missing.push(i)
    return {...group,owned:owned.size,missing,total,last,next:group.items.find(i=>i.book.status!=='Leído')}
  }).sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}))
}
