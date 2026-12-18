import { localDay, type ReadingDay } from './readingStats'

const dwellMs = 3000
const idleMs = 5 * 60000

// Only the main process measures time. No timestamps or durations come from a book.
export class ReadingSession {
  private id = ''
  private pages: string[] = []
  private focused = false
  private blocked = false
  private start = 0
  private lastInput = 0
  private counted = false

  constructor(private readonly record: (id: string, day: string, entry: ReadingDay) => void) {}

  show(id: string, pages: string[], now = Date.now()) {
    if (this.id === id && this.pages.join(',') === pages.join(',')) return
    this.flush(now)
    this.id = id
    this.pages = pages
    this.restart(now)
  }

  focus(active: boolean, now = Date.now()) {
    if (this.focused === active) return
    this.flush(now)
    this.focused = active
    this.restart(now)
  }

  block(blocked: boolean, now = Date.now()) {
    if (this.blocked === blocked) return
    this.flush(now)
    this.blocked = blocked
    // A scheduled restart is not user input. Preserve the idle cutoff and
    // don't award the same open page again after every break.
    this.start = now
  }

  private restart(now: number) {
    this.start = this.lastInput = now
    this.counted = false
  }

  interact(now = Date.now()) {
    if (this.blocked || !this.focused || !this.pages.length) return
    if (now > this.lastInput + idleMs || now < this.start) {
      this.flush(now)
      this.restart(now)
    }
    this.lastInput = now
  }

  flush(now = Date.now()) {
    if (this.blocked || !this.focused || !this.pages.length) return
    if (now < this.start) return this.restart(now)
    const end = Math.min(now, this.lastInput + idleMs)
    if (!this.counted && end - this.start < dwellMs) return
    // A spread earns credit once, on the day it passed the dwell threshold.
    const creditAt = this.start + dwellMs - 1
    while (this.start < end) {
      const date = new Date(this.start)
      const day = localDay(date)
      const until = Math.min(end, date.setHours(24, 0, 0, 0))
      const credit = !this.counted && creditAt < until
      this.record(this.id, day, { ms: until - this.start, pages: credit ? this.pages : [] })
      if (credit) this.counted = true
      this.start = until
    }
  }
}
