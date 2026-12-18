// Run after building the renderer and creating the small, synthetic fixtures.
// Use a disposable Electron profile, including when a developer runs this locally.
const {app} = require('electron')
const {mkdtempSync, writeFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {Library} = require('../dist-electron/library')
const {sampleComic} = require('./comic-fixtures.cjs')
const root = mkdtempSync(join(tmpdir(), 'bookshelf-ui-'))
app.setPath('userData', root)
app.setPath('sessionData', root)
app.disableHardwareAcceleration()
// The test profile is unique, so it never needs the desktop instance lock.
app.requestSingleInstanceLock = () => true

async function checkReader() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const find = selector => document.querySelector(selector)
  async function until(fn, description) {
    for (let i=0; i<160; i++) {
      const match = await fn()
      if (match) return match
      await wait(50)
    }
    throw new Error('Timed out waiting for ' + description)
  }
  async function click(selector) {
    const button = await until(() => find(selector + ':enabled'), selector)
    button.click()
    await wait(40)
  }
  const action = label => click('button[aria-label="' + label + '"]')
  const page = () => find('.epub-page iframe')?.contentDocument
  await action('Logros')
  await until(() => document.querySelectorAll('.ach-card').length === 11, 'achievements')
  if (find('.ach-toast') || document.querySelectorAll('.ach-mystery').length !== 3) throw new Error('Unexpected unlocks on startup')
  await click('button[title="Todos los libros"]')
  await action('Detalles')
  await until(() => find('select[aria-label="Género"]') && find('select[aria-label="Otros géneros"]'), 'genre selectors')
  await action('Cerrar')
  await action('Leer EPUB')
  await until(() => page()?.querySelector('p') && find('.reader-tools button[aria-label="Marcar esta página"]:enabled'), 'EPUB')
  await action('Modo concentración')
  await until(() => find('.reader-focus') && !find('.reader-top'), 'focus mode')
  await action('Salir del modo concentración')
  await action('Lectura en voz alta')
  await until(() => find('.narration-popover'), 'voice controls')
  await wait(800)
  const local = window.speechSynthesis?.getVoices().filter(v => v.localService) ?? []
  if (local.length && !find('.narration-popover select')) throw new Error('Local voices missing in the reader')
  let nativeSpeech = 'no local voices'
  if (local.length) {
    // Exercise the native event path silently when this host has audio support.
    nativeSpeech = await new Promise(resolve => {
      const probe = new SpeechSynthesisUtterance('BookShelf')
      probe.voice = local[0]
      probe.lang = local[0].lang
      probe.volume = 0
      const timeout = setTimeout(() => { resolve('no response'); speechSynthesis.cancel() }, 5000)
      probe.onend = () => { clearTimeout(timeout); resolve('completed') }
      probe.onerror = e => { clearTimeout(timeout); resolve(e.error) }
      speechSynthesis.speak(probe)
    })
  }
  let audioEvidence = 'not Windows'
  if (window.bookshelf.renderVoice) {
    const wav = await window.bookshelf.renderVoice('Esta es una prueba de voz.', local[0]?.name || 'Windows', local[0]?.lang || 'es-ES')
    const decoded = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(wav)
    if (decoded.duration < .2 || !decoded.getChannelData(0).some(sample => Math.abs(sample) > .005)) {
      throw new Error('Empty synthesized audio')
    }
    audioEvidence = decoded.duration.toFixed(2) + ' s non-silent audio'
  }
  await action('Cerrar controles de voz')
  const paragraph = await until(() => page()?.querySelector('p'), 'paragraph')
  const range = paragraph.ownerDocument.createRange()
  range.setStart(paragraph.firstChild, 0)
  range.setEnd(paragraph.firstChild, 5)
  paragraph.ownerDocument.getSelection().addRange(range)
  await action('Verde')
  await until(() => find('.selection-tools button'), 'word tools')
  const highlight = await until(() => [...document.querySelectorAll('.mark-actions button')].find(btn => btn.textContent.trim() === 'Subrayar'), 'highlight')
  highlight.click()
  await until(() => {
    const entries = page()?.defaultView?.CSS.highlights.get('bookshelf-green')
    return entries && [...entries][0]?.toString() === 'Texto'
  }, 'highlight on selected word')
  await action('Diccionario')
  await until(() => find('.dictionary-panel input'), 'dictionary without automatic lookup')
  await action('Biblioteca')
  await action('Leer PDF')
  await until(() => find('.textLayer span'), 'PDF text layer')
  await action('Marcar esta página')
  await until(() => find('.saved-mark-link'), 'PDF bookmark')
  await action('Biblioteca')
  await action('Leer CBR')
  await until(() => find('.comic-page'), 'comic cover')
  await action('Ajustes de lectura')
  await action('Vista de página')
  const vertical = await until(() => [...document.querySelectorAll('.setting-option')].find(btn => btn.textContent.includes('vertical')), 'continuous mode')
  vertical.click()
  await until(() => find('.comic-strip img'), 'vertical page')
  await action('Cerrar ajustes')
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'End'}))
  await until(() => find('.reader-page-jump input')?.value === '5' && find('.comic-strip img[alt="Página 5"]'), 'last page')
  await until(async () => (await window.bookshelf.listBooks()).some(b => b.format === 'cbr' && b.status === 'Leído'), 'saved final page')
  if (find('.ach-toast')) throw new Error('Achievement toast interrupted reading')
  await action('Biblioteca')
  await until(() => find('.ach-toast')?.textContent.includes('Primer capítulo'), 'first book achievement after closing reader')
  await action('Ver logros · Primer capítulo')
  await until(() => find('.ach-card.earned')?.textContent.includes('Primer capítulo'), 'unlocked badge')
  return {localVoices:local.length, nativeSpeech, audioEvidence}
}

async function start() {
  const library = new Library(join(root, 'library'))
  await library.init()
  const comic = join(root, 'fixture.cbr')
  writeFileSync(comic, sampleComic().archive)
  const {books, errors} = await library.import([join(__dirname, 'fixtures/sample.epub'), join(__dirname, 'fixtures/sample.pdf'), comic])
  if (errors.length || books.length !== 3) throw new Error('Check fixtures: ' + errors.join(', '))
  const repeated = await library.import([join(__dirname, 'fixtures/sample.pdf')])
  if (repeated.books.length !== 3 || repeated.duplicates.length !== 1) throw new Error('Duplicate import was not prevented')
  for (const book of books) await library.applyMetadata(book.id, {title:book.format.toUpperCase(), author:'BookShelf'}, null)
  app.once('browser-window-created', (_event, win) => {
    win.webContents.once('did-finish-load', async () => {
      try {
        const result = await win.webContents.executeJavaScript('(' + checkReader.toString() + ')()', true)
        console.log('Verified reader UI for EPUB, PDF and CBR. Local voices detected:', result.localVoices, 'Native speech:', result.nativeSpeech, 'Offline audio:', result.audioEvidence)
        app.exit(0)
      } catch (error) { fail(error) }
    })
  })
  require('../dist-electron/main')
}
function fail(error) {
  console.error(error)
  app.exit(1)
}
setTimeout(() => fail(new Error('Reader UI did not finish in one minute')), 60000).unref()
start().catch(fail)
