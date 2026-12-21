import { achievements, type AchievementId } from './achievements'
import { localDay, type ReadingDay, type ReadingHistory } from './readingStats'
import type { Organizer } from './organizer'

export const badges = [
  { xp: 10, title: 'Primeras páginas' },
  { xp: 60, title: 'Hora dorada' },
  { xp: 300, title: 'Trotamundos' },
  { xp: 900, title: 'Navegante' },
  { xp: 3000, title: 'Astrónomo' },
  { xp: 6000, title: 'Leyenda' },
]
export function levelFor(xp: number) {
  return { level: 1 + Math.floor(xp / 100), progress: xp % 100 }
}

// Older catalogs have no lifetime counter. Include the trash exactly once.
export function lifetime(value: unknown, history: ReadingHistory, organizer: Organizer) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value
  const today = localDay()
  let ms = 0
  function add(days: Record<string, ReadingDay> = {}) {
    for (const [date, day] of Object.entries(days)) if (date <= today) ms += day.ms
  }
  for (const days of Object.values(history.byBook)) add(days)
  for (const entry of organizer.trash) add(entry.days)
  return ms
}

export const backgrounds = { plain: 'Sin fondo', dusk: 'Ocaso', forest: 'Bosque', night: 'Noche' }
export const avatarColors = ['#435598', '#246558', '#965136', '#834673']
export interface Profile {
  name: string
  tint: number
  avatar: string
  background: keyof typeof backgrounds | 'photo'
  photo: string
  intensity: number
  featured: AchievementId[]
}
export function emptyProfile(): Profile {
  return { name:'Lector', tint:0, avatar:'', background:'plain', photo:'', intensity:35, featured:[] }
}

export function parseProfile(value: unknown): Profile {
  const p = value as Profile
  const invalid = new Error('El perfil no es válido.')
  function image(data: string, limit: number) {
    return data === '' || (typeof data === 'string' && data.length <= limit &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data))
  }
  if (!p || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 40 ||
    !Number.isInteger(p.tint) || !avatarColors[p.tint] || !image(p.avatar, 200000) ||
    !image(p.photo, 3000000) || typeof p.background !== 'string' ||
    !(Object.hasOwn(backgrounds, p.background) || (p.background === 'photo' && p.photo)) ||
    !Number.isInteger(p.intensity) || p.intensity < 10 || p.intensity > 60 ||
    !Array.isArray(p.featured) || p.featured.length > 3 || new Set(p.featured).size !== p.featured.length ||
    p.featured.some(id => !achievements.some(item => item.id === id))) throw invalid
  return { name:p.name.trim(), tint:p.tint, avatar:p.avatar, photo:p.photo, background:p.background,
    intensity:p.intensity, featured:[...p.featured] }
}
