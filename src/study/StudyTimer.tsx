import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { BookOpen, Check, Coffee, Pin, PinOff, Pause, Play, RotateCcw, SkipForward, Square, X } from 'lucide-react'
import type { LibraryApi } from '../../electron/types'
import { formatClock, timeLeft, type StudyCommand, type StudyState } from '../../electron/study'
import { StudyDialog } from './StudyDialog'
import './study.css'

const names = {study:'Estudio', rest:'Descanso', done:'Sesión finalizada'}

async function chime(phase: StudyState['phase']) {
  const audio = new AudioContext()
  try {
    await audio.resume()
    const notes = phase === 'rest' ? [660, 523] : phase === 'study' ? [523, 660] : [523, 660, 784]
    notes.forEach((hz, i) => {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      const start = audio.currentTime + i * .16
      oscillator.frequency.value = hz
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(.09, start + .02)
      gain.gain.exponentialRampToValueAtTime(.0001, start + .55)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(start)
      oscillator.stop(start + .56)
    })
  } finally { window.setTimeout(() => void audio.close(), 1100) }
}

export function useStudyTimer(api: LibraryApi | undefined) {
  const [state, setState] = useState<StudyState | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!api) return
    let received = false
    const unsubscribe = api.onStudyChanged(snapshot => {
      received = true
      setState(snapshot)
      setError('')
      if (!snapshot) setOpen(false)
      if (snapshot?.phase === 'done') setOpen(true)
    })
    void api.getStudy().then(snapshot => { if (!received) setState(snapshot) }).catch(() => {
      if (!received) setError('No se pudo consultar el temporizador.')
    })
    return () => { received = true; unsubscribe() }
  }, [api])
  const previous = useRef<StudyState | null>(null)
  useEffect(() => {
    const before = previous.current
    previous.current = state
    if (before && before.phase !== 'done' && state?.plan.sound && before.phase !== state.phase) {
      void chime(state.phase).catch(() => { /* The visual countdown is always available. */ })
    }
  }, [state])
  const run = async (command: StudyCommand) => {
    if (!api) return false
    try {
      await api.studyCommand(command)
      if (command.type === 'start') setOpen(false)
      return true
    } catch {
      setError('No se pudo cambiar el temporizador. Inténtalo de nuevo.')
      return false
    }
  }
  const pin = async () => {
    try {
      await api?.pinStudy(!state?.pinned)
      setOpen(false)
    } catch { setError('No se pudo abrir la burbuja externa.') }
  }
  return {state, open, setOpen, error, run, pin}
}
type Timer = ReturnType<typeof useStudyTimer>

export function Countdown({state}: {state: StudyState}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (state.deadline === null) return
    const tick = () => setNow(Date.now())
    const id = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [state.deadline])
  const {phase, plan, round} = state
  const paused = state.deadline === null && phase !== 'done'
  const remaining = timeLeft(state, now)
  const ratio = phase === 'done' ? 0 : remaining / (plan[phase] * 60000)
  const Icon = phase === 'done' ? Check : paused ? Pause : phase === 'rest' ? Coffee : BookOpen
  const clock = formatClock(remaining)
  return <>
    <svg viewBox="0 0 100 100" className="study-ring" aria-hidden="true">
      <circle cx="50" cy="50" r="46"/>
      <circle key={phase + round} cx="50" cy="50" r="46" pathLength="100" strokeDasharray="100"
        strokeDashoffset={100 * (1 - ratio)}/>
    </svg>
    <span className="study-phase"><Icon size={13} strokeWidth={2.5}/>{phase === 'done' ? 'Fin' : names[phase]}</span>
    <strong role="timer" className={clock.length > 5 ? 'long' : ''}>{clock}</strong>
    <small>{paused ? 'En pausa' : round + ' / ' + plan.rounds}</small>
  </>
}

const size = 110
type Point = {x: number, y: number}
function withinWindow(point?: Point): Point {
  const right = window.innerWidth - size
  const bottom = window.innerHeight - size
  return {x: Math.max(10, Math.min(right - 10, point?.x ?? right - 22)),
    y: Math.max(68, Math.min(bottom - 68, point?.y ?? bottom - 72))}
}

