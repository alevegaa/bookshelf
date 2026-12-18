import { useState } from 'react'
import { Check, Pencil, Target, X } from 'lucide-react'
import type { Summary } from '../../electron/readingStats'
import { count, number } from './format'
import './statistics.css'

export function ReadingGoal({ data, save }: { data: Summary; save?: (value: number | null) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const { goal, finished } = data
  const pct = goal ? Math.floor(finished * 100 / goal) : 0
  const remaining = (goal ?? 0) - finished
  const start = () => { setDraft(goal ? String(goal) : ''); setEditing(true); setError('') }
  const submit = async (value: number | null) => {
    if (!save || pending) return
    setPending(true)
    setError('')
    try { await save(value); setEditing(false) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar el objetivo.') }
    finally { setPending(false) }
  }
  return <section className="reading-panel annual-goal">
    <div className="goal-head">
      <h2><Target size={17}/> Objetivo anual</h2>
      {goal && !editing && <button className="edit-goal" aria-label="Editar objetivo" title="Editar objetivo" onClick={start}><Pencil size={15}/></button>}
    </div>
    {editing ? <form onSubmit={event => {event.preventDefault(); void submit(Number(draft))}}>
      <label htmlFor="book-goal">Libros que quieres terminar en {data.year}</label>
      <div className="goal-form-row">
        <input id="book-goal" required autoFocus type="number" min={1} max={9999} step={1} value={draft}
          disabled={pending} onChange={event => setDraft(event.currentTarget.value)}/>
        <button className="primary-btn" disabled={pending}>Guardar</button>
        <button className="edit-goal" type="button" aria-label="Cancelar" disabled={pending} onClick={() => setEditing(false)}><X size={16}/></button>
      </div>
      {!!goal && <button className="remove-goal" type="button" disabled={pending} onClick={() => void submit(null)}>Quitar objetivo</button>}
      {error && <p role="alert" className="dialog-error">{error}</p>}
    </form> : goal ? <div className="goal-content" role="status">
      <div className="goal-ring">
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="35"/>
          <circle cx="40" cy="40" r="35" pathLength="100" strokeDasharray={Math.min(100, pct) + ' 100'}/>
        </svg>
        {pct >= 100 ? <Check size={26} aria-label="Conseguido"/> : pct + '%'}
      </div>
      <div><strong>{number(finished)} de {count(goal, 'libro')}</strong>
        <p>{remaining > 0 ? (remaining === 1 ? 'Te queda un libro' : 'Te quedan ' + number(remaining)) : '¡Objetivo cumplido!'}</p>
      </div>
    </div> : <div className="no-goal">
      <p>¿Cuántos libros quieres terminar en {data.year}?</p>
      <button className="tool-btn" disabled={!save} onClick={start}>Fijar objetivo</button>
    </div>}
  </section>
}
