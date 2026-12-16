export type Format = 'epub' | 'pdf'
export type Status = 'Pendiente' | 'En lectura' | 'Leído'
export type Location = { kind: 'epub'; cfi: string } | { kind: 'pdf'; page: number }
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
}
export type BookPatch = Partial<Pick<Book, 'title' | 'author' | 'genre' | 'status' | 'progress' | 'favorite' | 'location'>>
export interface ImportResult { books: Book[]; errors: string[] }
export interface LibraryApi {
  listBooks(): Promise<Book[]>
  importBooks(): Promise<ImportResult>
  readBook(id: string): Promise<ArrayBuffer>
  updateBook(id: string, patch: BookPatch): Promise<Book>
}
