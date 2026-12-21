import type { Book, Organization } from './types'
import { parseHistory, type ReadingDay } from './readingStats'
import { validNumber,seriesKey } from './series'

export type Organizer = Omit<Organization,'trash'> & {
  trash:{book:Book;removedAt:number;groups:string[];days?:Record<string,ReadingDay>;links:{id:string;source:string}[]}[]
}
export const emptyOrganizer=():Organizer=>({wishes:[],totals:{},trash:[]})
export function parseOrganizer(raw:unknown) {
  if(raw===undefined)return emptyOrganizer()
  const data=raw as Organizer
  const invalid=new Error('Los datos de organización de la biblioteca no son válidos.')
  const id=(s:unknown)=>typeof s==='string'&&/^[a-f0-9-]{36}$/i.test(s)
  if(!data||!Array.isArray(data.trash)||!Array.isArray(data.wishes)||!data.totals||typeof data.totals!=='object'||
     Array.isArray(data.totals)||data.wishes.some(w=>!w||!id(w.id)||typeof w.title!=='string'||!w.title.trim()||
     w.title.length>300||typeof w.author!=='string'||w.author.length>300))throw invalid
  for(const [key,n] of Object.entries(data.totals))if(!key||key!==seriesKey(key)||!validNumber(n))throw invalid
  for(const entry of data.trash){
    if(!entry||!id(entry.book?.id)||!Number.isSafeInteger(entry.removedAt)||!Array.isArray(entry.groups)||
      !entry.groups.every(id)||!Array.isArray(entry.links)||entry.links.some(l=>!l||!id(l.id)||(l.source!==''&&!id(l.source))))throw invalid
    if(entry.days)parseHistory({byBook:{[entry.book.id]:entry.days},goals:{}},[entry.book])
  }
  return data
}