function Bubble({timer, state}: {timer: Timer, state: StudyState}) {
  const {open, setOpen, run, error} = timer
  const {phase, round, plan, deadline} = state
  const finished = phase === 'done'
  const paused = deadline === null && !finished
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [point, setPoint] = useState(() => withinWindow())
  const drag = useRef<{from: Point, origin: Point, moved: boolean}>()
  useEffect(() => {
    const resize = () => setPoint(old => withinWindow(old))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  useEffect(() => {
    if (!open) return
    const outside = (e: globalThis.PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      e.stopPropagation()
      setOpen(false)
      button.current?.focus({preventScroll:true})
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key, true)
    }
  }, [open, setOpen])

  const begin = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {from: {x:e.clientX, y:e.clientY}, origin:point, moved:false}
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - d.from.x, dy = e.clientY - d.from.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    setPoint(withinWindow({x:d.origin.x + dx, y:d.origin.y + dy}))
  }
  const last = round === plan.rounds
  const next = last && (phase === 'rest' || !plan.finalRest) ? 'Fin de la sesión'
    : phase === 'study' ? 'Descanso de ' + plan.rest + ' min' : 'Estudio de ' + plan.study + ' min'
  const description = names[phase] + (paused ? ' en pausa' : '') + ' · Ciclo ' + round + ' de ' + plan.rounds
  return <div ref={root} className="study-float" data-phase={phase} data-paused={paused}
      style={{left:point.x, top:point.y, width:size, height:size}}>
    <button className="study-bubble" ref={button} aria-label="Controles del temporizador" aria-expanded={open} aria-describedby="study-description"
      title={description + ' · Pulsa para ver los controles o arrastra para mover'}
      onPointerDown={begin} onPointerMove={move}
      onClick={e => { if (e.detail === 0 || !drag.current?.moved) setOpen(!open) }}>
      <Countdown key={state.deadline} state={state}/>
    </button>
    <span className="study-announce" id="study-description" role="status">{description}</span>
    {open && <div role="group" aria-label="Sesión de estudio" className={'study-popover' + (point.x + size / 2 < window.innerWidth / 2 ? ' right' : '')}>
      <div className="study-popover-head">
        <strong>{finished ? names.done : names[phase] + ' · ' + round + ' de ' + plan.rounds}</strong>
        <button className="study-close" aria-label="Ocultar controles" onClick={() => setOpen(false)}><X size={16}/></button>
      </div>
      <p>{finished ? plan.study + ' / ' + plan.rest + ' min · ' + plan.rounds + (plan.rounds === 1 ? ' ciclo' : ' ciclos') : 'Después · ' + next}</p>
      {error && <div role="alert">{error}</div>}
      <div className="study-actions">
        {finished ? <>
          <button onClick={() => void run({type:'start', plan})}><RotateCcw size={15}/> Repetir</button>
          <button onClick={() => void run({type:'stop'})}>Cerrar</button>
        </> : <>
          <button onClick={() => void run({type: paused ? 'resume' : 'pause'})}>
            {paused ? <><Play size={14} fill="currentColor"/> Reanudar</> : <><Pause size={14} fill="currentColor"/> Pausar</>}
          </button>
          <button aria-label="Saltar intervalo" title="Saltar intervalo" onClick={() => void run({type:'skip'})}><SkipForward size={16}/></button>
          <button aria-label="Terminar sesión" title="Terminar sesión" onClick={() => void run({type:'stop'})}><Square size={13} fill="currentColor"/></button>
        </>}
      </div>
      {!finished && <button className="study-pin" onClick={()=>void timer.pin()}>
        {state.pinned ? <><PinOff size={14}/>Usar dentro de BookShelf</> : <><Pin size={14}/>Fijar sobre otras ventanas</>}
      </button>}
    </div>}
  </div>
}

export function StudyTimer({timer}: {timer: Timer}) {
  if (timer.state?.pinned && !timer.open) return null
  if (timer.state) return <Bubble timer={timer} state={timer.state}/>
  if (!timer.open) return null
  return <StudyDialog start={plan => timer.run({type:'start', plan})} close={() => timer.setOpen(false)} error={timer.error}/>
}
