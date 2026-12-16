import type { Book } from './types'
import { isBookRating } from './types'

// One option per criterion; both directions share the same menu entry.
export const bookSortOptions=[
  {value:'recent',reverse:'recent-asc',label:'Fecha de incorporación'},
  {value:'title-asc',reverse:'title-desc',label:'Título'},
  {value:'author-asc',reverse:'author-desc',label:'Autor'},
  {value:'progress-desc',reverse:'progress-asc',label:'Progreso'},
  {value:'rating-desc',reverse:'rating-asc',label:'Valoración'},
] as const
type SortOption=typeof bookSortOptions[number]
export type BookSort=SortOption['value']|SortOption['reverse']
export function parseBookSort(value:unknown):BookSort{
  const option=bookSortOptions.find(option=>option.value===value||option.reverse===value)
  return option?(option.reverse===value?option.reverse:option.value):'recent'
}
export function getBookSortOption(sort:BookSort):SortOption{
  return bookSortOptions.find(option=>option.value===sort||option.reverse===sort)??bookSortOptions[0]
}
export function reverseBookSort(sort:BookSort):BookSort{
  const option=getBookSortOption(sort)
  return sort===option.value?option.reverse:option.value
}
export function isAscendingBookSort(sort:BookSort):boolean{
  return sort.endsWith('-asc')
}
const collator=new Intl.Collator('es',{sensitivity:'base',numeric:true})
const titleCompare=(a:Book,b:Book)=>collator.compare(a.title,b.title)||collator.compare(a.author,b.author)
const knownAuthor=(author:string)=>!!author.trim()&&collator.compare(author.trim(),'Autor desconocido')!==0

// Pure view ordering: never change the catalog order or any book data.
export function sortBooks(books:readonly Book[],sort:BookSort):Book[]{
  const result=[...books]
  // The catalog already stores newly imported books first.
  if(sort==='recent')return result
  if(sort==='recent-asc')return result.reverse()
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
