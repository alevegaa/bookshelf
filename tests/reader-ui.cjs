// Run after building the renderer and creating the small, synthetic fixtures.
// Use a disposable Electron profile, including when a developer runs this locally.
const {app, dialog, BrowserWindow} = require('electron')
const {mkdtempSync, readFileSync, writeFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {Library} = require('../dist-electron/library')
const {sampleComic, rar4, cbz} = require('./comic-fixtures.cjs')
const root = mkdtempSync(join(tmpdir(), 'bookshelf-ui-'))
app.setPath('userData', root)
app.setPath('sessionData', root)
app.disableHardwareAcceleration()
// The test profile is unique, so it never needs the desktop instance lock.
app.requestSingleInstanceLock = () => true

async function checkReader() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const find = selector => document.querySelector(selector)
  async function until(fn, description, attempts=160) {
    for (let i=0; i<attempts; i++) {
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
  const fill = (selector, value) => {
    const input = find(selector)
    Object.getOwnPropertyDescriptor(input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(input,value)
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  const page = () => find('.epub-page iframe')?.contentDocument
  await action('Logros')
  await until(() => document.querySelectorAll('.ach-card').length === 11, 'achievements')
  if (find('.ach-toast') || document.querySelectorAll('.ach-mystery').length !== 3) throw new Error('Unexpected unlocks on startup')
  await click('button[title="Todos los libros"]')
  await action('Detalles')
  await until(() => find('select[aria-label="Género"]') && find('select[aria-label="Otros géneros"]'), 'genre selectors')
  await action('Cerrar')
  await action('Buscar en libros')
  const searchLibrary=async(query,images)=>{
    const box=find('.content-search input[type=checkbox]')
    if(box.checked!==images)box.click()
    fill('.passage-input input',query)
    await click('.passage-input .primary-btn')
    await until(()=>find('.passage-status')?.textContent.includes('Búsqueda terminada'),query,700)
    if(find('.passage-results details'))throw new Error('Incomplete library search for '+query)
    return [...document.querySelectorAll('.passage')]
  }
  fill('.passage-input input','bosque')
  await click('.passage-input .primary-btn')
  await click('.passage-input .tool-btn')
  await until(()=>find('.passage-input .primary-btn')&&find('.passage-status')?.textContent.includes('Búsqueda detenida'),'cancel search without submitting again')
  const chapters=await searchLibrary('texto de ejemplo',false)
  if(chapters.length!==2)throw new Error('Missing EPUB sections')
  chapters[1].click()
  await until(()=>page()?.querySelector('h1')?.textContent==='Segunda parte' && find('.consult-banner'), 'EPUB result at its source')
  await action('Resultados')
  const last=await searchLibrary('segundA   PÁGINA',false)
  if(last.length!==1)throw new Error('Missing PDF text')
  last[0].click()
  await until(()=>find('.reader-page-jump input')?.value==='2' && find('.textLayer span'),'preview final page')
  await action('Resultados')
  const images=await searchLibrary('Bosque',true)
  if(images.length!==2 || !images.every(row=>row.textContent.includes('OCR'))) throw new Error('Local OCR did not read both comics')
  if((await window.bookshelf.listBooks()).some(b=>b.lastReadAt||b.status!=='Pendiente'))throw new Error('Searching changed reading progress')
  await click('button[title="Todos los libros"]')
  await action('Leer EPUB')
  await until(() => page()?.querySelector('p') && find('.reader-tools button[aria-label="Marcar esta página"]:enabled'), 'EPUB')
  await action('Sonidos ambientales')
  for(let n=1;n<=4;n++){
    await click('.strip-scenes button:nth-child('+n+')')
    if(!find('.strip-scenes button:nth-child('+n+')[aria-pressed=true]')||find('.strip-options [role=alert]')) throw new Error('Sound unavailable')
  }
  await click('.stop-ambience')
  await action('Cerrar panel')
  await action('Paso de página')
  await click('.strip-effects button:nth-child(2)')
  await action('Cerrar panel')
  await action('Modo de estudio')
  await until(() => find('.study-dialog[open]'), 'timer setup inside the reader')
  await click('.study-presets button:nth-child(2)')
  if (find('#study-study').value !== '50' || find('#study-rest').value !== '10') throw new Error('Bad study preset')
  fill('#study-study','23')
  fill('#study-rest','7')
  fill('#study-rounds','3')
  await until(() => find('.study-summary strong')?.textContent === '1 h 30 min', 'custom schedule')
  await click('.study-options label:last-child input')
  await click('.study-dialog .primary-btn')
  await until(() => find('.study-float[data-phase=study] .study-ring'), 'running timer')
  await action('Modo concentración')
  await until(() => find('.reader-focus') && !find('.reader-top'), 'focus mode')
  if (!find('.study-bubble').checkVisibility({visibilityProperty:true})) throw new Error('Timer hidden in focus mode')
  await action('Controles del temporizador')
  await click('.study-actions button')
  await until(() => find('.study-float[data-paused=true]'), 'paused timer')
  await click('.study-actions button')
  await until(() => find('.study-float[data-paused=false]'), 'resumed timer')
  await click('.study-pin')
  await until(async () => {
    const s = await window.bookshelf.getStudy()
    return s?.pinned && s.deadline===null
  }, 'pause from the external timer', 600)
  await window.bookshelf.pinStudy(false)
  await until(() => find('.study-float[data-paused=true]'), 'back from desktop timer')
  await action('Controles del temporizador')
  await click('.study-actions button')
  await until(() => find('.study-float[data-paused=false]'), 'resumed timer in BookShelf')
  await action('Saltar intervalo')
  await until(() => find('.study-float[data-phase=rest] [role=timer]'), 'rest countdown')
  if ((await window.bookshelf.getStudy()).plan.rest !== 7) throw new Error('Wrong rest duration')
  await action('Saltar intervalo')
  await until(() => find('.study-bubble small')?.textContent === '2 / 3', 'second study cycle')
  await action('Terminar sesión')
  await until(() => !find('.study-bubble'), 'stopped timer')
  await action('Modo de estudio')
  await until(() => find('.study-dialog[open]') && find('.reader-focus'), 'setup without leaving focus mode')
  await action('Cerrar modo de estudio')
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
  await action('Crear tarjeta desde anotación')
  await until(() => find('.learn-dialog textarea'), 'card editor')
  if (document.querySelectorAll('.learn-dialog textarea')[1].value!=='Texto') throw new Error('Highlighted text was not copied')
  fill('.learn-dialog textarea','¿Qué palabra está subrayada?')
  await click('.learn-dialog .solid')
  await until(() => !find('.learn-dialog'), 'flashcard saved')
  await action('Diccionario')
  await until(() => find('.dictionary-panel input'), 'dictionary without automatic lookup')
  await action('Biblioteca')
  await click('.sidebar button[title="Modo de estudio"]')
  await until(() => find('#study-study')?.value === '23' && find('#study-rest')?.value === '7'
    && find('#study-rounds')?.value === '3', 'study preferences retained in library')
  await action('Cerrar modo de estudio')
  await click('.sidebar button[title="Centro de estudio"]')
  await until(() => find('.lc-review-count strong')?.textContent==='1','due flashcard')
  await click('.lc-review-count + button')
  await click('.lc-flash + button')
  await click('.lc-ratings button:nth-child(3)')
  await click('.lc-finish button')
  const learning=await window.bookshelf.getLearning()
  if (learning.materials[0].interval!==1 || !learning.materials[0].sourceId) throw new Error('Missing schedule or source')
  const source=find('.lc-source select')
  const pdf=(await window.bookshelf.listBooks()).find(b=>b.format==='pdf')
  source.value=pdf.id
  source.dispatchEvent(new Event('change',{bubbles:true}))
  await click('.lc-source button')
  await until(() => find('.reader-purpose[aria-pressed=true]') && find('.textLayer span'), 'study session')
  find('.reader-page-jump input').focus()
  fill('.reader-page-jump input','2')
  find('.reader-page-jump input').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  await until(async()=> (await window.bookshelf.listBooks()).find(b=>b.id===pdf.id).studyLocation?.page===2,'last page in study mode')
  const marked=(await window.bookshelf.listBooks()).find(b=>b.id===pdf.id)
  if (marked.status!=='Pendiente'||marked.progress!==0||marked.location||marked.lastReadAt||marked.finishedOn) throw new Error('Study changed leisure state')
  await action('Centro de estudio')
  await click('button[title="Todos los libros"]')
  await action('Leer PDF')
  await until(() => find('.textLayer span'), 'PDF text layer')
  if (find('.reader-page-jump input').value!=='1' || !find('.reader-purpose[aria-pressed=false]')) throw new Error('Study replaced leisure position')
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
  await action('Nueva colección')
  await action('Inteligente')
  fill('.collection-name-label input','Cómics ZIP')
  const field = find('[aria-label="Campo 1"]')
  field.value = 'format'
  field.dispatchEvent(new Event('change',{bubbles:true}))
  await until(() => ['EPUB','PDF','CBR','CBZ','MOBI','AZW3','TXT','FB2'].every(
    format=>[...document.querySelectorAll('[aria-label="Valor 1"] option')].some(option=>option.value===format)), 'format choices')
  const value = find('[aria-label="Valor 1"]')
  value.value = 'CBZ'
  value.dispatchEvent(new Event('change',{bubbles:true}))
  await until(() => find('.smart-preview strong')?.textContent === 'CBZ', 'smart preview')
  await click('.collection-save-actions .primary-btn')
  await until(() => find('.collection-nav-item.active') && document.querySelectorAll('.book-card').length === 1, 'smart membership')
  await action('Leer CBZ')
  await until(() => find('.comic-strip img'), 'CBZ with the saved comic settings')
  await action('Marcar esta página')
  await until(async () => (await window.bookshelf.listBooks()).find(b=>b.format==='cbz').annotations?.[0]?.location.kind==='cbz', 'CBZ bookmark')
  await action('Biblioteca')
  await click('button[title="Todos los libros"]')
  const finishedBook=await until(()=>[...document.querySelectorAll('.book-card')].find(el=>el.querySelector('.book-title')?.textContent==='CBR'),'finished comic')
  finishedBook.querySelector('.more-btn').click()
  await click('.book-readings .tool-btn')
  await until(()=>find('.comic-strip img') && find('.reader-page-jump input')?.value==='1','reread on first page')
  await until(async()=> (await window.bookshelf.listBooks()).some(b=>b.format==='cbr'&&b.previousReads?.length===1 && b.status==='En lectura'),'preserved completion on reread')
  await action('Biblioteca')
  await click('button[title="Estadísticas"]')
  await click('.stats-heading button.tool-btn')
  await until(()=>find('.activity-history')?.textContent.includes('CBR'),'reread history')
  await action('Organizar')
  await click('.org-head .primary-btn')
  fill('.org-dialog input[name=name]', 'Serie de prueba')
  fill('.org-dialog input[name=number]', '3')
  await click('.org-dialog .primary-btn')
  await until(()=>find('.org-series h2')?.textContent==='Serie de prueba', 'series editing')
  await action('Añadir a deseos, tomo 2')
  await until(()=>find('.org-missing button[disabled]') && !find('.org-body').disabled, 'saved missing volume')
  await click('.org-tabs button:nth-child(2)')
  await until(()=>find('.org-row b')?.textContent==='Serie de prueba · Tomo 2', 'wishlist')
  await click('.org-tabs button:nth-child(4)')
  await until(()=>find('.org-files'), 'folder inbox')
  await click('.org-tabs button:nth-child(3)')
  await until(()=>find('.org-body .empty'), 'empty trash')
  const settings = await until(() => [...document.querySelectorAll('.sidebar button:enabled')].find(btn=>btn.textContent.includes('Configuración')), 'settings')
  settings.click()
  await click('.theme-custom-head button')
  fill('.theme-fields input','Prueba')
  fill('[aria-label="Acento en hexadecimal"]','#c484ff')
  await click('.theme-editor-actions .primary-btn')
  await until(() => find('.app-shell[data-custom-theme]') && document.querySelectorAll('.theme-card').length === 6, 'saved custom theme and six presets')
  if (getComputedStyle(find('.app-shell')).getPropertyValue('--accent').trim() !== '#c484ff') throw new Error('Custom accent not applied')
  await click('#tab-export')
  await click('#panel-export input[aria-label="JSON"]')
  await click('#panel-export .primary-btn')
  await until(() => find('#panel-export [role="status"]'), 'catalog export')
  return {localVoices:local.length, nativeSpeech, audioEvidence}
}

async function start() {
  const library = new Library(join(root, 'library'))
  await library.init()
  const comic = join(root, 'fixture.cbr')
  const {pages} = sampleComic()
  // Render a real word rather than trusting an OCR mock or requiring a network.
  await app.whenReady()
  const keepAlive=()=>{}
  app.on('window-all-closed',keepAlive)
  const fixture=new BrowserWindow({show:false,webPreferences:{sandbox:true}})
  await fixture.loadURL('about:blank')
  const png=await fixture.webContents.executeJavaScript(`(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=760; canvas.height=270
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white';ctx.fillRect(0,0,760,270)
    ctx.fillStyle='black';ctx.font='72px Arial, sans-serif';ctx.fillText('El bosque verde',66,148)
    return canvas.toDataURL('image/png').split(',')[1]
  })()`)
  fixture.destroy()
  app.off('window-all-closed',keepAlive)
  pages[1]=Buffer.from(png,'base64')
  writeFileSync(comic,rar4(pages.map((page,i)=>['pages/'+(i+1)+'.png',page])))
  const zip = join(root,'fixture.cbz')
  writeFileSync(zip,await cbz(pages.map((page,i)=>['pages/'+(i+1)+'.png',page])))
  const output = join(root,'catalog-export.json')
  dialog.showSaveDialog = async () => ({canceled:false,filePath:output})
  const {books, errors} = await library.import([join(__dirname, 'fixtures/sample.epub'), join(__dirname, 'fixtures/sample.pdf'), comic, zip])
  if (errors.length || books.length !== 4) throw new Error('Check fixtures: ' + errors.join(', '))
  const repeated = await library.import([join(__dirname, 'fixtures/sample.pdf')])
  if (repeated.books.length !== 4 || repeated.duplicates.length !== 1) throw new Error('Duplicate import was not prevented')
  for (const book of books) await library.applyMetadata(book.id, {title:book.format.toUpperCase(), author:'BookShelf'}, null)
  app.on('browser-window-created', (_event, panel) => {
    const opened = Date.now()
    const trace = event => console.log('Window', panel.id, event, Date.now() - opened, 'ms')
    panel.webContents.once('dom-ready', () => trace('DOM ready'))
    panel.webContents.once('did-fail-load', (_, code, reason) => trace(reason + ' ' + code))
    panel.webContents.once('render-process-gone', (_, details) => trace(details.reason))
    panel.webContents.once('did-finish-load',async()=>{
      trace('loaded')
      if (!panel.webContents.getURL().endsWith('#timer')) return
      try {
        if (process.platform==='win32' && !panel.isAlwaysOnTop()) throw new Error('External timer not pinned')
        await panel.webContents.executeJavaScript(`(async()=>{
          if (window.bookshelf || !window.studyFloat) throw new Error('External timer bridge must be isolated')
          for(let i=0;i<80;i++) {
            const button=document.querySelector('.float-tools button[title="Pausar"]')
            if (button) { button.click(); return }
            await new Promise(resolve=>setTimeout(resolve,50))
          }
          throw new Error('Missing external controls')
        })()`,true)
      } catch(error) {fail(error)}
    })
  })
  app.once('browser-window-created', (_event, win) => {
    win.webContents.once('did-finish-load', async () => {
      try {
        const result = await win.webContents.executeJavaScript('(' + checkReader.toString() + ')()', true)
        const exported = JSON.parse(readFileSync(output,'utf8'))
        if (exported.books.length!==4 || exported.collections[0]?.bookIds.length!==1 || exported.books.some(b=>'annotations' in b)) {
          throw new Error('Unexpected public catalog contents')
        }
        console.log('Verified offline content search and OCR, preview, ambience controls, rereading history, separate study and reading modes, linked flashcards, spaced review, external timer, smart collections, JSON export, themes and reader UI for EPUB, PDF, CBR and CBZ. Local voices detected:', result.localVoices, 'Native speech:', result.nativeSpeech, 'Offline audio:', result.audioEvidence)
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
setTimeout(() => fail(new Error('Reader UI did not finish in two minutes')), 120000).unref()
start().catch(fail)
