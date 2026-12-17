const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdir, mkdtemp, writeFile, readFile, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { Library } = require('../dist-electron/library.js')
const { ReadingSession } = require('../dist-electron/readingSession.js')
const { emptyHistory, localDay, parseHistory, summarize, validDay, yearsWithData } = require('../dist-electron/readingStats.js')

const entry = (ms, ...pages) => ({ ms, pages })
const book = (id, author, genre, finishedOn) => ({
  id, author, genre, finishedOn, status: finishedOn ? 'Leído' : 'En lectura', format: 'pdf'
})

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'bookshelf-activity-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = join(root, 'library')
  const library = new Library(folder)
  await library.init()
  const file = join(root, 'sample.pdf')
  await writeFile(file, '%PDF-1.4\n')
  const { books: [{ id }] } = await library.import([file])
  return { root, folder, library, id }
}

test('ignores fast skips, pauses in the background and stops after five idle minutes', () => {
  const events = []
  const clock = new ReadingSession((id, day, value) => events.push([id, day, value]))
  const t = new Date(2024, 4, 1, 12).getTime()
  clock.focus(true, t)
  clock.show('a', ['1'], t)
  clock.show('a', ['90', '91'], t + 2000)
  clock.show('a', ['90', '91'], t + 3200)
  clock.flush(t + 5500)
  clock.focus(false, t + 7000)
  clock.interact(t + 10000)
  clock.flush(t + 12000)
  assert.deepEqual(events, [
    ['a', '2024-05-01', entry(3500, '90', '91')],
    ['a', '2024-05-01', entry(1500)]
  ])
  clock.focus(true, t + 20000)
  clock.flush(t + 900000)
  clock.interact(t + 950000)
  clock.show('a', [], t + 954000)
  clock.flush(t + 999999)
  assert.deepEqual(events.slice(2).map(row => row[2]), [entry(300000, '90', '91'), entry(4000, '90', '91')])
})

test('splits time at local midnight without double counting a page or a checkpoint', () => {
  const events = []
  const clock = new ReadingSession((_id, day, value) => events.push([day, value]))
  const start = new Date(2024, 11, 31, 23, 59, 58).getTime()
  clock.focus(true, start)
  clock.show('epub', ['0:1'], start)
  clock.flush(start + 2500)
  clock.flush(start + 5000)
  clock.flush(start + 5000)
  clock.show('epub', [], start + 6000)
  assert.deepEqual(events, [
    ['2024-12-31', entry(2000)], ['2025-01-01', entry(3000, '0:1')], ['2025-01-01', entry(1000)]
  ])
})

test('aggregates unique titles by year, month, author and genre and counts each active day once', () => {
  const books = [
    book('a', 'Ana', 'Historia', '2024-02-29'),
    { ...book('b', ' ANA ', 'Cómic y manga', '2024-03-01'), format: 'epub' },
    book('c', 'Autor desconocido', 'Sin categoría', '2023-12-01'),
    { ...book('d', 'Otro', 'Historia'), status: 'Leído' }
  ]
  const history = { goals: { 2024: 5 }, byBook: {
    a: { '2024-02-28': entry(6000, '1'), '2024-02-29': entry(9000, '1', '2') },
    b: { '2024-02-29': entry(10000, '0:1', '1:1'), '2024-03-01': entry(7000, '2:1') },
    c: { '2023-12-31': entry(4500, '1'), '2024-03-01': entry(4000, '2') }
  } }
  const stats = summarize(books, history, 2024, '2024-03-02')
  assert.equal(stats.months.length, 12)
  assert.deepEqual(stats.months[1], { finished: 1, ms: 25000, pages: 5 })
  assert.deepEqual(stats.months[2], { finished: 1, ms: 11000, pages: 2 })
  assert.equal(stats.finished, 2)
  assert.equal(stats.goal, 5)
  assert.equal(stats.undated, 1)
  assert.equal(stats.ms, 36000)
  assert.equal(stats.pages, 7)
  assert.equal(stats.epubPages, 3)
  assert.equal(stats.activeDays, 3)
  assert.equal(stats.average, 7 / 3)
  assert.equal(stats.calendarAverage, 7 / 62)
  assert.equal(stats.best, 3)
  assert.equal(stats.bestStart, '2024-02-28')
  assert.equal(stats.bestEnd, '2024-03-01')
  assert.equal(stats.firstFinished.date, '2024-02-29')
  assert.equal(stats.streak, 3)
  assert.equal(stats.longestRead.book.id, 'b')
  assert.deepEqual(stats.authors, [{label:'Ana', books:2, pages:6}])
  assert.deepEqual(stats.genres.map(row => row.label), ['Cómic y manga', 'Historia'])
  assert.deepEqual(yearsWithData(books, history, '2026-01-01'), [2026, 2025, 2024, 2023])
  const empty = summarize(books, history, 2025, '2025-03-01')
  assert.equal(empty.finished + empty.activeDays + empty.streak + empty.best + empty.average, 0)
  assert.equal(empty.longestRead, undefined)
})

