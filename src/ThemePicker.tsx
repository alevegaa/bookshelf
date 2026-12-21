import { achievements } from '../electron/achievements'
import { useState, type CSSProperties } from 'react'
import { BookOpen, Check, ChevronLeft, Copy, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { baseFor, colorKeys, colorNames, isHex, libraryThemes, rewards, lowContrast, presetColors, themeStyle,
  type CustomTheme, type LibraryTheme, type Palette, type useLibraryTheme } from './libraryTheme'

type Appearance = ReturnType<typeof useLibraryTheme>
type Draft = CustomTheme & {original:Palette}

function Preview({base,style}:{base:string;style?:CSSProperties}) {
  return <span className="library-preview" data-library-theme={base} style={style} aria-hidden="true">
    <span className="preview-sidebar"/><span className="preview-books"><i/><i/><i/></span>
  </span>
}

function ThemeEditor({appearance,initial,back}:{appearance:Appearance;initial:Draft;back:()=>void}) {
  const [label,setLabel] = useState(initial.label)
  const [colors,setColors] = useState(initial.colors)
  const [base,setBase] = useState('')
  const valid = colorKeys.every(key=>isHex(colors[key]))
  const palette = Object.fromEntries(colorKeys.map(k=>[k,isHex(colors[k]) ? colors[k] : initial.original[k]])) as Palette
  const editing = appearance.custom.some(item=>item.id===initial.id)
  const duplicate = [...libraryThemes,...rewards,...appearance.custom].some(item=>item.id!==initial.id &&
    item.label.localeCompare(label.trim(),'es',{sensitivity:'base'})===0)
  const canSave = valid && !!label.trim() && !duplicate
  return <form className="theme-editor" onSubmit={e=>{
    e.preventDefault()
    if (!canSave) return
    appearance.saveTheme({id:initial.id,label:label.trim(),colors})
    back()
  }}>
    <div className="theme-row">
      <button type="button" className="theme-back" onClick={back}><ChevronLeft size={16}/> Apariencia</button>
      <strong>{editing?'Editar tema':'Crear tema'}</strong>
    </div>
    <div className="theme-fields">
      <label>Nombre del tema<input autoFocus maxLength={40} required value={label} placeholder="Mi tema" onChange={e=>setLabel(e.target.value)}/></label>
      <label>Copiar colores de<select aria-label="Copiar colores de" value={base} onChange={e=>{
        const choice = e.target.value
        setBase(choice)
        setColors(choice ? presetColors(choice as LibraryTheme) : initial.original)
      }}><option value="">Paleta inicial</option>
        {libraryThemes.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
    </div>
    <div className="theme-workspace">
      <div className="theme-sample" aria-label="Vista previa del tema" data-library-theme={baseFor(palette)} style={themeStyle(palette)}>
        <div><BookOpen size={16}/> BookShelf<i/><i/><i/></div>
        <div><div>Mi biblioteca</div><strong>Continuar leyendo</strong>
          <div className="sample-book"><i/><span>Viaje a la Luna<small>Julio Verne</small><b>Leer</b></span></div>
        </div>
      </div>
      <div className="theme-swatches">
        {colorKeys.map(key=><div key={key}>
          <input type="color" aria-label={'Color de '+colorNames[key].toLowerCase()} value={palette[key]}
            onChange={e=>setColors({...colors,[key]:e.target.value})}/>
          <label>{colorNames[key]}<input aria-label={colorNames[key]+' en hexadecimal'} maxLength={7} spellCheck={false}
            aria-invalid={!isHex(colors[key])} value={colors[key]} onChange={e=>setColors({...colors,[key]:e.target.value})}/></label>
        </div>)}
      </div>
    </div>
    {duplicate ? <p className="dialog-error" role="alert">Ya hay un tema con ese nombre.</p> :
      !valid ? <p className="dialog-error" role="alert">Usa seis cifras hexadecimales después de #.</p> :
      lowContrast(colors) && <p role="status">Hay poco contraste. Prueba otro color de texto. BookShelf adapta el texto de los paneles para que sea legible.</p>}
    <div className="theme-editor-actions">
      <button type="button" className="tool-btn" onClick={()=>{setColors(initial.original);setBase('')}}><RotateCcw size={14}/> Restablecer</button>
      <button type="button" className="tool-btn" onClick={back}>Cancelar</button>
      <button className="primary-btn" disabled={!canSave}><Check size={15}/> Guardar y aplicar</button>
    </div>
  </form>
}

export function RewardThemes({appearance}:{appearance:Appearance}) {
  return <div className="theme-cards rewards">
    {rewards.map(({id,label,goal,colors})=>{
      const locked = !appearance.allowed(id)
      const task = achievements.find(a=>a.id===goal)!
      return <button type="button" className="reward-choice" key={id} disabled={locked}
        aria-pressed={appearance.theme===id} onClick={()=>appearance.changeTheme(id)}>
        <Preview base={baseFor(colors)} style={themeStyle(colors)}/>
        <strong>{label}{appearance.theme===id && <Check size={14}/>}</strong>
        <small>{locked ? task.description : appearance.theme===id ? 'En uso' : 'Aplicar tema'}</small>
      </button>
    })}
  </div>
}

export function ThemePicker({appearance}:{appearance:Appearance}) {
  const [draft,setDraft] = useState<Draft>()
  function start(item?:CustomTheme, copy=false) {
    const colors = item?.colors ?? appearance.active?.colors ?? presetColors(appearance.base as LibraryTheme)
    setDraft({id:item && !copy ? item.id : 'custom-'+crypto.randomUUID(),
      label:item ? (copy?'Copia de '+item.label:item.label).slice(0,40) : '', colors,original:colors})
  }
  if (draft) return <ThemeEditor appearance={appearance} initial={draft} back={()=>setDraft(undefined)}/>
  return <>
    <fieldset>
      <legend>Temas de BookShelf</legend>
      <div className="theme-cards">
        {libraryThemes.map(({ id, label }) =>
          <label key={id} className="theme-card">
            <Preview base={id}/>
            <span className="theme-caption">
              <input type="radio" name="library-theme" value={id} checked={appearance.theme === id}
                onChange={() => appearance.changeTheme(id)}/>{label}
            </span>
          </label>
        )}
      </div>
    </fieldset>
    <h3>Temas por logros</h3>
    <RewardThemes appearance={appearance}/>
    <div className="theme-row theme-custom-head"><h3>Mis temas</h3>
      <button className="tool-btn" onClick={()=>start()}><Plus size={16}/> Crear tema</button></div>
    {appearance.custom.map(item=><div className="custom-theme" key={item.id}>
      <label><input type="radio" name="library-theme" value={item.id} checked={appearance.theme===item.id}
        onChange={()=>appearance.changeTheme(item.id)}/>
        <Preview base={baseFor(item.colors)} style={themeStyle(item.colors)}/><span>{item.label}</span></label>
      <button title="Editar tema" aria-label={'Editar '+item.label} onClick={()=>start(item)}><Pencil size={15}/></button>
      <button title="Duplicar tema" aria-label={'Duplicar '+item.label} onClick={()=>start(item,true)}><Copy size={15}/></button>
      <button title="Eliminar tema" aria-label={'Eliminar '+item.label} onClick={()=>{
        if (window.confirm('¿Eliminar el tema «'+item.label+'»?')) appearance.deleteTheme(item.id)
      }}><Trash2 size={15}/></button>
    </div>)}
    <p>Los temas personalizados se guardan en este equipo. El aspecto de las páginas se ajusta en el lector.</p>
    {appearance.saveError && <p role="alert" className="dialog-error">No se pudo guardar el cambio. Se aplicará solo durante esta sesión.</p>}
  </>
}
