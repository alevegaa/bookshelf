import { useState } from 'react'
import { CheckCircle2, CircleAlert, Download, RefreshCw, RotateCw } from 'lucide-react'
import type { LibraryApi, UpdateStatus } from '../electron/types'

function updateTitle(state: UpdateStatus) {
  switch (state.phase) {
    case 'current': return 'BookShelf está al día'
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
  if (!state) return <p role="status">Cargando el estado de las actualizaciones…</p>
  if (state.phase === 'unsupported') {
    return <p>Las actualizaciones están disponibles en la aplicación instalada para Windows de 64 bits.</p>
  }
  const { phase, automatic, checkedAt } = state
  const busy = phase === 'checking' || phase === 'downloading' || phase === 'installing'
  const ready = phase === 'ready'
  const Icon = ready || phase === 'current' ? CheckCircle2 :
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
            'Busca una nueva versión de BookShelf cuando quieras.')}</p>}
      </div>
    </div>

    <label className="update-toggle">
      <span>Buscar y descargar automáticamente
        <small>{automatic ? 'Al abrir BookShelf y cada 6 horas. Tú decides cuándo reiniciar.' : 'Puedes buscar nuevas versiones manualmente.'}</small>
      </span>
      <input type="checkbox" role="switch" checked={automatic} disabled={busy}
        aria-label="Buscar y descargar automáticamente"
        onChange={event => { const enabled = event.target.checked; void run(() => api.setAutomaticUpdates(enabled)) }}/>
    </label>

    <div className="update-actions">
      {ready && <button className="primary-btn" onClick={() => void run(api.installUpdate)}>
        <RotateCw size={15}/> Instalar y reiniciar
      </button>}
      <button className={ready ? 'tool-btn' : 'primary-btn'} disabled={busy} onClick={() => void run(api.checkForUpdates)}>
        <RefreshCw size={15}/> Buscar actualizaciones
      </button>
    </div>

    {error && <p className="dialog-error" role="alert">{error}</p>}
  </div>
}
