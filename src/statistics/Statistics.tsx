import { useEffect, useMemo, useRef, useState } from 'react'
import { BookCheck, BookOpen, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Flame,
  LibraryBig, Pencil, Tags, Target, TrendingUp, UsersRound, X } from 'lucide-react'
import type { Book, LibraryApi } from '../../electron/types'
import { emptyHistory, localDay, summarize, yearsWithData, type ReadingHistory, type Summary } from '../../electron/readingStats'
import { count, duration, monthNames, number } from './format'
import { AnnualRecap, RecapBanner } from './AnnualRecap'
import './statistics.css'

type Props = { books: Book[]; api?: LibraryApi; editBook: (id: string) => void }
type Metric = 'finished' | 'pages' | 'ms'
const metrics = { finished: 'Libros', pages: 'Páginas', ms: 'Tiempo' } as const

function MonthChart({ data, today }: { data: Summary; today: string }) {
  const [metric, setMetric] = useState<Metric>('finished')
  const [selected, setSelected] = useState<number>()
  const max = Math.max(...data.months.map(month => month[metric]))
  const current = Number(today.slice(5, 7)) - 1
  const thisYear = data.year === Number(today.slice(0, 4))
  const index = selected ?? (thisYear ? current : data.months.findIndex(month => month[metric] === max))
  const describe = (i: number) => {
    const month = data.months[i]
    return [monthNames[i], count(month.finished, 'libro'), count(month.pages, 'página'), duration(month.ms)].join(' · ')
  }

  return <section className="reading-panel month-chart">
    <div className="chart-head">
      <h2>Actividad mensual</h2>
      <div className="chart-switch" role="group" aria-label="Métrica mensual">
        {(Object.keys(metrics) as Metric[]).map(key =>
          <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{metrics[key]}</button>)}
      </div>
    </div>
    <div className="month-bars" role="group" aria-label={metrics[metric] + ' por mes'}>
      {data.months.map((month, i) => {
        const value = month[metric]
        const future = thisYear && i > current
        return <button key={i} aria-label={describe(i)} title={describe(i)} disabled={future}
          aria-pressed={index === i} onClick={() => setSelected(i)}>
          <span className="bar-space">
            <span className={'month-fill' + (value ? '' : ' zero')} style={{height: (max ? value / max * 100 : 0) + '%'}}>
              {!!value && <b>{metric === 'ms' ? duration(value).split(' ').slice(0, 2).join(' ') : number(value)}</b>}
            </span>
          </span>
          <span>{monthNames[i].slice(0, 3)}</span>
        </button>
      })}
      {!max && <div className="chart-empty">{metric === 'finished' ? 'Aún no hay libros terminados este año.' : 'Aún no hay sesiones de lectura este año.'}</div>}
    </div>
    <p className="month-info" aria-live="polite">{describe(index)}</p>
  </section>
}

