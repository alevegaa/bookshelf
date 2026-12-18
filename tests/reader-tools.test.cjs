const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
const { Library } = require('../dist-electron/library')
const { bookGenres, genreName } = require('../dist-electron/genres')
const { emptyHistory, summarize } = require('../dist-electron/readingStats')
const { Dictionary, spanishMeanings } = require('../dist-electron/dictionary')
const { dictionaryWord, speechChunks, stripIndex, stripOffsets } = require('../dist-electron/readerTools')

test('a legacy catalog, edits and statistics share one label for each genre', async t => {
  const root = await mkdtemp(join(tmpdir(), 'bookshelf-genres-'))
  t.after(() => rm(root, {recursive:true, force:true}))
  const books = ['misterio', ' MISTERIO ', 'Misterio'].map((genre, index) => ({
    id:randomUUID(), genre, format:'pdf', status:'Leído', progress:100, finishedOn:'2025-01-02',
    title:'Libro ' + index, author:'Autor', addedAt:'2025-01-01T10:00:00Z',
    additionalGenres: ['misterio', 'fantasia', 'Fantasía', index ? 'MITOS   DEL MAR' : 'mitos del mar']
  }))
  await writeFile(join(root, 'catalog.json'), JSON.stringify({version:2, books, collections:[]}))
  const library = new Library(root)
  await library.init()
  for (const book of library.list()) {
    assert.equal(book.genre, 'Misterio')
    assert.deepEqual(book.additionalGenres, ['Fantasía', 'Mitos del mar'])
  }
  const stats = summarize(library.list(), emptyHistory(), 2025, '2025-01-03')
  assert.deepEqual(stats.genres.map(row => [row.label, row.books]), [['Fantasía',3], ['Misterio',3], ['Mitos del mar',3]])
  await library.update(books[0].id, {genre:'mitos DEL mar', additionalGenres:['Mitos del mar','Sin categoria','FANTASIA']})
  const reopened = new Library(root)
  await reopened.init()
  assert.deepEqual(bookGenres(reopened.list()[0]), ['Mitos del mar', 'Fantasía'])
  assert.equal(genreName('misterio canario'), 'Misterio canario')
  assert.equal(genreName('  CIENCIA   FICCION'), 'Ciencia ficción')
})

test('the dictionary accepts one word and rejects sentences, identifiers and URLs before networking', async () => {
  assert.equal(dictionaryWord('«Árbol», '), 'árbol')
  assert.equal(dictionaryWord('teórico-práctico'), 'teórico-práctico')
  const dictionary = new Dictionary(async () => assert.fail('Unexpected request'))
  for (const value of [null, 3, ['libro'], 'a'.repeat(65), 'un libro', '../local', 'https://example.com', 'x&param=z', '']) {
    await assert.rejects(dictionary.lookup(value), /una sola palabra/)
    assert.throws(() => dictionary.source(value))
  }
})

const article = `
<h2 id="Otro">Otro</h2><dl><dt>1</dt><dd>Otra lengua.</dd></dl>
<h2 id="Español">Español</h2><h4>Sustantivo <span>masculino</span></h4>
<dl><dt>1</dt><dd>Mi <a href="https://example.org">objeto</a><sup>1</sup> &amp; símbolo.</dd>
<dd><ul><li>Ejemplo</li></ul></dd>
<dt>2 Historia</dt><dd><style>.bad{}</style>Otra <script>bad()</script>acepción.</dd>
<dt>Ejemplos</dt><dd>Texto extra</dd></dl>
<h2 id="Français">Francés</h2><dl><dt>1</dt><dd>Otra lengua.</dd></dl>`

