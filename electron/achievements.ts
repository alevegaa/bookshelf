import { isComic } from './types'
import { bookGenres, genreKey } from './genres'
import { dayIndex, localDay, validDay, type ReadingHistory } from './readingStats'
import type { Book } from './types'

export const rarities = {
  common: 'Común', uncommon: 'Poco común', rare: 'Raro', epic: 'Épico', legendary: 'Legendario',
}

export const achievements = [
  { id: 'first', name: 'Primer capítulo', description: 'Termina tu primer libro.', goal: 1, rarity: 'common', secret: false },
  { id: 'ten', name: 'Ratón de biblioteca', description: 'Termina 10 libros.', goal: 10, rarity: 'uncommon', secret: false },
  { id: 'fifty', name: 'Bibliófilo', description: 'Termina 50 libros.', goal: 50, rarity: 'legendary', secret: false },
  { id: 'collector', name: 'Coleccionista', description: 'Reúne 100 libros en tu biblioteca.', goal: 100, rarity: 'epic', secret: false },
  { id: 'marathon', name: 'Maratón literaria', description: 'Lee durante 3 horas en un día.', goal: 3 * 3600000, rarity: 'rare', secret: false },
  { id: 'streak', name: 'Constancia', description: 'Lee 30 días consecutivos.', goal: 30, rarity: 'legendary', secret: false },
  { id: 'critic', name: 'Crítico literario', description: 'Escribe reseñas de 10 libros.', goal: 10, rarity: 'rare', secret: false },
  { id: 'explorer', name: 'Explorador', description: 'Lee 10 géneros diferentes.', goal: 10, rarity: 'epic', secret: false },
  { id: 'quotes', name: 'Cazador de frases', description: 'Guarda frases de 3 libros distintos.', goal: 3, rarity: 'uncommon', secret: true },
  { id: 'margin', name: 'Entre líneas', description: 'Añade un marcador, una nota y un subrayado al mismo libro.', goal: 3, rarity: 'rare', secret: true },
  { id: 'formats', name: 'Sin fronteras', description: 'Termina un EPUB, un PDF y un cómic CBR o CBZ.', goal: 3, rarity: 'epic', secret: true },
] as const

export type Achievement = typeof achievements[number]
export type AchievementId = Achievement['id']
// "previous" means that the catalog predates achievement tracking. The actual
// date of a milestone cannot always be reconstructed from current book data.
export type Unlocks = Partial<Record<AchievementId, string>>
export interface AchievementSnapshot {
  xp: number
  unlocked: Unlocks
  progress: Record<AchievementId, number>
}

export function parseUnlocks(data: unknown): Unlocks {
  const unlocked: Unlocks = {}
  if (!data || typeof data !== 'object' || Array.isArray(data)) return unlocked
  for (const { id } of achievements) {
    const date = (data as Record<string, unknown>)[id]
    if (date === 'previous' || validDay(date)) unlocked[id] = date
  }
  return unlocked
}

export function measureAchievements(
  books: Book[], history: ReadingHistory, previous: Unlocks = {},
  identity: (book: Book) => string = book => book.id, retroactive = false, today = localDay(),
): AchievementSnapshot {
  const collection = new Set<string>(), finished = new Set<string>(), reviewed = new Set<string>()
  const genres = new Set<string>(), formats = new Set<string>(), quoted = new Set<string>()
  const days = new Map<string, number>()
  let margin = 0, marathon = 0
  for (const book of books) {
    const key = identity(book)
    collection.add(key)
    const done = (book.status === 'Leído' && (!book.finishedOn || book.finishedOn <= today)) ||
      book.previousReads?.some(day=>!day || day<=today)
    if (done) {
      finished.add(key)
      formats.add(isComic(book.format) ? 'comic' : book.format)
    }
    const journal = book.journal
    if (typeof journal?.review === 'string' && journal.review.trim()) reviewed.add(key)
    if (Array.isArray(journal?.quotes) && journal.quotes.some(q => typeof q?.text === 'string' && q.text.trim())) quoted.add(key)
    if (Array.isArray(book.annotations)) {
      const kinds = new Set(book.annotations.filter(mark => !mark?.study).map(mark => mark?.kind))
      const found = (['note', 'bookmark', 'highlight'] as const).filter(kind => kinds.has(kind))
      margin = Math.max(margin, found.length)
    }

    let read = done || (book.status === 'En lectura' && book.progress > 0)
    for (const [day, entry] of Object.entries(history.byBook[book.id] ?? {})) {
      if (day > today || (!entry.ms && !entry.pages.length)) continue
      read = true
      const total = (days.get(day) ?? 0) + entry.ms
      days.set(day, total)
      marathon = Math.max(marathon, total)
    }
    if (read) {
      for (const genre of bookGenres(book)) {
        const name = genreKey(genre)
        if (name !== 'sin categoría') genres.add(name)
      }
    }
  }

  let streak = 0, current = 0, last = -Infinity
  for (const day of [...days.keys()].sort()) {
    const index = dayIndex(day)
    current = index === last + 1 ? current + 1 : 1
    streak = Math.max(current, streak)
    last = index
  }

  const unlocked = { ...previous }
  const progress = {
    first: finished.size, ten: finished.size, fifty: finished.size, collector: collection.size,
    marathon, streak, critic: reviewed.size, explorer: genres.size, quotes: quoted.size, margin, formats: formats.size,
  }
  for (const { id, goal } of achievements) {
    if (!unlocked[id] && progress[id] >= goal) unlocked[id] = retroactive ? 'previous' : today
    if (unlocked[id]) progress[id] = goal
  }
  return { unlocked, progress, xp: 0 }
}
