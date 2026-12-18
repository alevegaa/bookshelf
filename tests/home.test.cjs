const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { homeSections, randomBook } = require('../dist-electron/home.js')
const { emptyHistory } = require('../dist-electron/readingStats.js')
const { Library } = require('../dist-electron/library.js')

const today = '2026-03-29'
const at = time => Date.parse(today + 'T' + time)
const ids = books => books.map(book => book.id)
const added = (id, day, extra = {}) => ({
  id, addedAt: '2026-03-' + day + 'T09:00:00Z', status: 'En lectura', ...extra
})

test('home orders shelves separately and leaves library order unchanged', () => {
  const books = Object.freeze([
    added('new', 20, { favorite: true, status: 'Pendiente' }),
    added('started', 21),
    added('done', 19, { status: 'Leído', favorite: true }),
    added('older', 15, { status: 'Pendiente' })
  ])
  const { recent, reading, favorites, pending, activity } = homeSections(books, emptyHistory(), today)
  assert.deepEqual(ids(recent), ['started', 'new', 'done', 'older'])
  assert.deepEqual(ids(reading), ['started'])
  assert.deepEqual(ids(favorites), ['new', 'done'])
  assert.deepEqual(ids(pending), ['new', 'older'])
  assert.deepEqual(activity, [])
})

test('the most recent position wins within a day with a fallback for older libraries', () => {
  const books = [
    added('earlier', 20, { lastReadAt: at('09:30') }),
    added('later', 19, { lastReadAt: at('11:30') }),
    added('yesterday', 22), added('legacy', 18), added('unknown', 21)
  ]
  const history = emptyHistory()
  for (const book of books.slice(0, 4)) {
    const day = book.id === 'yesterday' ? '2026-03-28' : today
    history.byBook[book.id] = { [day]: { ms: 3100, pages: ['3'] } }
  }
  const { reading, activity } = homeSections(books, history, today)
  assert.deepEqual(ids(reading), ['later', 'earlier', 'legacy', 'yesterday', 'unknown'])
  assert.deepEqual(ids(activity.map(item => item.book)), ['later', 'earlier', 'legacy', 'yesterday'])
})

test('activity combines a finish and reading, includes manual finishes and shows only five recent days per feed', () => {
  const read = added('read', 15, { status: 'Leído', finishedOn: today })
  const manual = added('manual', 14, { status: 'Leído', finishedOn: '2026-03-28' })
  const history = emptyHistory()
  history.byBook.read = { [today]: { ms: 123000, pages: ['5', '7'] }, '2026-03-27': { ms: 0, pages: [] } }
  for (const day of [22, 23, 24, 25, 26, 30]) {
    history.byBook.read['2026-03-' + day] = { ms: 60000, pages: [] }
  }
  history.byBook.removed = { [today]: { ms: 60000, pages: ['2'] } }
  const { activity } = homeSections([read, manual], history, today)
  assert.deepEqual(activity.map(item => item.day), [today, '2026-03-28', '2026-03-26', '2026-03-25', '2026-03-24'])
  assert.deepEqual(activity[0], { book: read, day: today, finished: true, pages: 2, ms: 123000 })
  assert.deepEqual(activity[1], { book: manual, day: '2026-03-28', finished: true, pages: 0, ms: 0 })
  assert.equal(activity[2].finished, false)
  assert.equal(homeSections([manual], history, today).activity.length, 1)
})

test('an empty or single-book home works and another random pick skips the displayed book', () => {
  assert.deepEqual(homeSections([], emptyHistory(), today), {recent: [], reading: [], favorites: [], pending: [], activity: []})
  assert.equal(randomBook([]), undefined)
  const books = [added('a', 14), added('b', 15), added('c', 16)]
  assert.equal(randomBook([books[0]], 'a'), books[0])
  assert.equal(randomBook(books.slice(0, 2), 'a'), books[1])
  for (const { id } of books) {
    const pick = randomBook(books, id)
    assert.ok(books.includes(pick))
    assert.notEqual(pick.id, id)
  }
})

test('only valid reading positions persist a timestamp, independent of reading statistics', async t => {
  const root = await mkdtemp(join(tmpdir(), 'bookshelf-home-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = join(root, 'sample.pdf')
  await writeFile(file, '%PDF-1.4\n')
  const folder = join(root, 'library')
  const library = new Library(folder)
  await library.init()
  const { books: [{ id }] } = await library.import([file])
  const invalid = await library.update(id, { lastReadAt: 12345, location: { kind: 'pdf', page: -1 } })
  assert.equal(invalid.lastReadAt, undefined)
  const before = Date.now()
  const book = await library.update(id, { status: 'En lectura', location: { kind: 'pdf', page: 1 } })
  assert.ok(book.lastReadAt >= before && book.lastReadAt <= Date.now())
  await library.update(id, { favorite: true, lastReadAt: 9999 })
  const reload = new Library(folder)
  await reload.init()
  assert.equal(reload.list()[0].lastReadAt, book.lastReadAt)
  assert.deepEqual(await reload.getReadingHistory(), emptyHistory())
  const catalog = [{ ...book, lastReadAt: 'invalid' }]
  await writeFile(join(folder, 'catalog.json'), JSON.stringify(catalog))
  await reload.init()
  assert.equal(reload.list()[0].lastReadAt, undefined)
})
