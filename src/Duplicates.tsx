import { useMemo } from 'react'
import { CheckCircle2, ChevronDown, CopyCheck, X } from 'lucide-react'
import type { Book, DuplicateImport } from '../electron/types'
import { bookMatches } from '../electron/bookMatches'
import './duplicates.css'

type Props = { books: Book[]; details: (id: string) => void }

export function ImportNotice({duplicates, books, details, close}: Props & {
  duplicates: DuplicateImport[]; close: () => void
}) {
  const linked = duplicates.filter(item => item.linked).length
  const titles = new Map(books.map(b => [b.id, b.title]))
  return <section className="import-notice">
    <CheckCircle2 size={20}/>
    <div>
      <strong role="status">{duplicates.length === 1 ? 'Se evitó una copia duplicada' : 'Se evitaron ' + duplicates.length + ' copias duplicadas'}</strong>
      <p>{linked ? linked === 1 ? 'Se añadió el libro existente a la colección.' : 'Se añadieron ' + linked + ' libros existentes a la colección.'
        : 'Los archivos ya estaban en tu biblioteca. Se conservaron los datos de lectura.'}</p>
      <details>
        <summary>Ver archivos</summary>
        <ul>{duplicates.map((item, index) => <li key={index}>
          <span>{item.name}</span>
          {titles.has(item.bookId) && <button onClick={() => details(item.bookId)}>Ver «{titles.get(item.bookId)}»</button>}
        </li>)}</ul>
      </details>
    </div>
    <button aria-label="Cerrar aviso de duplicados" onClick={close}><X size={17}/></button>
  </section>
}

export function MatchReview({books, copies, details}: Props & { copies: string[][] }) {
  const groups = useMemo(() => bookMatches(books, copies), [books, copies])
  if (!groups.length) return null
  return <details className="match-review">
    <summary><CopyCheck size={18}/><strong>Revisar posibles duplicados</strong>
      <span>{groups.length} {groups.length === 1 ? 'grupo' : 'grupos'}</span><ChevronDown size={16}/></summary>
    <p>Compara las fichas antes de decidir si quieres conservar ambas ediciones. No se elimina ningún libro automáticamente.</p>
    <div className="match-groups">
      {groups.map(group => <section key={group.reason + group.books[0].id}>
        <h3>{group.reason}</h3>
        {group.books.map(book => <button key={book.id} onClick={() => details(book.id)}>
          <b>{(book.sourceFormat??book.format).toUpperCase()}</b>
          <span><strong>{book.title}</strong><small>{[book.author, book.publisher, book.publicationDate, book.isbn].filter(Boolean).join(' · ')}</small></span>
          <span>{book.progress}% · {book.annotations?.length ?? 0} marcas{book.journal?.review && ' · Con reseña'}</span>
          <span>Ver ficha</span>
        </button>)}
      </section>)}
    </div>
  </details>
}
