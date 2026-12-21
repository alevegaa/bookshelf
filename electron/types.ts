import type { Pace, PageMeasure } from './pace'
import type { Learning, LearningCommand, Purpose } from './learning'
import type { SmartFilter } from './collections'
import type { AchievementSnapshot } from './achievements'
import type { ReadingHistory } from './readingStats'
import type { StudyCommand, StudyState } from './study'

export const formats = ['epub', 'pdf', 'cbr', 'cbz'] as const
export const convertible=['mobi','azw3','txt','fb2'] as const
export const importFormats=[...formats,...convertible]
export type SourceFormat=typeof convertible[number]
export type Format = typeof formats[number]
export function isComic(format: Format): format is 'cbr' | 'cbz' {
  return format === 'cbr' || format === 'cbz'
}
export type Status = 'Pendiente' | 'En lectura' | 'Leído'
export type Location = { kind: 'epub'; cfi: string } | { kind: 'pdf'; page: number } | { kind: 'cbr' | 'cbz'; page: number }
export interface PageRect { x: number; y: number; width: number; height: number }
export type MarkLocation = Location & { rects?: PageRect[] }
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink'
export interface Annotation {
  id: string
  kind: 'bookmark' | 'highlight' | 'note'
  location: MarkLocation
  topic?:string
  study?:boolean
  text?: string
  note?: string
  color?: HighlightColor
  createdAt: string
}
export interface BookQuote { id: string; text: string; reference: string }
export interface ReadingJournal {
  rating: number | null
  recommended: boolean | null
  review: string
  quotes: BookQuote[]
}
export const isBookRating = (value:unknown):value is number => typeof value==='number' && value>=0.5 && value<=5 && Number.isInteger(value*2)
export const formatBookRating = (value:number) => value.toLocaleString('es-ES',{maximumFractionDigits:1})
export const journalLimits = { review: 20000, quote: 4000, reference: 300, quotes: 200 } as const
export const emptyJournal = (): ReadingJournal => ({ rating: null, recommended: null, review: '', quotes: [] })
export interface Edition {
  isbn?: string
  publisher?: string
  publicationDate?: string
  pageCount?: number
  synopsis?: string
  additionalGenres?: string[]
}
export type MetadataField = keyof Edition | 'title' | 'author' | 'genre'
export type MetadataQuery = { isbn: string } | { title: string; author?: string }
export interface MetadataMatch extends Edition {
  edition: string
  title: string
  author?: string
  genre?: string
  editions: number
}
export interface MetadataResult extends MetadataMatch {
  cover?: ArrayBuffer
  partial?: boolean
}
export interface Book extends Edition {
  sourceFormat?:SourceFormat
  volume?:import('./series').Volume|null
  embeddedVolume?:import('./series').Volume
  id: string
  title: string
  author: string
  genre: string
  format: Format
  status: Status
  progress: number
  favorite: boolean
  location?: Location
  studyLocation?: Location
  addedAt: string
  lastReadAt?: number
  finishedOn?: string
  previousReads?: (string|null)[]
  pace?: Pace
  originalTitle?: string
  metadataScanned?: boolean
  manualMetadata?: MetadataField[]
  openLibraryId?: string
  coverSource?: 'automatic' | 'custom' | 'openlibrary'
  coverVersion?: number
  comicPages?: number
  annotations?: Annotation[]
  journal?: ReadingJournal
}
export type BookPatch = Partial<Pick<Book, 'title' | 'author' | 'genre' | 'status' | 'progress' | 'favorite' | 'location' | 'annotations' | 'journal'>> & Omit<Edition, 'pageCount'> & {
  volume?:Book['volume']|'auto'
  readingAction?: {type:'restart'} | {type:'register';date:string} | {type:'remove';index:number;date:string|null}
  appendQuote?: BookQuote
  finishedOn?: string | null
  pageCount?: number | null
  metadataCover?: ArrayBuffer
  openLibraryId?: string
}
export interface ExtractedMetadata extends Edition { embeddedVolume?:Book['embeddedVolume'];  title?: string; author?: string; subjects?: string[] }
export interface DuplicateImport { name: string; bookId: string; linked: boolean }
export interface ImportResult { books: Book[]; collections: Collection[]; errors: string[]; duplicates: DuplicateImport[] }
export interface DictionaryEntry {
  word: string
  meanings: { category: string; definition: string }[]
}
export interface ComicPage { bytes: ArrayBuffer; mime: string }
export interface Collection extends CollectionDraft { id: string }
export interface CollectionDraft { name: string; bookIds: string[]; smart?: SmartFilter }
export interface DeleteBookResult { books: Book[]; collections: Collection[]; warnings: string[] }
export interface UpdateStatus {
  phase: 'unsupported' | 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'installing' | 'error'
  automatic: boolean
  version?: string
  percent?: number
  checkedAt?: number
  message?: string
}

