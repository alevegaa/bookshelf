import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import ePub from 'epubjs'
import type { Rendition, Location as EpubLocation, NavItem, Contents } from 'epubjs'
import type { Book } from '../../electron/types'
import type { SavePosition, Theme } from './Reader'

interface Props {
  book: Book; data: ArrayBuffer; theme: Theme; scale: number; tocOpen: boolean
  navigate: MutableRefObject<(direction: -1 | 1) => void>; onPosition: SavePosition
}

const palette: Record<Theme, { background: string; color: string }> = {
  light: { background: '#ffffff', color: '#20262c' },
  sepia: { background: '#f5ead5', color: '#372c20' },
  dark: { background: '#20252d', color: '#e5e2dc' }
}
function flatten(items: NavItem[], depth = 0): { href: string; label: string; depth: number }[] {
  return items.flatMap(item => [{ href: item.href, label: item.label.trim() || 'Capítulo', depth }, ...flatten(item.subitems || [], depth + 1)])
}

export function EpubReader({ book, data, theme, scale, tocOpen, navigate, onPosition }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const renditionRef = useRef<Rendition | null>(null)
  const save = useRef(onPosition)
  save.current = onPosition
  const preferences = useRef({ theme, scale })
  preferences.current = { theme, scale }
  const initialLocation = useRef(book.location?.kind === 'epub' ? book.location.cfi : undefined)
  const [items, setItems] = useState<ReturnType<typeof flatten>>([])
  const [chapter, setChapter] = useState('')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState('')
  const busy = useRef(false)

  useEffect(() => {
    const element = host.current
    if (!element) return
    let disposed = false
    const publication = ePub({ replacements: 'blobUrl' })
    let rendition: Rendition | undefined
    let latest: EpubLocation | undefined
    let totalChapters = 1
    let locationsReady = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const fail = (err: unknown) => {
      if (!disposed) setError(err instanceof Error ? err.message : 'El EPUB está dañado o no es compatible.')
    }
    const progress = (location: EpubLocation) => {
      if (disposed || !location?.start?.cfi) return
      latest = location
      const start = location.start
      const fraction = locationsReady ? publication.locations.percentageFromCfi(start.cfi) :
        (start.index + (Math.max(1, start.displayed?.page || 1) - 1) / Math.max(1, start.displayed?.total || 1)) / totalChapters
      const percentage = location.atEnd ? 100 : Math.min(99, Math.max(0, Math.round((Number.isFinite(fraction) ? fraction : 0) * 100)))
      setPage('Página ' + (start.displayed?.page || 1) + ' de ' + (start.displayed?.total || 1) + ' en el capítulo')
      setChapter(start.href || '')
      save.current({ location: { kind: 'epub', cfi: start.cfi }, progress: percentage, status: percentage === 100 ? 'Leído' : 'En lectura' })
    }
    const turn = async (direction: -1 | 1) => {
      if (!rendition || disposed || busy.current) return
      busy.current = true
      try { await (direction === -1 ? rendition.prev() : rendition.next()) } catch (err) { fail(err) } finally { busy.current = false }
    }
    navigate.current = direction => { void turn(direction) }
    const resize = new ResizeObserver(() => {
      if (rendition && latest && !busy.current && element.clientWidth > 0 && element.clientHeight > 0) rendition.resize(element.clientWidth, element.clientHeight)
    })
    resize.observe(element)
    async function open() {
      try {
        await Promise.race([
          publication.open(data, 'binary').then(() => publication.opened),
          new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('El EPUB no pudo cargarse. Comprueba que sea un archivo válido y sin DRM.')), 20000) })
        ])
        if (timer) clearTimeout(timer)
        if (disposed) return
        const spine = await publication.loaded.spine
        totalChapters = Math.max(1, Array.isArray(spine) ? spine.length : (publication.spine.last()?.index ?? 0) + 1)
        if (disposed) return
        // Remove active embeds and prevent any external resources from the EPUB.
        publication.spine.hooks.content.register((doc: Document) => {
          doc.querySelectorAll('script, iframe, frame, object, embed, form, meta[http-equiv="refresh"]').forEach(node => node.remove())
          const head = doc.querySelector('head')
          if (head) {
            const meta = doc.createElementNS('http://www.w3.org/1999/xhtml', 'meta')
            meta.setAttribute('http-equiv', 'Content-Security-Policy')
            meta.setAttribute('content', "default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; media-src blob: data:")
            head.insertBefore(meta, head.firstChild)
          }
        })
        rendition = publication.renderTo(element!, { width: element!.clientWidth, height: element!.clientHeight, spread: 'none', flow: 'paginated', allowScriptedContent: false })
        renditionRef.current = rendition
        for (const [name, colors] of Object.entries(palette)) {
          rendition.themes.register(name, { 'body': { background: colors.background + ' !important', color: colors.color + ' !important' }, 'p, h1, h2, h3, h4, li, span, blockquote': { color: colors.color + ' !important' } })
        }
        rendition.themes.select(preferences.current.theme)
        rendition.themes.fontSize(preferences.current.scale + '%')
        rendition.hooks.content.register((contents: Contents) => {
          contents.document.addEventListener('keydown', (event: KeyboardEvent) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); void turn(event.key === 'ArrowLeft' ? -1 : 1) }
          })
        })
        rendition.on('relocated', progress)
        rendition.on('displayError', fail)
        try { await rendition.display(initialLocation.current) }
        catch (err) { if (!initialLocation.current) throw err; await rendition.display() }
        if (disposed) return
        setReady(true)
        publication.loaded.navigation.then(nav => { if (!disposed) setItems(flatten(nav.toc || [])) }).catch(() => {})
        publication.locations.generate(1600).then(() => {
          if (!disposed) { locationsReady = true; if (latest) progress(latest) }
        }).catch(() => {})
      } catch (err) { fail(err) }
    }
    void open()
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      resize.disconnect()
      navigate.current = () => {}
      renditionRef.current = null
      try { publication.destroy() } catch { /* an incomplete archive may already be disposed */ }
      element.replaceChildren()
    }
  }, [data, navigate])

  useEffect(() => {
    renditionRef.current?.themes.select(theme)
    renditionRef.current?.themes.fontSize(scale + '%')
  }, [theme, scale])

  const goto = async (href: string) => {
    if (!renditionRef.current || busy.current) return
    busy.current = true
    try { await renditionRef.current.display(href) } catch { setError('No se pudo abrir el capítulo.') } finally { busy.current = false }
  }
  return <div className="epub-layout">
    {tocOpen && <aside className="reader-toc"><h3>Índice</h3>{items.length ? items.map((item, index) =>
      <button key={index} className={chapter === item.href.split('#')[0] ? 'current' : ''} style={{paddingLeft: 12 + Math.min(item.depth, 5) * 12}} onClick={() => void goto(item.href)}>{item.label}</button>) : <p>No hay índice disponible.</p>}</aside>}
    <div className="epub-surface">
      {error && <div className="reader-message reader-overlay" role="alert"><h2>No se pudo leer el EPUB</h2><p>{error}</p></div>}
      {!error && !ready && <div className="reader-message reader-overlay" role="status">Preparando el EPUB…</div>}
      <div className="epub-page" ref={host} aria-label="Contenido del libro"/>
      <div className="reader-page-label" aria-live="polite">{ready && !error ? page || '\u00a0' : '\u00a0'}</div>
    </div>
  </div>
}
