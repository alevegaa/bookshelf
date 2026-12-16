import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Book } from '../../electron/types'
import type { SavePosition } from './Reader'

GlobalWorkerOptions.workerSrc = workerUrl

interface Props {
  book: Book; data: ArrayBuffer; scale: number
  navigate: MutableRefObject<(direction: -1 | 1) => void>; onPosition: SavePosition
}

export function PdfReader({ book, data, scale, navigate, onPosition }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [document, setDocument] = useState<PDFDocumentProxy>()
  const initialPage = useRef(book.location?.kind === 'pdf' ? book.location.page : 1)
  const [page, setPage] = useState(initialPage.current)
  const [width, setWidth] = useState(800)
  const [error, setError] = useState('')
  const [rendering, setRendering] = useState(true)
  const save = useRef(onPosition)
  save.current = onPosition

  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(Math.max(200, element.clientWidth - 64)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let active = true
    // PDF.js transfers the input to its worker, so keep the original buffer intact.
    const task = getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false, enableXfa: false })
    task.promise.then(pdf => {
      if (active) { setPage(Math.min(pdf.numPages, initialPage.current)); setDocument(pdf) }
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'PDF no compatible o protegido.') })
    return () => { active = false; void task.destroy().catch(() => {}) }
  }, [data])

  useEffect(() => {
    navigate.current = direction => { if (document) setPage(value => Math.min(document.numPages, Math.max(1, value + direction))) }
    return () => { navigate.current = () => {} }
  }, [document, navigate])

  useEffect(() => {
    if (!document) return
    let active = true
    let renderingTask: RenderTask | undefined
    setRendering(true)
    const render = async () => {
      try {
        const pdfPage = await document.getPage(page)
        if (!active || !canvasRef.current) return
        const raw = pdfPage.getViewport({ scale: 1 })
        const fitScale = Math.min(1.6, width / raw.width) * scale / 100
        const viewport = pdfPage.getViewport({ scale: fitScale })
        // Avoid allocating enormous canvases for unusually large documents.
        const pixels = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16000000 / (viewport.width * viewport.height)))
        const canvas = canvasRef.current
        canvas.width = Math.max(1, Math.floor(viewport.width * pixels))
        canvas.height = Math.max(1, Math.floor(viewport.height * pixels))
        canvas.style.width = Math.round(viewport.width) + 'px'
        canvas.style.height = Math.round(viewport.height) + 'px'
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No se puede dibujar el documento.')
        renderingTask = pdfPage.render({ canvasContext: context, viewport, transform: [pixels, 0, 0, pixels, 0, 0] })
        await renderingTask.promise
        if (active) {
          setRendering(false)
          const percentage = Math.round(page / document.numPages * 100)
          save.current({ location: { kind: 'pdf', page }, progress: percentage, status: page === document.numPages ? 'Leído' : 'En lectura' })
        }
      } catch (err) {
        if (active) { setRendering(false); setError(err instanceof Error ? err.message : 'No se pudo dibujar la página.') }
      }
    }
    void render()
    return () => { active = false; renderingTask?.cancel() }
  }, [document, page, scale, width])
  useEffect(() => { viewportRef.current?.scrollTo({ top: 0, left: 0 }) }, [page])

  return <div className="pdf-layout">
    <div ref={viewportRef} className="pdf-viewport">
      {error ? <div className="reader-message" role="alert"><h2>No se pudo leer el PDF</h2><p>{error}</p></div> : <>
        {rendering && <p className="reader-loading" role="status">Cargando página…</p>}
        <canvas ref={canvasRef} className="pdf-page" aria-label={'Página ' + page}/>
      </>}
    </div>
    {document && !error && <div className="reader-page-label"><label>Ir a la página <input type="number" min={1} max={document.numPages} value={page} onChange={event => { const n = Number(event.target.value); if (Number.isInteger(n) && n >= 1 && n <= document.numPages) setPage(n) }}/></label> de {document.numPages}</div>}
  </div>
}
