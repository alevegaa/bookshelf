import { useState } from 'react'
import { CheckCircle2, CircleAlert, Download, ExternalLink, KeyRound, RefreshCw, RotateCw } from 'lucide-react'
import type { LibraryApi, UpdateStatus } from '../electron/types'

function updateTitle(state: UpdateStatus) {
  switch (state.phase) {
    case 'current': return 'BookShelf está al día'
    case 'access': return 'Se necesita acceso a GitHub'
    case 'checking': return 'Buscando actualizaciones…'
    case 'downloading': return 'Descargando BookShelf ' + state.version
    case 'ready': return 'BookShelf ' + state.version + ' está listo'
    case 'installing': return 'Instalando la actualización…'
    case 'error': return 'No se pudo actualizar'
    default: return 'Actualizaciones de BookShelf'
  }
}

export function UpdatesPanel({ api, state }: { api: LibraryApi; state?: UpdateStatus }) {
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  if (!state || state.phase === 'unsupported') {
    return <p>Las actualizaciones están disponibles en la aplicación instalada para Windows de 64 bits.</p>
  }
  const { phase, connected, automatic, checkedAt } = state
  const busy = phase === 'checking' || phase === 'downloading' || phase === 'installing'
  const ready = phase === 'ready'
  const accessForm = editing || phase === 'access'
  const Icon = ready || phase === 'current' ? CheckCircle2 : phase === 'access' ? KeyRound :
    phase === 'error' ? CircleAlert : phase === 'downloading' ? Download : RefreshCw

  async function run(action: () => Promise<void>) {
    setError('')
    try { await action() }
    catch { setError('No se pudo completar la operación. Vuelve a intentarlo.') }
  }

  return <div className="updates-panel">
    <div className="update-summary" role="status">
      <div className="update-icon"><Icon size={20} aria-hidden="true"/></div>
      <div>
        <h3>{updateTitle(state)}</h3>
        {phase === 'downloading' ?
          <div className="update-progress"><progress aria-label="Descarga" value={state.percent} max={100}/>{state.percent}%</div> :
          <p>{state.message || (ready ? 'Descarga verificada. Se conservarán tus libros y ajustes.' :
            checkedAt ? 'Última comprobación el ' + new Date(checkedAt).toLocaleString('es-ES', { dateStyle:'short', timeStyle:'short' }) :
            'Consulta las versiones estables publicadas en GitHub.')}</p>}
      </div>
    </div>

    <label className="update-toggle">
      <input type="checkbox" checked={automatic} disabled={busy}
        onChange={event => { const enabled = event.target.checked; void run(() => api.setAutomaticUpdates(enabled)) }}/>
      <span>Buscar y descargar automáticamente
        <small>Al abrir BookShelf y cada 6 horas. Tú decides cuándo reiniciar.</small>
      </span>
    </label>

    <div className="update-actions">
      {ready && <button className="primary-btn" onClick={() => void run(api.installUpdate)}>
        <RotateCw size={15}/> Instalar y reiniciar
      </button>}
      <button className={ready ? 'tool-btn' : 'primary-btn'} disabled={busy} onClick={() => void run(api.checkForUpdates)}>
        <RefreshCw size={15}/> Buscar actualizaciones
      </button>
    </div>

    <div className="update-access">
      <div className="update-actions">
        <h3><KeyRound size={15} aria-hidden="true"/>{connected ? 'Acceso guardado' : 'Repositorio privado'}</h3>
        {!accessForm && <button className="tool-btn" disabled={busy} onClick={() => setEditing(true)}>
          {connected ? 'Cambiar acceso' : 'Conectar GitHub'}
        </button>}
        {connected && <button className="tool-btn" disabled={busy} onClick={() => {
          setEditing(false)
          void run(() => api.setUpdateAccess(null))
        }}>Olvidar acceso</button>}
      </div>
      {accessForm && <form onSubmit={event => {
        event.preventDefault()
        const input = event.currentTarget.elements.namedItem('access') as HTMLInputElement
        const value = input.value.trim()
        input.value = ''
        setEditing(false)
        void run(() => api.setUpdateAccess(value))
      }}>
        <p>Crea un token de GitHub para <b>alevegaa/bookshelf</b> con el permiso <b>Contents</b> de solo lectura. Se guardará cifrado en este equipo.</p>
        <button className="update-link" type="button" disabled={busy} onClick={() => void run(api.openUpdateAccess)}>
          Crear token en GitHub <ExternalLink size={13}/>
        </button>
        <div className="update-actions">
          <input type="password" name="access" placeholder="Token de acceso" aria-label="Token de acceso" autoComplete="off" required maxLength={265} disabled={busy}/>
          <button className="tool-btn" disabled={busy}>Guardar y comprobar</button>
        </div>
      </form>}
    </div>
    {error && <p className="dialog-error" role="alert">{error}</p>}
  </div>
}
