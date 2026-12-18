import { isComic } from './types'
import { bookGenres } from './genres'
import type { Book } from './types'

export type ReadingDay = { ms: number; pages: string[] }
export type ReadingHistory = {
  byBook: Record<string, Record<string, ReadingDay>>
  goals: Record<string, number>
}

export const emptyHistory = (): ReadingHistory => ({ byBook: {}, goals: {} })

// Store the calendar day where the reading happened, even after a time zone change.
export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}

export function validDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false
  const date = new Date(day + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
}

export function validGoal(year: number, goal: number): boolean {
  return Number.isInteger(year) && year >= 1000 && year <= 9999 &&
    Number.isInteger(goal) && goal >= 1 && goal <= 9999
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function validPage(key: unknown, book: Book): key is string {
  if (typeof key !== 'string') return false
  if (book.format === 'epub') return /^(0|[1-9]\d{0,7}):[1-9]\d{0,7}$/.test(key)
  return /^[1-9]\d{0,7}$/.test(key) && (!isComic(book.format) || Number(key) <= (book.comicPages || 0))
}

export function parseHistory(data: unknown, books: Book[]): ReadingHistory {
  const history = emptyHistory()
  if (data === undefined) return history
  const invalid = new Error('Las estadísticas de lectura no son válidas.')
  if (!record(data) || !record(data.goals) || !record(data.byBook)) throw invalid
  for (const [year, goal] of Object.entries(data.goals)) {
    if (!/^\d{4}$/.test(year) || typeof goal !== 'number' || !validGoal(Number(year), goal)) throw invalid
    history.goals[year] = goal
  }
  const known = new Map(books.map(b => [b.id, b]))
  for (const [id, days] of Object.entries(data.byBook)) {
    const book = known.get(id)
    if (!book || !record(days)) throw invalid
    const entries: Record<string, ReadingDay> = {}
    for (const [day, value] of Object.entries(days)) {
      if (!validDay(day) || !record(value) || typeof value.ms !== 'number' || !Number.isSafeInteger(value.ms)
        || value.ms < 0 || value.ms > 26 * 3600000 || !Array.isArray(value.pages)
        || value.pages.some(key => !validPage(key, book))) throw invalid
      entries[day] = { ms: value.ms, pages: [...new Set<string>(value.pages)] }
    }
    history.byBook[id] = entries
  }
  return history
}

export function finishedDates(book:Book):string[]{
  return [...book.previousReads??[],book.finishedOn].filter((date):date is string=>!!date)
}

export function yearsWithData(books: Book[], history: ReadingHistory, today: string): number[] {
  const year = Number(today.slice(0, 4))
  const years = new Set([year, year - 1, ...Object.keys(history.goals).map(Number)])
  for (const book of books) {
    for (const date of finishedDates(book)) years.add(Number(date.slice(0, 4)))
    for (const day of Object.keys(history.byBook[book.id] ?? {})) years.add(Number(day.slice(0, 4)))
  }
  return [...years].filter(y => y <= year).sort((a, b) => b - a)
}

type Rank = { label: string; books: number; pages: number }
function ranking() {
  const rows = new Map<string, Rank>()
  return {
    add(name: string, pages: number) {
      const label = name.trim().replace(/\s+/g, ' ')
      const key = label.normalize('NFC').toLocaleLowerCase('es')
      if (!key || key === 'autor desconocido' || key === 'sin categoría') return
      const row = rows.get(key) ?? { label, books: 0, pages: 0 }
      row.books++
      row.pages += pages
      rows.set(key, row)
    },
    top: () => [...rows.values()].sort((a, b) =>
      b.books - a.books || b.pages - a.pages || a.label.localeCompare(b.label, 'es')).slice(0, 5)
  }
}

// Calendar-day indices avoid 23- and 25-hour intervals at DST boundaries.
export const dayIndex = (day: string) => Date.parse(day + 'T00:00:00Z') / 86400000
export function summarize(books: Book[], history: ReadingHistory, year: number, today = localDay()) {
  const months = Array.from({ length: 12 }, () => ({ finished: 0, ms: 0, pages: 0 }))
  const authors = ranking(), genres = ranking()
  const dates = new Set<string>()
  const prefix = year + '-'
  let longestRead: { book: Book; ms: number; pages: number } | undefined
  let firstFinished: { title: string; date: string } | undefined
  let undated = 0, epubPages = 0
  for (const book of books) {
    const datesRead = finishedDates(book).filter(date=>date.startsWith(prefix) && date<=today)
    const finished = datesRead.length>0
    if (book.status === 'Leído' && !book.finishedOn) undated++
    for (const date of datesRead) {
      months[Number(date.slice(5, 7)) - 1].finished++
      if (!firstFinished || date < firstFinished.date) firstFinished = { title: book.title, date }
    }
    let pages = 0, ms = 0
    for (const [date, day] of Object.entries(history.byBook[book.id] ?? {})) {
      if (date > today || (!day.ms && !day.pages.length)) continue
      dates.add(date)
      if (!date.startsWith(prefix)) continue
      const month = months[Number(date.slice(5, 7)) - 1]
      month.pages += day.pages.length
      month.ms += day.ms
      pages += day.pages.length
      ms += day.ms
    }
    if (book.format === 'epub') epubPages += pages
    if (finished || pages || ms) {
      authors.add(book.author, pages)
      for (const genre of bookGenres(book)) genres.add(genre, pages)
      if (!longestRead || ms > longestRead.ms || (ms === longestRead.ms && pages > longestRead.pages))
        longestRead = { book, ms, pages }
    }
  }

  let bestStart = '', bestEnd = '', runStart = ''
  let streak = 0, best = 0, activeDays = 0, inYear = 0, last = -Infinity
  for (const date of [...dates].sort()) {
    const index = dayIndex(date)
    streak = index === last + 1 ? streak + 1 : 1
    if (date.startsWith(prefix)) {
      activeDays++
      if (!inYear || index !== last + 1) {
        runStart = date
        inYear = 0
      }
      inYear++
      if (inYear > best) {
        best = inYear
        bestStart = runStart
        bestEnd = date
      }
    }
    last = index
  }
  const pages = months.reduce((sum, month) => sum + month.pages, 0)
  const elapsedDays = dayIndex(today.startsWith(prefix) ? today : prefix + '12-31') - dayIndex(prefix + '01-01') + 1
  return {
    year, months, pages, epubPages, activeDays, best, bestStart, bestEnd, undated, longestRead, firstFinished,
    streak: dayIndex(today) - last <= 1 ? streak : 0,
    average: activeDays ? pages / activeDays : 0,
    calendarAverage: pages / elapsedDays,
    finished: months.reduce((sum, month) => sum + month.finished, 0),
    ms: months.reduce((sum, month) => sum + month.ms, 0),
    goal: history.goals[year] ?? null, authors: authors.top(), genres: genres.top()
  }
}

export type Summary = ReturnType<typeof summarize>