export interface ExportOptions {
  format: 'csv' | 'json'
  separator: ',' | ';'
  includeNotes: boolean
}

export interface Wish {id:string;title:string;author:string}
export type OrganizeCommand =
  | {type:'wish';title:string;author:string}
  | {type:'forget'|'restore'|'purge';id:string}
  | {type:'total';name:string;total:number}
export interface Organization {
  wishes:Wish[]
  totals:Record<string,number>
  trash:{book:Book;removedAt:number}[]
}
export interface Scan {
  folders:{id:string;path:string;offline:boolean}[]
  found:{id:string;name:string;folder:string}[]
}
export type FolderCommand={type:'scan'|'choose'}|{type:'remove';id:string}|{type:'ignore'|'import';ids:string[]}
export interface LibraryApi {
  organize(command?:OrganizeCommand):Promise<Organization & {warnings:string[]}>
  folders(command:FolderCommand):Promise<Scan & {result?:ImportResult}>
  getLearning(): Promise<Learning>
  changeLearning(command:LearningCommand): Promise<Learning>
  setPurpose(purpose:Purpose): Promise<void>
  pinStudy(pin:boolean): Promise<void>
  getStudy(): Promise<StudyState | null>
  studyCommand(command: StudyCommand): Promise<void>
  onStudyChanged(listener: (state: StudyState | null) => void): () => void
  exportCatalog(options: ExportOptions): Promise<string | null>
  getProfile(): Promise<import('./profile').Profile>
  saveProfile(profile: import('./profile').Profile): Promise<import('./profile').Profile>
  getAchievements(): Promise<AchievementSnapshot>
  onAchievementsChanged(listener: (state: AchievementSnapshot) => void): () => void
  getReadingHistory(): Promise<ReadingHistory>
  setReadingGoal(year: number, books: number | null): Promise<ReadingHistory>
  showReadingPages(id: string, pages: string[], info?:PageMeasure): Promise<void>
  getUpdateStatus(): Promise<UpdateStatus>
  onUpdateStatus(listener: (state: UpdateStatus) => void): () => void
  checkForUpdates(): Promise<void>
  setAutomaticUpdates(enabled: boolean): Promise<void>
  installUpdate(): Promise<void>
  getVersion(): Promise<string>
  exportBackup(): Promise<string | null>
  restoreBackup(): Promise<string | null>
  listCollections(): Promise<Collection[]>
  saveCollection(id: string | null, draft: CollectionDraft): Promise<Collection[]>
  deleteCollection(id: string): Promise<Collection[]>
  setBookCollections(id: string, collectionIds: string[]): Promise<Collection[]>
  deleteBook(id: string): Promise<DeleteBookResult>
  listBooks(): Promise<Book[]>
  identicalCopies(): Promise<string[][]>
  importBooks(collectionId?: string): Promise<ImportResult>
  removeFromCollection(id: string, bookIds: string[]): Promise<Collection[]>
  readComicPage(id: string, page: number): Promise<ComicPage>
  readBook(id: string): Promise<ArrayBuffer>
  pdfSize(id: string): Promise<number>
  readPdfRange(id: string, begin: number, end: number): Promise<ArrayBuffer>
  updateBook(id: string, patch: BookPatch): Promise<Book>
  readCover(id: string): Promise<string | null>
  chooseCover(id: string): Promise<Book>
  searchMetadata(query: MetadataQuery): Promise<MetadataMatch[]>
  metadataDetails(edition: string): Promise<MetadataResult>
  completeMetadata(id: string): Promise<Book | null>
  applyMetadata(id: string, metadata: ExtractedMetadata, cover: ArrayBuffer | null, force?: boolean): Promise<Book>
  renderVoice?(text: string, name: string, lang: string): Promise<ArrayBuffer>
  cancelVoice?(): Promise<void>
  defineWord(word: string): Promise<DictionaryEntry>
  openDictionarySource(word: string): Promise<void>
  setFullScreen(on: boolean): Promise<void>
}
