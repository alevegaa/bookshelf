export const standardGenres = [
  'Sin categoría', 'Aventura', 'Biografía y memorias', 'Ciencia ficción', 'Ciencia y tecnología',
  'Clásicos', 'Cómic y manga', 'Desarrollo personal', 'Distopía', 'Drama', 'Educación',
  'Ensayo', 'Fantasía', 'Filosofía', 'Historia', 'Humor', 'Infantil y juvenil', 'Literatura contemporánea',
  'Misterio y suspense', 'Negocios y economía', 'Novela histórica', 'Oposiciones', 'Poesía', 'Policíaca y crimen',
  'Psicología', 'Religión y espiritualidad', 'Romance', 'Salud y bienestar', 'Terror', 'Viajes', 'Otros'
] as const
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const aliases: [string, string][] = [
  ['oposicion','Oposiciones'], ['civil service exams','Oposiciones'],
  ['science fiction','Ciencia ficción'], ['sci-fi','Ciencia ficción'], ['fantasy','Fantasía'],
  ['mystery','Misterio y suspense'], ['thriller','Misterio y suspense'], ['detective','Policíaca y crimen'],
  ['crime','Policíaca y crimen'], ['romance','Romance'], ['horror','Terror'], ['history','Historia'],
  ['historical fiction','Novela histórica'], ['biography','Biografía y memorias'],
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
