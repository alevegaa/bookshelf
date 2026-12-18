import { Fragment, useEffect, useRef, useState } from 'react'
import { BookOpen, Check, Coffee, Minus, Play, Plus, Repeat2, Timer, X } from 'lucide-react'
import { defaultPlan, formatClock, studyLimits, studyTotals, validPlan, type StudyPlan } from '../../electron/study'

const storageKey = 'bookshelf.study'
const presets = [
  {name: 'Pomodoro', study: 25, rest: 5},
  {name: 'Doble', study: 50, rest: 10},
  {name: 'Equilibrado', study: 52, rest: 17}
]
type Intervals = Pick<StudyPlan, 'study' | 'rest'>
type Preferences = {plan: StudyPlan, custom: Intervals, personalized: boolean}

function preferences(): Preferences {
  const fallback = {plan: defaultPlan, custom: {study: 23, rest: 7}, personalized: false}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!validPlan(saved?.plan)) return fallback
    const custom = {study: saved.custom?.study, rest: saved.custom?.rest}
    return {plan: saved.plan, custom: validPlan({...defaultPlan, ...custom}) ? custom : fallback.custom,
      personalized: saved.personalized === true}
  } catch { return fallback }
}

function minutes(n: number) {
  const h = Math.floor(n / 60)
  return h ? h + ' h' + (n % 60 ? ' ' + n % 60 + ' min' : '') : n + ' min'
}

function Overview({plan}: {plan: StudyPlan}) {
  const valid = validPlan(plan)
  const {study, rest, total} = studyTotals(plan)
  const cycles = valid && plan.rounds <= 12 ? plan.rounds : 1
  return <div className="study-overview">
    <div className="study-preview">
      <BookOpen size={19}/>
      <strong>{valid ? formatClock(plan.study * 60000) : '–:––'}</strong>
    </div>
    <div className="study-summary" aria-live="polite">
      <span>Duración total</span>
      <strong>{valid ? minutes(total) : '—'}</strong>
      {valid ? <>
        <div className="study-strip" aria-hidden="true">
          {Array.from({length:cycles}, (_, i) =>
            <Fragment key={i}>
              <i style={{flex: cycles === 1 ? study : plan.study}}/>
              {!!rest && (cycles === 1 || i < cycles - 1 || plan.finalRest) &&
                <i className="rest" style={{flex: cycles === 1 ? rest : plan.rest}}/>}
            </Fragment>)}
        </div>
        <div className="study-key"><span>{minutes(study)} de estudio</span><span>{minutes(rest)} de descanso</span></div>
      </> : <small>Usa minutos enteros de 1 a {studyLimits.study} y de 1 a {studyLimits.rounds} ciclos.</small>}
    </div>
  </div>
}

const fields = [
  {id: 'study', label: 'Estudio (min)', Icon: BookOpen},
  {id: 'rest', label: 'Descanso (min)', Icon: Coffee},
  {id: 'rounds', label: 'Ciclos', Icon: Repeat2}
] as const

interface Props {
  start: (plan: StudyPlan) => Promise<boolean>
  close: () => void
  error: string
}

export function StudyDialog({start, close, error}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [saved] = useState(preferences)
  const [plan, setPlan] = useState(saved.plan)
  const [custom, setCustom] = useState(saved.custom)
  const [preset, setPreset] = useState(() => saved.personalized ? -1 :
    presets.findIndex(p => p.study === plan.study && p.rest === plan.rest))
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const element = ref.current!
    element.showModal()
    return () => element.close()
  }, [])
  const choose = (index: number) => {
    const {study, rest} = presets[index] ?? custom
    setPlan(old => ({...old, study, rest}))
    setPreset(index)
  }
  const change = (field: keyof typeof studyLimits, n: number) => {
    setPlan(old => ({...old, [field]: n}))
    if (field === 'rounds') return
    setPreset(-1)
    const next = {study: plan.study, rest: plan.rest, [field]: n}
    if (validPlan({...defaultPlan, ...next})) setCustom(next)
  }
  const submit = async () => {
    if (busy || !validPlan(plan)) return
    setBusy(true)
    if (await start(plan)) {
      try { localStorage.setItem(storageKey, JSON.stringify({plan, custom, personalized: preset === -1})) }
      catch { /* Optional preferences */ }
    } else setBusy(false)
  }
  return <dialog className="study-dialog" ref={ref} aria-labelledby="study-title"
    onKeyDown={e => e.stopPropagation()}
    onCancel={e => {e.preventDefault(); close()}}
    onClick={e => {if (e.target === e.currentTarget) close()}}>
    <form onSubmit={e => {e.preventDefault(); void submit()}}>
      <header><h2 id="study-title"><Timer size={22}/> Modo de estudio</h2>
        <button type="button" className="study-close" aria-label="Cerrar modo de estudio" onClick={close}><X size={19}/></button>
      </header>
      <Overview plan={plan}/>
      <div>
        <div className="study-caption"><strong>Intervalos</strong><span>Estudio / descanso</span></div>
        <div className="study-presets" role="group" aria-label="Intervalos">
          {[...presets, {name: 'Personalizado', ...custom}].map((p, index) => {
            const id = index === presets.length ? -1 : index
            return <button key={p.name} type="button" aria-pressed={preset === id} onClick={() => choose(id)}>
              <strong>{p.name}</strong>
              <span>{id === -1 ? 'A tu ritmo' : p.study + ' / ' + p.rest + ' min'}</span>
            </button>
          })}
        </div>
      </div>
      <div className="study-fields">
        {fields.map(({id, label, Icon}) => <div key={id}>
          <label htmlFor={'study-' + id}><Icon size={15}/>{label}</label>
          <div className="study-stepper">
            <button type="button" aria-label={'Reducir ' + label} disabled={!plan[id] || plan[id] <= 1}
              onClick={() => change(id, Math.min(studyLimits[id], Math.ceil(plan[id]) - 1))}><Minus size={15}/></button>
            <input id={'study-' + id} type="number" min={1} max={studyLimits[id]} step={1} required
              value={Number.isNaN(plan[id]) ? '' : plan[id]} onFocus={e => e.target.select()}
              onChange={e => change(id, e.currentTarget.valueAsNumber)}/>
            <button type="button" aria-label={'Aumentar ' + label} disabled={plan[id] >= studyLimits[id]}
              onClick={() => change(id, Math.max(1, Math.floor(plan[id] || 0) + 1))}><Plus size={15}/></button>
          </div>
        </div>)}
      </div>
      <div className="study-options">
        {([['finalRest','Descansar al final del último ciclo'], ['sound','Avisos sonoros']] as const).map(([field,label]) =>
          <label key={field}>
            <input type="checkbox" checked={plan[field]} onChange={e => setPlan({...plan, [field]: e.target.checked})}/>
            <span>{plan[field] && <Check size={13} strokeWidth={3}/>}</span>{label}
          </label>)}
      </div>
      {error && <div role="alert">{error}</div>}
      <footer>
        <button type="button" className="study-cancel" onClick={close}>Cancelar</button>
        <button className="primary-btn" disabled={busy || !validPlan(plan)}><Play size={15} fill="currentColor"/>Empezar sesión</button>
      </footer>
    </form>
  </dialog>
}
