import type { Book } from './types'
import { localDay, type ReadingHistory } from './readingStats'

export interface HomeActivity {
  book: Book
  day: string
  finished: boolean
  pages: number
  ms: number
}

export function homeSections(books: readonly Book[], history: ReadingHistory, today: string) {
  // Library sorts and filters must never change the shelves on Home.
  const recent = [...books].sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0))
  const activity: HomeActivity[] = []
  const last = new Map<string, number>()
  for (const book of recent) {
    // Older versions only recorded a local calendar day. Use that day when
    // there's no precise position timestamp and keep ties in import order.
    let latest = book.lastReadAt ?? 0
    const days = history.byBook[book.id] ?? {}
    let hasFinish = false
    for (const [day, entry] of Object.entries(days)) {
      if (day > today || (!entry.ms && !entry.pages.length)) continue
      latest = Math.max(latest, Date.parse(day + 'T00:00:00'))
      const finished = book.finishedOn === day
      if (finished) hasFinish = true
      activity.push({ book, day, finished, pages: entry.pages.length, ms: entry.ms })
    }
    if (book.finishedOn && book.finishedOn <= today && !hasFinish) {
      activity.push({ book, day: book.finishedOn, finished: true, pages: 0, ms: 0 })
    }
    last.set(book.id, latest)
  }
  const timeFor = ({book, day}: HomeActivity) =>
    book.lastReadAt && localDay(new Date(book.lastReadAt)) === day ? book.lastReadAt : 0
  activity.sort((a, b) => b.day.localeCompare(a.day) || timeFor(b) - timeFor(a))
  const reading = recent.filter(book => book.status === 'En lectura')
    .sort((a, b) => last.get(b.id)! - last.get(a.id)!)
  return {
    recent,
    reading,
    pending: recent.filter(book => book.status === 'Pendiente'),
    favorites: recent.filter(book => book.favorite),
    activity: activity.slice(0, 5)
  }
}

// Pick uniformly across the whole library, skipping the current choice if possible.
export function randomBook(books: readonly Book[], previous?: string): Book | undefined {
  const skip = books.findIndex(book => book.id === previous)
  if (books.length <= 1) return books[0]
  const index = Math.floor(Math.random() * (books.length - (skip < 0 ? 0 : 1)))
  return books[skip >= 0 && index >= skip ? index + 1 : index]
}
