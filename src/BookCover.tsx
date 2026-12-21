import { useEffect, useState } from 'react'
import type { Book } from '../electron/types'
const colors = ['#647b8d', '#876b91', '#9b7952', '#587b72', '#91494c', '#596c9a']
export function BookCover({book,detail=false}:{book:Book;detail?:boolean}) {
  const [url,setUrl]=useState<string|null>(null)
  useEffect(()=>{
    let active=true
    setUrl(null)
    if(book.coverSource) window.bookshelf?.readCover(book.id).then(result=>{if(active)setUrl(result)}).catch(()=>{})
    return()=>{active=false}
  },[book.id,book.coverSource,book.coverVersion])
  return <div className={(detail?'modal-cover':'book-cover')+(url?' has-image':'')} style={{background:'linear-gradient(145deg, '+colors[book.id.charCodeAt(0)%colors.length]+', #18232b)'}}>
    {url?<img src={url} alt={'Portada de '+book.title}/>:<><div className="cover-shine"/><div className="cover-brand">{(book.sourceFormat??book.format).toUpperCase()}</div><div className="cover-title">{book.title}</div><div className="cover-author">{book.author}</div></>}
  </div>
}
