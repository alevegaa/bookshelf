/// <reference types="vite/client" />
import type { LibraryApi } from '../electron/types'
declare global {
  interface Window { bookshelf?: LibraryApi; studyFloat?: import("../electron/study").FloatAPI }
}
export {}
