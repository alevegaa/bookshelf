import { crc32 } from 'node:zlib'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openPromise, type Entry } from 'yauzl'
import { comicImageMime, MAX_COMIC_EXPANDED_BYTES, MAX_COMIC_PAGE_BYTES, MAX_COMIC_PAGES } from './comic'

// Only called in the comic worker. Read one image at a time and never construct
// disk paths from ZIP names. Page order must agree with the existing RAR reader.
export async function extractCbz(archive: string, destination: string) {
  const zip = await openPromise(archive, {autoClose:false, validateEntrySizes:true})
  const entries = new Map<string, Entry>()
  const collator = new Intl.Collator('en', {numeric:true, sensitivity:'base'})
  try {
    if (zip.entryCount > 12000) throw new Error('El CBZ contiene demasiadas entradas.')
    let total = 0
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName
      if (name.toLowerCase() === 'meta-inf/container.xml') throw new Error('Este archivo parece un EPUB. Comprueba la extensión.')
      const size = entry.uncompressedSize
      if (!Number.isSafeInteger(size) || size < 0 || (total += size) > MAX_COMIC_EXPANDED_BYTES) {
        throw new Error('El contenido del CBZ supera los 2 GB descomprimidos o tiene un tamaño no válido.')
      }
      if (!/\.(jpe?g|png|webp|gif)$/i.test(name) || name.split('/').some(s => s.startsWith('.') || s.toLowerCase() === '__macosx')) continue
      if (entry.isEncrypted()) throw new Error('El CBZ contiene páginas protegidas por contraseña.')
      if (!size || size > MAX_COMIC_PAGE_BYTES) throw new Error('Una página del CBZ supera los 32 MB o no es válida.')
      if (entries.size >= MAX_COMIC_PAGES) throw new Error('El CBZ supera las 3000 páginas.')
      if (entries.has(name)) throw new Error('El CBZ contiene nombres de páginas repetidos.')
      entries.set(name, entry)
    }
    if (!entries.size) throw new Error('El CBZ no contiene imágenes JPG, PNG, WebP o GIF.')
    await mkdir(destination, {recursive:true})
    const names = [...entries.keys()].sort((a,b) => collator.compare(a,b) || (a < b ? -1 : a > b ? 1 : 0))
    for (const [index, name] of names.entries()) {
      const entry = entries.get(name)!
      const stream = await zip.openReadStreamPromise(entry)
      const image = Buffer.alloc(entry.uncompressedSize)
      let offset = 0
      for await (const chunk of stream) {
        if (offset + chunk.length > image.length) throw new Error('Tamaño de página CBZ no válido.')
        offset += chunk.copy(image, offset)
      }
      if (offset !== image.length || crc32(image) !== entry.crc32 || !comicImageMime(image)) {
        throw new Error('El CBZ contiene una imagen dañada o no válida.')
      }
      await writeFile(join(destination, (index + 1) + '.page'), image, {flag:'wx'})
    }
    return names.length
  } finally { zip.close() }
}
