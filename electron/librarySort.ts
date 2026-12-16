import type { Book } from './types'
import { isBookRating } from './types'

export const bookSortOptions=[
  {value:'recent',label:'Orden: recientes'},
  {value:'title-asc',label:'Título: A–Z'},
  {value:'title-desc',label:'Título: Z–A'},
  {value:'author-asc',label:'Autor: A–Z'},
  {value:'author-desc',label:'Autor: Z–A'},
  {value:'progress-desc',label:'Progreso: mayor primero'},
  {value:'progress-asc',label:'Progreso: menor primero'},
  {value:'rating-desc',label:'Valoración: mayor primero'},
  {value:'rating-asc',label:'Valoración: menor primero'},
] as const
export type BookSort=typeof bookSortOptions[number]['value']
export function parseBookSort(value:unknown):BookSort{
  return bookSortOptions.find(option=>option.value===value)?.value??'recent'
}
const collator=new Intl.Collator('es',{sensitivity:'base',numeric:true})
const titleCompare=(a:Book,b:Book)=>collator.compare(a.title,b.title)||collator.compare(a.author,b.author)
const knownAuthor=(author:string)=>!!author.trim()&&collator.compare(author.trim(),'Autor desconocido')!==0

// Pure view ordering: never change the catalog order or any book data.
export function sortBooks(books:readonly Book[],sort:BookSort):Book[]{
  const result=[...books]
  // The catalog already stores newly imported books first.
  if(sort==='recent')return result
  const direction=sort.endsWith('-desc')?-1:1
  return result.sort((a,b)=>{
    switch(sort){
      case 'title-asc':case 'title-desc':
        return direction*collator.compare(a.title,b.title)||collator.compare(a.author,b.author)
      case 'author-asc':case 'author-desc':{
        const ak=knownAuthor(a.author),bk=knownAuthor(b.author)
        if(ak!==bk)return ak?-1:1
        return (ak&&bk?direction*collator.compare(a.author,b.author):0)||titleCompare(a,b)
      }
      case 'progress-asc':case 'progress-desc':
        return direction*(a.progress-b.progress)||titleCompare(a,b)
      case 'rating-asc':case 'rating-desc':{
        const ar=a.journal?.rating,br=b.journal?.rating
        const ak=isBookRating(ar),bk=isBookRating(br)
        // Missing ratings are not zero-star ratings; leave them last in either direction.
        if(ak!==bk)return ak?-1:1
        return (ak&&bk?direction*(ar-br):0)||titleCompare(a,b)
      }
    }
  })
}
