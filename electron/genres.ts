export const standardGenres = [
  'Sin categoría', 'Aventura', 'Biografía y memorias', 'Ciencia ficción', 'Ciencia y tecnología',
  'Clásicos', 'Cómic y manga', 'Desarrollo personal', 'Distopía', 'Drama', 'Educación',
  'Ensayo', 'Fantasía', 'Filosofía', 'Historia', 'Humor', 'Infantil y juvenil', 'Literatura contemporánea',
  'Misterio', 'Misterio y suspense', 'Negocios y economía', 'Novela histórica', 'Oposiciones', 'Poesía', 'Policíaca y crimen',
  'Psicología', 'Religión y espiritualidad', 'Romance', 'Salud y bienestar', 'Terror', 'Viajes', 'Otros'
] as const
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const aliases: [string, string][] = [
  ['juvenile','Infantil y juvenil'], ['young adult','Infantil y juvenil'], ["children's",'Infantil y juvenil'],
  ['graphic novels','Cómic y manga'], ['historical fiction','Novela histórica'], ['ghost stories','Terror'],
  ['oposicion','Oposiciones'], ['civil service exams','Oposiciones'],
  ['science fiction','Ciencia ficción'], ['sci-fi','Ciencia ficción'], ['fantasy','Fantasía'],
  ['mystery','Misterio y suspense'], ['thriller','Misterio y suspense'], ['detective','Policíaca y crimen'],
  ['crime','Policíaca y crimen'], ['romance','Romance'], ['horror','Terror'], ['history','Historia'],
  ['biography','Biografía y memorias'],
  ['poetry','Poesía'], ['classics','Clásicos'], ['adventure','Aventura'], ['philosophy','Filosofía'],
  ['dystop','Distopía'], ['manga','Cómic y manga'], ['comics','Cómic y manga'], ['psychology','Psicología'],
  ['travel','Viajes'], ['self-help','Desarrollo personal'], ['ciencia ficcion','Ciencia ficción'],
  ['novela policiaca','Policíaca y crimen'], ['misterio','Misterio y suspense'],
]
export function detectGenre(subjects: string[] = []): string | undefined {
  for (const subject of subjects) {
    if (typeof subject !== 'string') continue
    const n = normalize(subject)
    if (!n) continue
    const exact = standardGenres.find(g => normalize(g) === n)
    if (exact) return exact
    const alias = aliases.find(([key]) => n.includes(key))
    if (alias) return alias[1]
  }
}

const standardNames = new Map(standardGenres.map(name => [normalize(name), name]))
type Genres = {genre: string; additionalGenres?: string[]}

// Only match complete names here. Subject detection also uses partial matches,
// which would turn a custom name such as "Misterio canario" into a different genre.
export function genreName(input: string) {
  const name = input.normalize('NFC').trim().replace(/\s+/g, ' ')
  return standardNames.get(normalize(name)) ?? (name.charAt(0).toLocaleUpperCase('es') + name.slice(1))
}

export function genreKey(name: string) {
  return genreName(name).toLocaleLowerCase('es')
}

export function bookGenres(book: Genres) {
  const distinct = new Map<string, string>()
  for (const raw of [book.genre, ...(book.additionalGenres ?? [])]) {
    const name = genreName(raw)
    const key = name.toLocaleLowerCase('es')
    if (name && !distinct.has(key)) distinct.set(key, name)
  }
  return [...distinct.values()]
}

export function genreCatalog(books: Genres[]) {
  const names = new Map<string, string>()
  for (const book of books) {
    for (const name of bookGenres(book)) {
      const key = genreKey(name)
      if (!names.has(key)) names.set(key, name)
    }
  }
  return names
}

export function reuseGenreNames(book: Genres, catalog: Map<string, string>) {
  const resolveName = (name: string) => catalog.get(genreKey(name)) ?? genreName(name)
  book.genre = resolveName(book.genre) || 'Sin categoría'
  if (book.additionalGenres) book.additionalGenres = book.additionalGenres.map(resolveName)
}

export function detectGenres(subjects: string[]) {
  const found = new Set<string>()
  for (const subject of subjects.slice(0, 100)) {
    const genre = detectGenre([subject])
    if (genre && genre !== 'Sin categoría') found.add(genre)
    if (found.size === 6) break
  }
  return [...found]
}
