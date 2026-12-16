export type Format = 'epub' | 'pdf'
export type Status = 'Pendiente' | 'En lectura' | 'Leído'
export type Location = { kind: 'epub'; cfi: string } | { kind: 'pdf'; page: number }
export interface PageRect { x: number; y: number; width: number; height: number }
export type MarkLocation = Location & { rects?: PageRect[] }
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink'
export interface Annotation {
  id: string
  kind: 'bookmark' | 'highlight' | 'note'
  location: MarkLocation
  text?: string
  note?: string
  color?: HighlightColor
  createdAt: string
}
export interface Book {
  id: string
  title: string
  author: string
  genre: string
  format: Format
  status: Status
  progress: number
  favorite: boolean
  location?: Location
  addedAt: string
  originalTitle?: string
  metadataScanned?: boolean
  coverSource?: 'automatic' | 'custom'
  coverVersion?: number
  annotations?: Annotation[]
}
export type BookPatch = Partial<Pick<Book, 'title' | 'author' | 'genre' | 'status' | 'progress' | 'favorite' | 'location' | 'annotations'>>
export interface ExtractedMetadata { title?: string; author?: string; subjects?: string[] }
export interface ImportResult { books: Book[]; errors: string[] }
export interface LibraryApi {
  listBooks(): Promise<Book[]>
  importBooks(): Promise<ImportResult>
  readBook(id: string): Promise<ArrayBuffer>
  pdfSize(id: string): Promise<number>
  readPdfRange(id: string, begin: number, end: number): Promise<ArrayBuffer>
  updateBook(id: string, patch: BookPatch): Promise<Book>
  readCover(id: string): Promise<string | null>
  chooseCover(id: string): Promise<Book>
  applyMetadata(id: string, metadata: ExtractedMetadata, cover: ArrayBuffer | null, force?: boolean): Promise<Book>
  setFullScreen(on: boolean): Promise<void>
}