function Goal({ data, save }: { data: Summary; save?: (value: number | null) => Promise<void> }) {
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

function Rankings({ rows, authors = false }: { rows: Summary['authors']; authors?: boolean }) {
  const Icon = authors ? UsersRound : Tags
  return <section className="reading-panel reading-rank">
    <h2><Icon size={17}/> {authors ? 'Autores' : 'Géneros'} más leídos</h2>
    {rows.length ? <ol>{rows.map((row, i) => <li key={row.label}>
      <span>{i + 1}</span><div><strong title={row.label}>{row.label}</strong>
        <div className="rank-track"><div style={{width: row.books / rows[0].books * 100 + '%'}}/></div>
      </div>
      <span>{count(row.books, 'libro')}</span>
    </li>)}</ol> : <p>{authors ? 'Aquí verás los autores de tus lecturas.' : 'Asigna un género a tus libros para verlo aquí.'}</p>}
  </section>
}

function ReadingHelp({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog className="reading-help" ref={dialog} onCancel={close} aria-labelledby="help-title">
    <header><h2 id="help-title">Cómo se calcula tu actividad</h2>
      <button className="edit-goal" aria-label="Cerrar" onClick={close}><X size={18}/></button>
    </header>
    <dl>
      <dt>Libros terminados</dt><dd>Al llegar al final o marcar «Leído», se guarda la fecha. Puedes corregirla en Detalles. Cada libro cuenta una vez. Cambiar manualmente el estado quita esa fecha.</dd>
      <dt>Páginas y tiempo</dt><dd>Una página debe estar visible al menos tres segundos. Cuenta una vez por libro y día, aunque vuelvas atrás. En EPUB el recuento es orientativo porque el texto se adapta a la pantalla.</dd>
      <dd>El tiempo incluye las relecturas. Se pausa al salir del lector, al cambiar de ventana y tras cinco minutos de inactividad.</dd>
      <dt>Media y rachas</dt><dd>La media se calcula sobre los días con lectura registrada. La media por día natural incluye los días sin leer desde el 1 de enero. La racha sigue activa si leíste hoy o ayer, incluso al cambiar de año.</dd>
      <dt>Autores y géneros</dt><dd>Se ordenan por títulos distintos leídos total o parcialmente en el año. En caso de empate, cuentan las páginas. Se omiten los datos desconocidos.</dd>
      <dt>Datos locales</dt><dd>Las copias de seguridad incluyen el historial y los objetivos. Eliminar un libro de la biblioteca también elimina su actividad.</dd>
    </dl>
  </dialog>
}

export function Statistics({ books, api, editBook }: Props) {
  const [today, setToday] = useState(() => localDay())
  const currentYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(currentYear)
  const [history, setHistory] = useState<ReadingHistory>()
  const [error, setError] = useState('')
  const [help, setHelp] = useState(false)
  const [recap, setRecap] = useState(false)
  useEffect(() => {
    let active = true
    if (!api) setHistory(emptyHistory())
    else void api.getReadingHistory().then(value => {
      if (active) setHistory(value)
    }).catch(() => { if (active) setError('No se pudo cargar el historial de lectura.') })
    const timer = setInterval(() => setToday(localDay()), 30000)
    return () => { active = false; clearInterval(timer) }
  }, [api])
  const data = useMemo(() => history && summarize(books, history, year, today), [history, books, year, today])
  const years = useMemo(() => history ? yearsWithData(books, history, today) : [year], [history, books, today, year])
  if (!data) return <div className="content"><p role={error ? 'alert' : 'status'}>{error || 'Cargando estadísticas…'}</p></div>
  const cards = [
    { label: 'Libros terminados', value: number(data.finished), icon: BookCheck, detail: 'En ' + year },
    { label: 'Páginas leídas', value: number(data.pages), icon: BookOpen, detail: count(data.activeDays, 'día') + ' de lectura' },
    { label: 'Tiempo de lectura', value: duration(data.ms), icon: Clock3, detail: data.activeDays ? duration(data.ms / data.activeDays) + ' por día de lectura' : 'Tiempo activo' },
    { label: 'Media diaria', value: number(data.average), icon: TrendingUp, detail: 'Páginas por día de lectura' }
  ]
  return <div className="reading-stats">
    <header className="topbar">
      <div className="breadcrumb">Mi biblioteca <span>/</span> <b>Estadísticas</b></div>
      <button className="help-trigger" onClick={() => setHelp(true)}><CircleHelp size={15}/> Cómo se calcula</button>
    </header>
    <div className="content">
      <header className="stats-heading">
        <h1>Estadísticas<span>.</span></h1>
        <label className="year-picker"><CalendarDays size={16}/>{year}<ChevronDown size={15}/>
          <select aria-label="Año de lectura" value={year} onChange={event => setYear(Number(event.target.value))}>
            {!years.includes(year) && <option>{year}</option>}
            {years.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </header>
      {!api && <p className="library-notice">Abre la aplicación de escritorio para registrar tus lecturas y guardar objetivos.</p>}
      <div className="reading-totals">
        {cards.map(({ label, value, icon: Icon, detail }) => <section key={label} className="reading-panel">
          <h2><Icon size={16}/> {label}</h2><strong>{value}</strong><p>{detail}</p>
        </section>)}
      </div>
      <div className="stats-center">
        <MonthChart key={year} data={data} today={today}/>
        <div className="stats-side">
          <Goal key={year} data={data} save={api && (async value => setHistory(await api.setReadingGoal(year, value)))}/>
          <section className="reading-panel streak-block">
            <span><Flame size={24}/></span>
            <div><h2>{year === currentYear ? 'Racha actual' : 'Mejor racha'}</h2>
              <strong>{count(year === currentYear ? data.streak : data.best, 'día')}</strong></div>
            {year === currentYear && <p>Récord en {year}<b>{count(data.best, 'día')}</b></p>}
          </section>
        </div>
      </div>
      <RecapBanner year={year} open={() => setRecap(true)}/>
      {!!data.undated && <details className="reading-panel undated">
        <summary>{count(data.undated, 'libro')} sin fecha de finalización</summary>
        <p>Elige un título para añadir la fecha en Detalles e incluirlo en su año.</p>
        {books.filter(b => b.status === 'Leído' && !b.finishedOn).map(b =>
          <button key={b.id} onClick={() => editBook(b.id)}><Pencil size={12}/>{b.title}</button>)}
      </details>}
      <div className="rankings">
        <Rankings rows={data.authors} authors/>
        <Rankings rows={data.genres}/>
      </div>
      <p className="stats-footnote"><LibraryBig size={15}/>{count(data.activeDays, 'día')} de lectura · {data.calendarAverage > 0 && data.calendarAverage < 0.05 ? 'Menos de 0,1' : number(data.calendarAverage)} páginas por día natural{data.epubPages ? ' · Paginación de EPUB orientativa' : ''}</p>
    </div>
    {recap && <AnnualRecap data={data} close={() => setRecap(false)}/>}
    {help && <ReadingHelp close={() => setHelp(false)}/>}
  </div>
}