test('streak spans years, expires after a missed day, and survives clock changes', () => {
  const books = [book('a', 'A', 'G')]
  const dates = ['2023-12-30','2023-12-31','2024-01-01','2024-01-02','2024-03-30','2024-03-31','2024-04-01']
  const history = { goals: {}, byBook: { a: Object.fromEntries(dates.map(date => [date, entry(4000, '1')])) } }
  const result = day => summarize(books, history, 2024, day)
  assert.equal(result('2024-01-02').streak, 4)
  assert.equal(result('2024-01-03').best, 2)
  assert.equal(result('2024-01-04').streak, 0)
  assert.equal(result('2024-04-01').best, 3)
  assert.equal(result('2024-04-01').streak, 3)
})

test('dates completion once, supports manual corrections and does not invent a date for old books', async t => {
  const { library, id, folder } = await setup(t)
  const finish = { location: {kind:'pdf', page:12}, status:'Leído', progress:100 }
  assert.equal((await library.update(id, finish)).finishedOn, localDay())
  await library.update(id, {finishedOn:'2020-02-29'})
  const back = await library.update(id, {location:{kind:'pdf',page:3}, status:'En lectura', progress:25})
  assert.equal(back.status, 'Leído')
  assert.equal((await library.update(id, finish)).finishedOn, '2020-02-29')
  for (const date of ['2021-02-29', '2024-13-01', '9999-12-31', {}, '01-01-2024'])
    await assert.rejects(library.update(id, {finishedOn:date}))
  assert.equal((await library.update(id, {status:'Pendiente'})).finishedOn, undefined)
  const old = { ...library.list()[0], status:'Leído' }
  await writeFile(join(folder, 'catalog.json'), JSON.stringify({version:2, books:[old], collections:[]}))
  const reopened = new Library(folder)
  await reopened.init()
  assert.deepEqual(await reopened.getReadingHistory(), emptyHistory())
  assert.equal((await reopened.update(id, finish)).finishedOn, undefined)
  assert.equal((await reopened.update(id, {finishedOn:'2022-09-04'})).finishedOn, '2022-09-04')
  assert.equal((await reopened.update(id, {finishedOn:null})).finishedOn, undefined)
})

test('serializes activity with catalog edits, deduplicates spread pages and restores goals and dates', async t => {
  const { library, root, folder, id } = await setup(t)
  await Promise.all([
    library.recordReading(id, '2022-08-01', entry(3000, '2', '3')),
    library.update(id, { title:'Nuevo', status:'Leído', finishedOn:'2022-08-02' }),
    library.setReadingGoal(2022, 10), library.setReadingGoal(2023, 5),
    library.recordReading(id, '2022-08-01', entry(5000, '3', '4')),
    library.recordReading(id, '2022-08-02', entry(4000, '2'))
  ])
  const expected = {goals:{2022:10, 2023:5}, byBook:{[id]:{
    '2022-08-01':entry(8000,'2','3','4'), '2022-08-02':entry(4000,'2')
  }}}
  const reopened = new Library(folder)
  await reopened.init()
  assert.deepEqual(await reopened.getReadingHistory(), expected)
  await mkdir(join(root, 'backups'))
  const copy = await reopened.exportBackup(join(root,'backups'))
  await reopened.deleteBook(id)
  await reopened.setReadingGoal(2023, null)
  assert.deepEqual(await reopened.getReadingHistory(), {goals:{2022:10}, byBook:{}})
  await reopened.restoreBackup(copy)
  assert.deepEqual(await reopened.getReadingHistory(), expected)
  assert.equal(reopened.list()[0].title, 'Nuevo')
  assert.equal(reopened.list()[0].finishedOn, '2022-08-02')
  const file = join(copy,'catalog.json')
  const bad = JSON.parse(await readFile(file, 'utf8'))
  bad.reading.goals[2022] = -1
  await writeFile(file, JSON.stringify(bad))
  await assert.rejects(reopened.restoreBackup(copy))
  assert.deepEqual(await reopened.getReadingHistory(), expected)
})

test('rejects invalid IPC values, impossible dates and malformed histories', async t => {
  const { library, id } = await setup(t)
  assert.equal(validDay('2024-02-29'), true)
  assert.equal(validDay('2024-02-30'), false)
  for (const value of [-1, 0, '3', 1.5, 10000, NaN, undefined]) await assert.rejects(library.setReadingGoal(2020, value))
  await assert.rejects(library.setReadingGoal(9999, 8))
  for (const pages of [null, ['1','2','3'], [0], ['-1'], ['0:1'], ['1e6']])
    assert.throws(() => library.validatePages(id, pages))
  assert.throws(() => library.validatePages('unknown', []))
  assert.throws(() => parseHistory({goals:{},byBook:{[id]:{'2023-01-01':entry(-1,'1')}}}, library.list()))
  assert.throws(() => parseHistory({goals:{},byBook:{missing:{}}}, library.list()))
  await assert.rejects(library.recordReading(id, '2022-08-01', entry(300001, '4')))
  assert.deepEqual(await library.getReadingHistory(), emptyHistory())
})
