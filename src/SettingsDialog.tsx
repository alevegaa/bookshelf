import { useEffect, useState } from 'react'
import { Download, Settings2, Upload } from 'lucide-react'
import type { LibraryApi } from '../electron/types'

export function SettingsDialog({api,close}:{api:LibraryApi;close:()=>void}) {
  const [version,setVersion]=useState('…')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  useEffect(()=>{api.getVersion().then(setVersion).catch(()=>setVersion('No disponible'))},[api])
  async function backup(){
    setBusy(true);setError('');setMessage('')
    try{const path=await api.exportBackup();if(path)setMessage('Copia guardada en: '+path)}
    catch(err){setError(err instanceof Error?err.message:String(err))}
    finally{setBusy(false)}
  }
  async function restore(){
    setBusy(true);setError('');setMessage('')
    try{const path=await api.restoreBackup();if(path){window.alert('Biblioteca restaurada. Copia preventiva: '+path);window.location.reload()}}
    catch(err){setError(err instanceof Error?err.message:String(err))}
    finally{setBusy(false)}
  }
  return <div className="modal-backdrop" onClick={()=>{if(!busy)close()}}>
    <section className="collection-modal" role="dialog" aria-modal="true" aria-label="Configuración" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'&&!busy)close()}}>
      <button className="modal-close" aria-label="Cerrar" disabled={busy} onClick={close}>×</button>
      <h2><Settings2 size={20}/> Configuración</h2>
      <h3>Acerca de BookShelf</h3><p>Versión instalada: {version}</p>
      <h3>Copias de seguridad</h3>
      <p>Exporta libros, portadas, colecciones, progreso y anotaciones a una carpeta de tu elección. La copia no está cifrada.</p>
      <button className="primary-btn" disabled={busy} onClick={()=>void backup()}><Download size={16}/> {busy?'Creando copia…':'Crear copia de seguridad'}</button>
      {message&&<p role="status" style={{overflowWrap:'anywhere'}}>{message}</p>}
      {error&&<p role="alert" className="dialog-error">{error}</p>}
      <h3>Restaurar biblioteca</h3>
      <p>Selecciona la carpeta de una copia exportada por BookShelf. Reemplazará la biblioteca actual, conservando una copia preventiva.</p>
      <button className="tool-btn" disabled={busy} onClick={()=>void restore()}><Upload size={16}/> Importar copia de seguridad</button>
    </section>
  </div>
}
