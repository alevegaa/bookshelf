import { bookGenres } from './genres'
import type { Book, Collection, ExportOptions } from './types'
import type { ReadingHistory } from './readingStats'
import type { Unlocks } from './achievements'

export function exportOptions(input: ExportOptions): ExportOptions {
  if (!input || !['csv','json'].includes(input.format) || ![',',';'].includes(input.separator)
      || typeof input.includeNotes !== 'boolean') throw new Error('Opciones de exportación no válidas.')
  return {format:input.format, separator:input.separator, includeNotes:input.includeNotes}
}

function cell(value: unknown) {
  let text = String(value ?? '')
  // Quoting handles delimiters and line breaks. A leading apostrophe also keeps
  // imported metadata from being interpreted as a spreadsheet formula.
  if (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text
  return '"' + text.replace(/"/g,'""') + '"'
}

const yesNo = (value?: boolean | null) => value == null ? '' : value ? 'Sí' : 'No'
export function catalogExport(books: Book[], collections: Collection[], reading: ReadingHistory, achievements: Unlocks,
  {format,separator,includeNotes}: ExportOptions) {
  const membership = new Map<string,string[]>()
  for (const collection of collections) {
    for (const id of collection.bookIds) {
      const names = membership.get(id) ?? []
      names.push(collection.name)
      membership.set(id,names)
    }
  }
  const records = books.map(b => {
    const activity = Object.values(reading.byBook[b.id] ?? {})
    return {
      id:b.id, title:b.title, author:b.author, isbn:b.isbn, publisher:b.publisher, publicationDate:b.publicationDate,
      genres:bookGenres(b), pageCount:b.pageCount ?? b.comicPages, format:b.sourceFormat??b.format, synopsis:b.synopsis,
      status:b.status, progress:b.progress, location:b.location, favorite:b.favorite, rating:b.journal?.rating ?? null,
      recommended:b.journal?.recommended ?? null, collections:membership.get(b.id) ?? [],
      addedAt:b.addedAt, finishedOn:b.finishedOn, previousReads:b.previousReads, pace:b.pace, lastReadAt:b.lastReadAt ? new Date(b.lastReadAt).toISOString() : undefined,
      readingMs:activity.reduce((sum,d)=>sum+d.ms,0), pagesRead:activity.reduce((sum,d)=>sum+d.pages.length,0),
      ...(includeNotes ? {review:b.journal?.review ?? '', quotes:b.journal?.quotes ?? [], annotations:b.annotations ?? []} : {}),
    }
  })
  if (format === 'json') {
    return JSON.stringify({version:1, exportedAt:new Date().toISOString(), books:records, collections, reading, achievements},null,2) + '\n'
  }
  const header = ['Título','Autor','ISBN','Editorial','Publicación','Géneros','Páginas','Formato','Sinopsis','Estado',
    'Progreso (%)','Favorito','Valoración','Recomendado','Colecciones','Añadido','Finalizado','Última lectura',
    'Segundos de lectura','Páginas leídas','ID']
  if (includeNotes) header.push('Reseña','Frases','Anotaciones y marcadores')
  const rows = records.map(b => {
    const rating = b.rating == null ? '' : String(b.rating).replace('.',separator === ';' ? ',' : '.')
    const row = [b.title,b.author,b.isbn,b.publisher,b.publicationDate,b.genres.join(' | '),b.pageCount,
      b.format.toUpperCase(),b.synopsis,b.status,b.progress,yesNo(b.favorite),rating,yesNo(b.recommended),
      b.collections.join(' | '),b.addedAt,b.finishedOn,b.lastReadAt,Math.round(b.readingMs/1000),b.pagesRead,b.id]
    if (includeNotes) row.push(b.review,b.quotes?.map(q=>[q.text,q.reference].filter(Boolean).join(' — ')).join('\n'),
      b.annotations?.map(a => {
        const pos = a.location.kind === 'epub' ? a.location.cfi : 'Pág. ' + a.location.page
        const kind = {bookmark:'Marcador',note:'Nota',highlight:'Subrayado'}[a.kind]
        return [kind,pos,a.text,a.note].filter(Boolean).join(' · ')
      }).join('\n'))
    return row.map(cell).join(separator)
  })
  return '\uFEFF' + [header.map(cell).join(separator),...rows].join('\r\n') + '\r\n'
}