test('only Spanish numbered senses are returned, as plain text with a link to the original source', async () => {
  let calls = 0
  const dictionary = new Dictionary(async (url, init) => {
    calls++
    const request = new URL(url)
    assert.equal(request.origin, 'https://es.wiktionary.org')
    assert.equal(request.searchParams.get('page'), 'árbol')
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    assert.ok(init.signal)
    return Response.json({parse:{text:article}})
  })
  const entry = await dictionary.lookup('ÁRBOL')
  assert.deepEqual(entry.meanings, [
    {category:'Sustantivo masculino', definition:'Mi objeto & símbolo.'},
    {category:'Sustantivo masculino', definition:'Otra acepción.'}
  ])
  assert.equal(await dictionary.lookup('árbol'), entry)
  assert.equal(calls, 1)
  assert.equal(dictionary.source('Árbol'), 'https://es.wiktionary.org/wiki/%C3%A1rbol#Español')
  assert.throws(() => dictionary.source('otro'))
  assert.deepEqual(spanishMeanings('<h2 id="Inglés">Inglés</h2><dl><dt>1</dt><dd>Otro</dd></dl>'), [])
})

test('dictionary limits results and distinguishes missing words from failures', async () => {
  const responses = [
    new Response('', {status:429}), new Response('html'),
    new Response('{}', {headers:{'content-type':'application/json','content-length':'3000000'}}),
    Response.json({error:{code:'requestfailed'}}), Response.json({error:{code:'missingtitle'}})
  ]
  const dict = new Dictionary(async () => responses.shift())
  for (let i=0; i<4; i++) await assert.rejects(dict.lookup('palabra'), /Wikcionario/)
  assert.deepEqual(await dict.lookup('palabra'), {word:'palabra', meanings:[]})
  const many = '<h2 id="Español">Español</h2>' + '<dl><dt>1</dt><dd>Una palabra.</dd></dl>'.repeat(100)
  assert.equal(spanishMeanings(many).length, 12)
})

test('speech chunks preserve text order, prefer sentence breaks and never split surrogate pairs', () => {
  assert.deepEqual(speechChunks('  \n '), [])
  const sentence = 'Una página. ¿Y ahora? Otra frase.'
  const input = (sentence + ' ').repeat(34).trim()
  const chunks = speechChunks(input)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every(s => s.length <= 200 && /[.?]$/.test(s)))
  assert.equal(chunks.join(' '), input)
  const long = 'a'.repeat(199) + '📚' + 'z'.repeat(404)
  const split = speechChunks(long)
  assert.equal(split.join(''), long)
  assert.ok(split.every(s => s.length <= 200 && !/[\uD800-\uDBFF]$/.test(s)))
})

test('vertical reading maps positions to the correct page after zoom and image decoding', () => {
  const ratios = new Map([[0,.5],[1,2]])
  const starts = stripOffsets(4, 800, 720, ratios)
  assert.deepEqual(starts, [0,406,2012,3218,4424])
  assert.equal(stripIndex(starts, -1), 0)
  assert.equal(stripIndex(starts, 405), 0)
  assert.equal(stripIndex(starts, 406), 1)
  assert.equal(stripIndex(starts, 5000), 3)
  ratios.set(0, 3)
  const resized = stripOffsets(4, 1200, 720, ratios)
  const y = resized[1] + .75 * (resized[2] - resized[1])
  assert.equal(stripIndex(resized, y), 1)
  const tall = stripOffsets(3000, 2580, 900, new Map(Array.from({length:3000}, (_,i) => [i, 80])))
  assert(tall.at(-1) < 33_000_000)
  assert.equal(stripIndex(tall, tall.at(-1) - 1), 2999)
})

test('Windows voice requests keep plain text separate from the voice parameters and validate the waveform', () => {
  const {speechInput, validVoiceAudio} = require('../dist-electron/windowsSpeech')
  const text = '¡Qué día! "hola"\n<speak>No es marcado</speak>'
  assert.equal(speechInput(text, 'Voz local', 'es_ES'), 'Voz local\nes-ES\n' + text)
  for (const invalid of ['', 'a'.repeat(201), 1, null]) assert.throws(() => speechInput(invalid, 'Voz', 'es-ES'))
  assert.throws(() => speechInput(text, 'voz\nvoz', 'es'))
  assert.throws(() => speechInput(text, 'voz', 'es\nES'))
  const sample = Buffer.alloc(100)
  assert.equal(validVoiceAudio(sample), false)
  sample.write('RIFF', 0)
  sample.writeUInt32LE(92, 4)
  sample.write('WAVE', 8)
  assert.equal(validVoiceAudio(sample), true)
  assert.equal(validVoiceAudio(sample.subarray(0, 99)), false)
})
