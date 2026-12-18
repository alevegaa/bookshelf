const test = require('node:test')
const assert = require('node:assert/strict')
const { StudyClock, defaultPlan, formatClock, studyTotals, timeLeft, validPlan } = require('../dist-electron/study')
const { ReadingSession } = require('../dist-electron/readingSession')

const min = 60000
const custom = {...defaultPlan, study:23, rest:7}
const launch = (clock, plan = custom, at = 0) => clock.update({type:'start', plan}, at)
const emptyClock = () => new StudyClock(() => {})

test('a 23/7 plan runs exactly four study and rest cycles, including when a tick is late', () => {
  const events = []
  const clock = new StudyClock((blocked, at) => events.push([blocked, at / min]))
  launch(clock)
  assert.deepEqual(studyTotals(custom), {study:92, rest:28, total:120})
  clock.update(undefined, 23 * min - 1)
  assert.equal(clock.state.phase, 'study')
  assert.equal(formatClock(timeLeft(clock.state, 23 * min - 1)), '00:01')
  clock.update(undefined, 23 * min)
  assert.equal(clock.state.phase, 'rest')
  assert.equal(clock.state.round, 1)
  assert.equal(timeLeft(clock.state, 23 * min), 7 * min)
  clock.update(undefined, 67 * min)
  assert.equal(clock.state.round, 3)
  assert.equal(timeLeft(clock.state, 67 * min), 16 * min)
  clock.update(undefined, 119 * min)
  assert.equal(clock.state.round, 4)
  assert.equal(clock.state.phase, 'rest')
  clock.update(undefined, 130 * min)
  assert.equal(clock.state.phase, 'done')
  assert.equal(timeLeft(clock.state, 130 * min), 0)
  assert.deepEqual(events, [[false,0],[true,23],[false,30],[true,53],[false,60],[true,83],[false,90],[true,113],[false,120]])
  launch(clock, custom, 140 * min)
  assert.equal(clock.state.round, 1)
  assert.equal(clock.state.phase, 'study')
})

test('the last break can be omitted for one round or many', () => {
  for (const rounds of [1,3,999]) {
    const plan = {...custom, rounds, finalRest:false}
    const clock = emptyClock()
    launch(clock, plan)
    const total = rounds * 30 - 7
    assert.equal(studyTotals(plan).total, total)
    clock.update(undefined, total * min - 100)
    assert.equal(clock.state.round, rounds)
    assert.equal(clock.state.phase, 'study')
    clock.update(undefined, total * min)
    assert.equal(clock.state.phase, 'done')
  }
})

test('pause and resume retain milliseconds, including during breaks', () => {
  const clock = emptyClock()
  launch(clock)
  clock.update({type:'pause'}, 1250)
  clock.update({type:'pause'}, 5000)
  clock.update(undefined, 60 * min)
  assert.equal(timeLeft(clock.state, 60 * min), 23 * min - 1250)
  clock.update({type:'resume'}, 60 * min)
  const restAt = 83 * min - 1250
  assert.equal(clock.state.deadline, restAt)
  clock.update({type:'pause'}, restAt + 100)
  assert.equal(clock.state.phase, 'rest')
  assert.equal(timeLeft(clock.state, 100 * min), 7 * min - 100)
  clock.update({type:'resume'}, 100 * min)
  clock.update(undefined, 107 * min - 100)
  assert.equal(clock.state.phase, 'study')
  assert.equal(clock.state.round, 2)
})

test('skip once at the deadline, keep a paused timer paused, and discard alarms after stop', () => {
  const clock = emptyClock()
  launch(clock)
  clock.update({type:'skip'}, 23 * min)
  assert.equal(clock.state.phase, 'rest')
  clock.update({type:'pause'}, 24 * min)
  clock.update({type:'skip'}, 25 * min)
  assert.equal(clock.state.round, 2)
  assert.equal(clock.state.deadline, null)
  assert.equal(clock.state.remainingMs, 23 * min)
  clock.update({type:'resume'}, 27 * min)
  clock.update({type:'skip'}, 28 * min)
  assert.equal(clock.state.phase, 'rest')
  assert.equal(clock.state.deadline, 35 * min)
  clock.update({type:'stop'}, 29 * min)
  clock.update(undefined, 40 * min)
  assert.equal(clock.state, null)
})

test('accept only bounded whole minutes and cycles and keep the clock in control of deadlines', () => {
  const clock = emptyClock()
  for (const input of [null, {}, ...[{study:0},{rest:1.5},{study:'30'},{rest:NaN},{study:Infinity},
    {rounds:0},{rounds:1000},{finalRest:1},{sound:'on'},{rest:481}].map(change => ({...custom,...change}))]) {
    assert.equal(validPlan(input), false)
    assert.throws(() => launch(clock, input), /minutos/)
    assert.equal(clock.state, null)
  }
  launch(clock, {...custom, study:480, deadline:9})
  assert.equal(clock.state.plan.deadline, undefined)
  assert.equal(formatClock(timeLeft(clock.state, 0)), '8:00:00')
  assert.equal(formatClock(timeLeft(clock.state, 480 * min + 1)), '00:00')
  assert.throws(() => launch(clock), /curso/)
})

test('a break blocks page and duration credit across focus and book changes', () => {
  const events = []
  const reading = new ReadingSession((id, _day, entry) => events.push([id, entry.ms, entry.pages]))
  const clock = new StudyClock((blocked, at) => reading.block(blocked, at))
  const t = new Date(2026, 5, 1, 12).getTime()
  reading.focus(true, t)
  reading.show('epub', ['1'], t)
  launch(clock, {...defaultPlan, study:1, rest:1}, t)
  clock.update(undefined, t + min + 500)
  reading.focus(false, t + 62000)
  reading.focus(true, t + 64000)
  reading.show('pdf', ['2'], t + 68000)
  reading.interact(t + 70000)
  reading.flush(t + 115000)
  clock.update(undefined, t + 2 * min)
  reading.interact(t + 121000)
  clock.update({type:'pause'}, t + 130000)
  reading.flush(t + 150000)
  clock.update({type:'resume'}, t + 165000)
  reading.flush(t + 170000)
  assert.deepEqual(events, [['epub',min,['1']],['pdf',10000,['2']],['pdf',5000,[]]])
})

test('automatic transitions cannot manufacture reading time in an idle book', () => {
  const entries = []
  const reading = new ReadingSession((_id,_day,entry) => entries.push(entry))
  const clock = new StudyClock((blocked, at) => reading.block(blocked, at))
  const t = new Date(2026, 5, 1, 12).getTime()
  reading.focus(true, t)
  reading.show('epub', ['1'], t)
  launch(clock, defaultPlan, t)
  clock.update(undefined, t + 150 * min)
  reading.flush(t + 150 * min)
  assert.deepEqual(entries,[{ms:5 * min, pages:['1']}])
})
