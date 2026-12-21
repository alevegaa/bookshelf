import { bookGenres } from './genres'
import { importFormats, type Book, type Collection } from './types'

export const fields = {
  status:'Estado', genre:'Género', author:'Autor', format:'Formato', favorite:'Favorito', rating:'Valoración',
  progress:'Progreso (%)', title:'Título', publisher:'Editorial', pages:'Páginas', year:'Año de publicación',
  recommended:'Recomendado', review:'Con reseña',
}
export const operators = {
  eq:'es', ne:'no es', contains:'contiene', excludes:'no contiene', gte:'al menos', lte:'como máximo',
}
export type Field = keyof typeof fields
export type Operator = keyof typeof operators
export interface Rule { field: Field; operator: Operator; value: string }
export interface SmartFilter { mode: 'all' | 'any'; rules: Rule[] }
export const maxRules = 12

export const numeric: Partial<Record<Field, {min:number; max:number; step:number}>> = {
  rating:{min:0.5,max:5,step:0.5}, progress:{min:0,max:100,step:1},
  pages:{min:1,max:999999,step:1}, year:{min:1000,max:9999,step:1},
}
export const options: Partial<Record<Field, string[]>> = {
  status:['Pendiente','En lectura','Leído'], format:importFormats.map(f=>f.toUpperCase()),
  favorite:['Sí','No'], recommended:['Sí','No','Sin indicar'], review:['Sí','No'],
}
export function operatorsFor(field: Field): Operator[] {
  if (numeric[field]) return ['gte','lte','eq']
  if (options[field] || field === 'genre') return ['eq','ne']
  return ['contains','excludes','eq','ne']
}

export function validRule(rule: Rule): boolean {
  if (!rule || typeof rule.field !== 'string' || !Object.hasOwn(fields,rule.field) ||
      !operatorsFor(rule.field).includes(rule.operator) || typeof rule.value !== 'string') return false
  const value = rule.value.trim()
  if (!value || value.length > 200) return false
  const limits = numeric[rule.field]
  if (limits) {
    const n = Number(value)
    return /^\d+(\.\d+)?$/.test(value) && n >= limits.min && n <= limits.max && n % limits.step === 0
  }
  return options[rule.field]?.includes(value) ?? true
}

export function parseSmart(value: unknown): SmartFilter {
  const filter = value as SmartFilter
  if (!filter || !['all','any'].includes(filter.mode) || !Array.isArray(filter.rules) ||
      !filter.rules.length || filter.rules.length > maxRules || !Array.from(filter.rules).every(validRule)) {
    throw new Error('Revisa los filtros de la colección inteligente.')
  }
  return {mode:filter.mode, rules:filter.rules.map(({field,operator,value}) => ({field,operator,value:value.trim()}))}
}

const fold = (text: string) => text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
function matches(book: Book, {field,operator,value}: Rule) {
  if (numeric[field]) {
    const n = field === 'rating' ? book.journal?.rating : field === 'pages' ? book.pageCount ?? book.comicPages :
      field === 'progress' ? book.progress : Number(book.publicationDate?.slice(0,4))
    if (typeof n !== 'number' || !Number.isFinite(n)) return false
    return operator === 'gte' ? n >= Number(value) : operator === 'lte' ? n <= Number(value) : n === Number(value)
  }
  const yesNo = (v: boolean | null | undefined) => v == null ? 'Sin indicar' : v ? 'Sí' : 'No'
  let values: string[]
  switch (field) {
    case 'genre': values = bookGenres(book); break
    case 'favorite': values = [yesNo(book.favorite)]; break
    case 'recommended': values = [yesNo(book.journal?.recommended)]; break
    case 'review': values = [yesNo(typeof book.journal?.review === 'string' && !!book.journal.review.trim())]; break
    case 'format': values=[book.sourceFormat??book.format]; break
    case 'status': case 'title': case 'author': case 'publisher': values = [book[field] ?? '']; break
    default: return false
  }
  const query = fold(value)
  const hit = values.some(text => operator === 'contains' || operator === 'excludes' ? fold(text).includes(query) : fold(text) === query)
  return operator === 'ne' || operator === 'excludes' ? !hit : hit
}

export function matchingBooks(books: Book[], filter: SmartFilter) {
  return books.filter(book => filter.mode === 'all' ? filter.rules.every(rule => matches(book,rule))
    : filter.rules.some(rule => matches(book,rule)))
}

// Only rules are persisted for automatic shelves. Both the UI and main process
// derive membership from their current book snapshots, including metadata edits.
export function resolveCollections(collections: Collection[], books: Book[]): Collection[] {
  return collections.map(c => c.smart ? {...c, bookIds:matchingBooks(books,c.smart).map(b=>b.id)} : c)
}
