import { useState } from 'react'
import { X } from 'lucide-react'
import type { BookPatch } from '../electron/types'
import { genreKey, genreName } from '../electron/genres'

interface Props {
  genres: string[]
  primary: string
  extra: string[]
  edit: (values: BookPatch) => void
}

export function GenrePicker({ genres, primary, extra, edit }: Props) {
  const [creating, setCreating] = useState<'primary' | 'extra'>()
  const [draft, setDraft] = useState('')
  const options = [...new Set([...genres, primary, ...extra])].sort((a, b) => a.localeCompare(b, 'es'))
  const available = options.filter(g => g !== 'Sin categoría' && g !== primary && !extra.includes(g))
  const existing = options.find(g => genreKey(g) === genreKey(draft))
  const name = existing ?? genreName(draft)
  const canAdd = !!name && !name.includes(',') && (creating === 'primary' || !existing || available.includes(existing))
  const select = (kind: 'primary' | 'extra', value: string) => {
    setDraft('')
    if (!value) return setCreating(kind)
    setCreating(undefined)
    if (kind === 'extra') edit({additionalGenres: [...extra, value]})
    else edit({genre: value, ...(extra.includes(value) && {additionalGenres: extra.filter(g => g !== value)})})
  }
  return <>
    <label>Género<select aria-label="Género" value={primary} onChange={event => select('primary', event.target.value)}>
      {options.map(g => <option key={g}>{g}</option>)}
      <option value="">＋ Crear género…</option>
    </select></label>
    <label>Otros géneros<select aria-label="Otros géneros" value=" " disabled={extra.length >= 10}
      onChange={event => select('extra', event.target.value)}>
      <option value=" " disabled>{extra.length >= 10 ? 'Máximo de 10 géneros' : 'Añadir género…'}</option>
      {available.map(g => <option key={g}>{g}</option>)}
      <option value="">＋ Crear género…</option>
    </select></label>
    {creating && <div className="wide genre-new">
      <label>{creating === 'primary' ? 'Nuevo género principal' : 'Nuevo género adicional'}
        <input autoFocus value={draft} maxLength={80} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && canAdd) select(creating, name)
            if (e.key === 'Escape') { e.preventDefault(); setCreating(undefined) }
          }}/>
      </label>
      <button className="tool-btn" disabled={!canAdd} onClick={() => select(creating, name)}>{existing ? 'Usar género' : 'Añadir'}</button>
      <button className="tool-btn" onClick={() => setCreating(undefined)}>Cancelar</button>
      {existing && <p>{canAdd ? 'Ya existe «' + existing + '». Se usará ese género.' : 'Ese género ya está incluido o no se puede añadir.'}</p>}
      {name.includes(',') && <p>Añade un género cada vez.</p>}
    </div>}
    {extra.length > 0 && <div className="wide genre-tags">
      {extra.map(g => <button key={g} aria-label={'Quitar ' + g}
        onClick={() => edit({additionalGenres: extra.filter(item => item !== g)})}>{g}<X size={14}/></button>)}
    </div>}
  </>
}
