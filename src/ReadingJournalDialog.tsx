import { useEffect, useRef, useState } from 'react'
import { Star, Quote, Plus, Trash2, ThumbsUp, ThumbsDown, Minus, Save, X } from 'lucide-react'
import type { Book, BookQuote, ReadingJournal } from '../electron/types'
import { emptyJournal, journalLimits, formatBookRating } from '../electron/types'
import { BookCover } from './BookCover'

interface Props {
  book:Book
  close:()=>void
  save:(journal:ReadingJournal)=>Promise<void>
}
const ratingText=(rating:number)=>rating===0?'Sin valorar':formatBookRating(rating)+' de 5 estrellas'

export function ReadingJournalDialog({book,close,save}:Props){
  const [draft,setDraft]=useState<ReadingJournal>(()=>book.journal??emptyJournal())
  const [hoverRating,setHoverRating]=useState<number>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [focusQuote,setFocusQuote]=useState<string>()
  const newQuoteRef=useRef<HTMLTextAreaElement>(null)
  const dialogRef=useRef<HTMLFormElement>(null)
  const closeRef=useRef<HTMLButtonElement>(null)
  const original=useRef(book.journal??emptyJournal())
  const dirty=JSON.stringify(draft)!==JSON.stringify(original.current)
  const requestClose=()=>{
    if(!busy&&(!dirty||window.confirm('¿Salir de la ficha sin guardar los cambios?')))close()
  }
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null
    closeRef.current?.focus()
    return()=>previous?.focus()
  },[])
  useEffect(()=>{if(focusQuote){newQuoteRef.current?.focus();newQuoteRef.current?.scrollIntoView({block:'nearest'});setFocusQuote(undefined)}},[focusQuote])
  const change=(patch:Partial<ReadingJournal>)=>{setDraft(previous=>({...previous,...patch}));setError('')}
  const add=()=>{
    if(draft.quotes.length>=journalLimits.quotes)return
    const id=crypto.randomUUID()
    change({quotes:[...draft.quotes,{id,text:'',reference:''}]})
    setFocusQuote(id)
  }
  const updateQuote=(id:string,patch:Partial<Pick<BookQuote,'text'|'reference'>>)=>change({quotes:draft.quotes.map(item=>item.id===id?{...item,...patch}:item)})
  const removeQuote=(id:string)=>change({quotes:draft.quotes.filter(item=>item.id!==id)})
  const submit=async()=>{
    if(busy)return
    if(draft.quotes.some(q=>!q.text.trim()&&q.reference.trim())){setError('Añade el texto de la frase o elimina la referencia vacía.');return}
    const journal={...draft,review:draft.review.trim(),quotes:draft.quotes.filter(q=>q.text.trim()).map(q=>({...q,text:q.text.trim(),reference:q.reference.trim()}))}
    setBusy(true);setError('')
    try{await save(journal);close()}catch(err){setError(err instanceof Error?err.message:'No se pudo guardar la ficha.');setBusy(false)}
  }
  const shown=hoverRating??draft.rating??0
  return <div className="modal-backdrop" onClick={()=>requestClose()}>
    <form className="journal-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="journal-title" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();void submit()}} onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();requestClose()}
      if(e.key==='Tab'){
        const items=[...dialogRef.current!.querySelectorAll<HTMLElement>('button:not(:disabled),textarea:not(:disabled),input:not(:disabled)')].filter(el=>el.tabIndex>=0&&el.getClientRects().length)
        const first=items[0],last=items[items.length-1]
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
        if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
      }
    }}>
      <header className="journal-header">
        <div className="journal-cover"><BookCover book={book} detail/></div>
        <div className="journal-heading"><h2 id="journal-title">Valoración y reseña</h2><strong title={book.title}>{book.title}</strong><span>{book.author} · {(book.sourceFormat??book.format).toUpperCase()}</span></div>
        <button ref={closeRef} type="button" className="journal-close" aria-label="Cerrar ficha" disabled={busy} onClick={requestClose}><X size={20}/></button>
      </header>
      <div className="journal-body">
        <section className="journal-opinion" aria-label="Mi opinión">
          <div className="journal-section">
            <h3>Mi valoración</h3>
            <div className="journal-rating" role="radiogroup" aria-label="Valoración de 0,5 a 5 estrellas" onPointerLeave={()=>setHoverRating(undefined)}>
              {[1,2,3,4,5].map(n=>{
                const fill=Math.max(0,Math.min(1,shown-(n-1)))
                return <div className="journal-star" key={n}>
                  <span className="journal-star-art" aria-hidden="true"><Star size={30}/><span className="journal-star-fill" style={{width:fill*100+'%'}}><Star size={30} fill="currentColor"/></span></span>
                  {[n-.5,n].map(value=><label key={value} className="journal-star-half" onPointerEnter={event=>{if(event.pointerType==='mouse')setHoverRating(value)}} title={ratingText(value)}><input type="radio" name="journal-rating" aria-label={ratingText(value)} checked={draft.rating===value} disabled={busy} onChange={()=>{setHoverRating(undefined);change({rating:value})}}/></label>)}
                </div>
              })}
            </div>
            <div className="journal-rating-label"><span>{ratingText(shown)}</span>{draft.rating!==null&&<button type="button" className="journal-text-btn" disabled={busy} onClick={()=>{setHoverRating(undefined);change({rating:null})}}>Quitar valoración</button>}</div>
          </div>
          <div className="journal-section">
            <h3>¿Lo recomendarías?</h3>
            <div className="journal-recommendation" role="group" aria-label="Recomendación">
              {([{label:'Sí',value:true,Icon:ThumbsUp},{label:'No',value:false,Icon:ThumbsDown},{label:'Sin decidir',value:null,Icon:Minus}] as const).map(({label,value,Icon})=><button type="button" key={label} aria-pressed={draft.recommended===value} className={'journal-choice'+(draft.recommended===value?' chosen':'')} onClick={()=>change({recommended:value})} disabled={busy}><Icon size={16}/> {label}</button>)}
            </div>
          </div>
          <div className="journal-section journal-review-section">
            <label htmlFor="journal-review">Mi reseña</label>
            <textarea id="journal-review" className="journal-input journal-review" placeholder="¿Qué te ha parecido el libro?" value={draft.review} maxLength={journalLimits.review} disabled={busy} onChange={e=>change({review:e.target.value})}/>
          </div>
        </section>
        <section className="journal-quotes" aria-label="Frases favoritas">
          <div className="journal-quotes-heading"><h3><Quote size={17}/> Frases favoritas <span>{draft.quotes.length}</span></h3><button className="tool-btn" type="button" disabled={busy||draft.quotes.length>=journalLimits.quotes} onClick={add}><Plus size={16}/> Añadir frase</button></div>
          {!draft.quotes.length&&<div className="journal-empty"><Quote size={26}/><p>Guarda aquí las frases que quieras recordar.</p></div>}
          {draft.quotes.map((quote,i)=><div className="journal-quote" key={quote.id}>
            <div className="journal-quote-head"><label htmlFor={'quote-'+quote.id}>Frase {i+1}</label><button type="button" className="journal-quote-delete" aria-label={'Eliminar frase '+(i+1)} title="Eliminar frase" disabled={busy} onClick={()=>removeQuote(quote.id)}><Trash2 size={16}/></button></div>
            <textarea ref={focusQuote===quote.id?newQuoteRef:undefined} id={'quote-'+quote.id} className="journal-input journal-quote-text" value={quote.text} placeholder="Escribe o pega la frase…" maxLength={journalLimits.quote} disabled={busy} onChange={e=>updateQuote(quote.id,{text:e.target.value})}/>
            <input className="journal-input journal-reference" value={quote.reference} aria-label={'Página o capítulo de la frase '+(i+1)} placeholder="Página, capítulo o referencia (opcional)" maxLength={journalLimits.reference} disabled={busy} onChange={e=>updateQuote(quote.id,{reference:e.target.value})}/>
          </div>)}
        </section>
      </div>
      {error&&<p className="dialog-error journal-error" role="alert">{error}</p>}
      <footer className="journal-footer"><span>Se guarda en tu biblioteca local. No se publica.</span><div><button type="button" className="tool-btn" disabled={busy} onClick={requestClose}>Cancelar</button><button type="submit" className="primary-btn" disabled={busy}><Save size={16}/> {busy?'Guardando…':'Guardar ficha'}</button></div></footer>
    </form>
  </div>
}
