import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { FileDown, Download, Globe2, HardDrive, Palette, RefreshCw, Settings2, Upload, X } from 'lucide-react'
import type { ExportOptions, LibraryApi, UpdateStatus } from '../electron/types'
import { MetadataSettings, type useOnlineMetadata } from './OnlineMetadata'
import { UpdatesPanel } from './UpdatesPanel'
import { ThemePicker } from './ThemePicker'
import type { useLibraryTheme } from './libraryTheme'
import './settings.css'

const tabs = [
  { id: 'appearance', label: 'Apariencia', icon: Palette },
  { id: 'metadata', label: 'Metadatos', icon: Globe2 },
  { id: 'export', label: 'Exportar', icon: FileDown },
  { id: 'backups', label: 'Copias de seguridad', icon: HardDrive },
  { id: 'updates', label: 'Actualizaciones', icon: RefreshCw }
] as const
type Tab = typeof tabs[number]['id']

interface SettingsProps {
  api: LibraryApi
  online: ReturnType<typeof useOnlineMetadata>
  updates?: UpdateStatus
  appearance: ReturnType<typeof useLibraryTheme>
  close: () => void
}

export function SettingsDialog({ api, online, updates, appearance, close }: SettingsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<Tab>(updates?.phase === 'ready' ? 'updates' : 'appearance')
  const [version, setVersion] = useState('…')
  const [operation, setOperation] = useState<'catalog' | 'export' | 'restore' | null>(null)
  const [options,setOptions] = useState<ExportOptions>({format:'csv',separator:';',includeNotes:false})
  const [catalogResult,setCatalogResult] = useState<{path?:string;error?:string}>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const busy = operation !== null || updates?.phase === 'installing'

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    api.getVersion().then(setVersion).catch(() => setVersion('No disponible'))
  }, [api])

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex(item => item.id === tab)
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % tabs.length; break
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    event.preventDefault()
    if (busy) return
    setTab(tabs[next].id)
    event.currentTarget.querySelectorAll('button')[next].focus()
  }

  async function saveCatalog() {
    setOperation('catalog')
    setCatalogResult({})
    try {
      const path = await api.exportCatalog(options)
      if (path) setCatalogResult({path})
    } catch (err) {
      setCatalogResult({error:err instanceof Error ? err.message : 'No se pudo exportar la biblioteca.'})
    } finally { setOperation(null) }
  }
  async function runBackup(action: 'export' | 'restore') {
    setOperation(action)
    setError('')
    setMessage('')
    try {
      if (action === 'export') {
        const path = await api.exportBackup()
        if (path) setMessage('Copia guardada en: ' + path)
      } else {
        const path = await api.restoreBackup()
        if (path) {
          window.alert('Biblioteca restaurada. Copia preventiva: ' + path)
          window.location.reload()
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setOperation(null)
    }
  }

  return <dialog ref={dialog} className="settings-dialog" aria-labelledby="settings-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}
    onClick={event => { if (!busy && event.target === event.currentTarget) close() }}>
    <div className="settings-body">
      <header>
        <h2 id="settings-title"><Settings2 size={21} aria-hidden="true"/> Configuración</h2>
        <button className="settings-close" aria-label="Cerrar" disabled={busy} onClick={close}><X size={19}/></button>
      </header>
      <div className="settings-tabs" role="tablist" aria-label="Configuración" onKeyDown={navigateTabs}>
        {tabs.map(({ id, label, icon: Icon }) =>
          <button key={id} role="tab" id={'tab-' + id} aria-controls={'panel-' + id}
            aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
            disabled={busy} onClick={() => setTab(id)}>
            <Icon size={16} aria-hidden="true"/>{label}
            {id === 'updates' && updates?.phase === 'ready' && <span className="update-dot" aria-label="Actualización lista"/>}
          </button>
        )}
      </div>

      <section role="tabpanel" id="panel-appearance" aria-labelledby="tab-appearance" hidden={tab !== 'appearance'}>
        <ThemePicker appearance={appearance}/>
      </section>

      <section role="tabpanel" id="panel-metadata" aria-labelledby="tab-metadata" hidden={tab !== 'metadata'}>
        <MetadataSettings online={online}/>
      </section>
      <section role="tabpanel" id="panel-export" aria-labelledby="tab-export" hidden={tab !== 'export'}>
        <h3>Exportar biblioteca</h3>
        <p>Guarda las fichas, colecciones, valoraciones y datos de lectura. Para copiar también los archivos de los libros y las portadas, usa Copias de seguridad.</p>
        <fieldset className="export-options" disabled={busy} onChange={()=>setCatalogResult({})}>
          <div className="export-formats">
            {(['csv','json'] as const).map(format=><label key={format}>
              <input type="radio" name="export-format" checked={options.format===format} aria-label={format.toUpperCase()}
                onChange={()=>setOptions({...options,format})}/>
              <strong>{format.toUpperCase()}</strong>
              <small>{format==='csv' ? 'Una fila por libro para Excel o Sheets.' : 'Incluye filtros, historial diario, objetivos y logros.'}</small>
            </label>)}
          </div>
          {options.format==='csv' && <label className="export-separator">Separador de columnas
            <select value={options.separator} onChange={e=>setOptions({...options,separator:e.target.value===';'?';':','})}>
              <option value=";">Punto y coma (Excel en español)</option><option value=",">Coma</option>
            </select>
          </label>}
          <label className="export-private"><input type="checkbox" checked={options.includeNotes}
            onChange={e=>setOptions({...options,includeNotes:e.target.checked})}/> Incluir reseñas, frases, anotaciones y marcadores</label>
        </fieldset>
        <button className="primary-btn" disabled={busy} onClick={()=>void saveCatalog()}><Download size={16}/>
          {operation==='catalog'?'Exportando…':'Exportar '+options.format.toUpperCase()}</button>
        {catalogResult.path && <p role="status">Biblioteca guardada en {catalogResult.path}</p>}
        {catalogResult.error && <p className="dialog-error" role="alert">{catalogResult.error}</p>}
      </section>
      <section role="tabpanel" id="panel-backups" aria-labelledby="tab-backups" hidden={tab !== 'backups'}>
        <h3>Guardar una copia</h3>
        <p>Exporta libros, metadatos, portadas, colecciones, progreso, anotaciones, estadísticas y objetivos a una carpeta de tu elección. La copia no está cifrada.</p>
        <button className="primary-btn" disabled={busy} onClick={() => void runBackup('export')}>
          <Download size={16}/> {operation === 'export' ? 'Creando copia…' : 'Crear copia de seguridad'}
        </button>
        {message && <p role="status">{message}</p>}
        <h3>Restaurar biblioteca</h3>
        <p>Selecciona una copia exportada por BookShelf. Antes de reemplazar la biblioteca actual se guardará una copia preventiva.</p>
        <button className="tool-btn" disabled={busy} onClick={() => void runBackup('restore')}>
          <Upload size={16}/> {operation === 'restore' ? 'Restaurando…' : 'Importar copia de seguridad'}
        </button>
        {error && <p role="alert" className="dialog-error">{error}</p>}
      </section>
      <section role="tabpanel" id="panel-updates" aria-labelledby="tab-updates" hidden={tab !== 'updates'}>
        {tab === 'updates' && <UpdatesPanel api={api} state={updates}/>}
      </section>
      <footer>BookShelf <span>Versión instalada: {version}</span></footer>
    </div>
  </dialog>
}
