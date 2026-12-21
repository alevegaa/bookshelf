import { useEffect, useState } from 'react'
import { BookOpenCheck, BookOpenText, CalendarCheck, Check, ChevronRight, CircleCheck, Compass, Crown, Diamond,
  Feather, Glasses, Layers3, LibraryBig, LockKeyhole, MessageSquareQuote, PencilLine, Sparkles, Timer, X } from 'lucide-react'
import { achievements, rarities, type Achievement, type AchievementSnapshot } from '../../electron/achievements'
import { rewards } from '../libraryTheme'
import { TrophyArt } from './TrophyArt'
import './achievements.css'

const icons = {
  first: BookOpenCheck, ten: Glasses, fifty: Crown, collector: LibraryBig, marathon: Timer,
  streak: CalendarCheck, critic: Feather, explorer: Compass, quotes: MessageSquareQuote, margin: PencilLine, formats: Layers3,
}

export function Medal({ item, locked = false }: { item: Achievement; locked?: boolean }) {
  const Icon = locked && item.secret ? LockKeyhole : icons[item.id]
  return <div className={'ach-medal' + (locked ? ' locked' : '')} aria-hidden="true">
    <div><Icon strokeWidth={1.7}/></div>
    {!locked && <span><Check size={12} strokeWidth={3.5}/></span>}
  </div>
}

const displayDate = new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'short', year:'numeric'})
function duration(ms: number) {
  if (ms > 0 && ms < 60000) return '< 1 min'
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor(ms / 60000) % 60
  return [hours && hours + ' h', (minutes || !hours) && minutes + ' min'].filter(Boolean).join(' ')
}

function AchievementCard({ item, snapshot }: { item: Achievement; snapshot: AchievementSnapshot }) {
  const { id, goal, name, rarity, secret, description } = item
  const reward = rewards.find(t=>t.goal===id)
  const date = snapshot.unlocked[id]
  const hidden = secret && !date
  const value = snapshot.progress[id]
  const progress = id === 'marathon' ? 'Mejor día · ' + duration(value) + ' / ' + duration(goal)
    : (id === 'streak' ? 'Mejor racha · ' : '') + value + ' / ' + goal
  return <article className={'ach-card' + (date ? ' earned' : '')} data-rarity={rarity}>
    <Medal item={item} locked={!date}/>
    <div className="ach-info">
      <div className="ach-meta">
        <span><Diamond size={10} fill="currentColor"/>{rarities[rarity]}</span>
        {date ? <span className="ach-date"><CircleCheck size={13}/> {date === 'previous' ? 'Por tu historial' :
          <time dateTime={date}>{displayDate.format(new Date(date + 'T12:00:00'))}</time>}</span>
          : <LockKeyhole size={13} aria-label="Pendiente"/>}
      </div>
      <h2>{hidden ? 'Logro oculto' : name}</h2>
      <p>{hidden ? 'Descubre el requisito al desbloquearlo.' : description}{reward && ' · Tema '+reward.label}</p>
      {hidden ? <div className="ach-mystery" aria-hidden="true"><i/><Sparkles size={14}/><i/></div>
        : <div className="ach-progress">
          <progress aria-label={name} value={value} max={goal} aria-valuetext={progress}/>
          <span>{date ? 'Desbloqueado' : progress}</span>
        </div>}
    </div>
  </article>
}

const filters = ['Todos', 'Desbloqueados', 'Pendientes', 'Ocultos'] as const
export function Achievements({ snapshot, error }: { snapshot?: AchievementSnapshot; error: boolean }) {
  const [filter, setFilter] = useState<typeof filters[number]>('Todos')
  const [rarity, setRarity] = useState('')
  const unlocked = snapshot?.unlocked ?? {}
  const count = Object.keys(unlocked).length
  const percent = Math.round(count / achievements.length * 100)
  const byRarity = achievements.filter(item => !rarity || item.rarity === rarity)
  const groups = {
    Todos: byRarity,
    Desbloqueados: byRarity.filter(item => unlocked[item.id]),
    Pendientes: byRarity.filter(item => !unlocked[item.id]),
    Ocultos: byRarity.filter(item => item.secret),
  }
  return <div className="ach-page">
    <header className="topbar home-topbar"><h1>Logros</h1></header>
    <div className="content">
      {!snapshot ? <p role="status">{error ? 'No se pudieron cargar los logros.' : 'Cargando logros…'}</p> : <>
        <section className="ach-showcase" aria-label="Tu vitrina">
          <div className="ach-total">
            <div className="ach-label"><Sparkles size={16}/> Tu vitrina</div>
            <h2><strong>{count} <span>de {achievements.length}</span></strong> logros desbloqueados</h2>
            <div><progress aria-label="Progreso total" value={count} max={achievements.length}/><b>{percent} %</b></div>
          </div>
          <TrophyArt/>
        </section>
        <div className="ach-controls">
          <div role="group" aria-label="Filtrar logros">{filters.map(label =>
            <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
              {label}<span>{groups[label].length}</span>
            </button>)}</div>
          <select aria-label="Filtrar por rareza" value={rarity} onChange={e => setRarity(e.target.value)}>
            <option value="">Todas las rarezas</option>
            {Object.entries(rarities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="ach-grid">
          {groups[filter].map(item => <AchievementCard key={item.id} item={item} snapshot={snapshot}/>)}
        </div>
        {!groups[filter].length && <div className="ach-empty" role="status">
          <BookOpenText size={32}/>
          {rarity ? 'No hay logros con estos filtros.' : filter === 'Pendientes' ? '¡Has conseguido todos los logros!' :
            'Termina tu primer libro para conseguir «Primer capítulo».'}
          <button onClick={() => {setRarity(''); setFilter('Todos')}}>Ver todos los logros</button>
        </div>}
      </>}
    </div>
  </div>
}

export function AchievementToast({ item, dismiss, open }: { item: Achievement; dismiss: () => void; open: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(dismiss, 6000)
    return () => clearTimeout(timer)
  }, [dismiss, item])
  const reward = rewards.find(t=>t.goal===item.id)
  return <div className="ach-toast" data-rarity={item.rarity} role="status">
    <button className="ach-open" aria-label={'Ver logros · ' + item.name} onClick={() => {dismiss(); open()}}>
      <Medal item={item}/>
      <div><span>Logro desbloqueado</span><strong>{item.name}</strong><small>{reward ? 'Nuevo tema · '+reward.label : rarities[item.rarity]} <ChevronRight size={13}/></small></div>
    </button>
    <button className="ach-close" aria-label="Cerrar aviso de logro" onClick={dismiss}><X size={15}/></button>
  </div>
}
