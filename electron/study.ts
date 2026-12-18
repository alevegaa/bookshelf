import { localDay } from './readingStats'
import type { StudyDay } from './learning'

export interface StudyPlan {
  study: number
  rest: number
  rounds: number
  finalRest: boolean
  sound: boolean
}

export const defaultPlan: StudyPlan = {study: 25, rest: 5, rounds: 4, finalRest: true, sound: true}
export const studyLimits = {study: 480, rest: 480, rounds: 999}
export type StudyPhase = 'study' | 'rest' | 'done'
export interface StudyState {
  pinned?:boolean
  plan: StudyPlan
  phase: StudyPhase
  round: number
  // Only paused sessions keep a nonzero remainingMs. Running phases use an absolute deadline.
  deadline: number | null
  remainingMs: number
}
export type StudyCommand = {type: 'start'; plan: StudyPlan} | {type: 'pause' | 'resume' | 'skip' | 'stop'}

export function validPlan(value: unknown): value is StudyPlan {
  if (!value || typeof value !== 'object') return false
  const p = value as StudyPlan
  const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max
  return inRange(p.study, studyLimits.study) && inRange(p.rest, studyLimits.rest)
    && inRange(p.rounds, studyLimits.rounds) && typeof p.finalRest === 'boolean' && typeof p.sound === 'boolean'
}

export function studyTotals(plan: StudyPlan) {
  const study = plan.study * plan.rounds
  const rest = plan.rest * (plan.rounds - (plan.finalRest ? 0 : 1))
  return {study, rest, total: study + rest}
}

export function studyBlocked(state: StudyState | null) {
  return !!state && state.phase !== 'done' && (state.phase === 'rest' || state.deadline === null)
}

export function timeLeft(state: StudyState, now: number) {
  if (state.deadline === null || state.phase === 'done') return state.remainingMs
  return Math.max(0, Math.min(state.plan[state.phase] * 60000, state.deadline - now))
}

export function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
}

function nextPhase(state: StudyState, at: number): StudyState {
  const {plan, round, phase} = state
  const last = round === plan.rounds
  if (last && (phase === 'rest' || !plan.finalRest)) return {...state, phase: 'done', deadline: null, remainingMs: 0}
  const next = phase === 'study' ? 'rest' : 'study'
  const duration = plan[next] * 60000
  const paused = state.deadline === null
  return {plan, phase: next, round: next === 'study' ? round + 1 : round,
    deadline: paused ? null : at + duration, remainingMs: paused ? duration : 0}
}

// Owned by the main process. Move the reading meter at each exact boundary, even
// if a timer callback was late. The renderer only needs the final snapshot.
export class StudyClock {
  private current: StudyState | null = null
  private checkpoint = 0
  constructor(private readonly blockReading: (blocked:boolean, at:number) => void,
    private readonly report?: (day:string, delta:Partial<StudyDay>)=>void) {}

  // Charge only elapsed time, splitting a running interval at local midnight.
  // A cycle is earned on expiry of its study phase, never on a manual skip.
  private measure(now:number) {
    const s = this.current
    if (!this.report || !s || s.phase==='done' || s.deadline===null) return
    const end = Math.min(now,s.deadline)
    while (this.checkpoint < end) {
      const date = new Date(this.checkpoint)
      const day = localDay(date)
      const until = Math.min(end,date.setHours(24,0,0,0))
      const ms = until-this.checkpoint
      this.report(day, s.phase==='study' ? {studyMs:ms,cycles:until===s.deadline?1:0} : {restMs:ms})
      this.checkpoint = until
    }
  }

  get state() { return this.current }

  private set(state: StudyState | null, at: number) {
    this.checkpoint = at
    this.current = state
    this.blockReading(studyBlocked(state), at)
  }

  update(command?: StudyCommand, now = Date.now()) {
    const before = this.current
    while (this.current && this.current.deadline !== null && this.current.deadline <= now) {
      const at = this.current.deadline
      this.measure(at)
      this.set(nextPhase(this.current, at), at)
    }
    this.measure(now)
    const state = this.current
    if (!command) return
    if (command.type === 'stop') return this.set(null, now)
    if (command.type === 'start') {
      if (!validPlan(command.plan)) throw new Error('Revisa los minutos y el número de ciclos.')
      if (state && state.phase !== 'done') throw new Error('Ya hay una sesión en curso.')
      const {study, rest, rounds, finalRest, sound} = command.plan
      return this.set({plan: {study, rest, rounds, finalRest, sound}, phase: 'study', round: 1,
        deadline: now + study * 60000, remainingMs: 0}, now)
    }
    if (!state || state.phase === 'done') return
    if (command.type === 'pause' && state.deadline !== null) {
      this.set({...state, remainingMs: timeLeft(state, now), deadline: null}, now)
    } else if (command.type === 'resume' && state.deadline === null) {
      this.set({...state, deadline: now + state.remainingMs, remainingMs: 0}, now)
    } else if (command.type === 'skip' && state === before) {
      this.set(nextPhase(state, now), now)
    }
  }
}

export interface FloatAPI {
  get():Promise<StudyState|null>
  action(action:'pause'|'resume'|'skip'|'return'):Promise<void>
  subscribe(listener:(state:StudyState)=>void):()=>void
}
