import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Check, X } from 'lucide-react'
import { avatarColors, backgrounds, type Profile } from '../../electron/profile'
import { achievements, type Unlocks } from '../../electron/achievements'
import { Landscape } from './Landscape'

export function Avatar({profile}:{profile: Profile}) {
  const letters = profile.name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('')
  return <span className="portrait" style={{backgroundColor:avatarColors[profile.tint]}} aria-hidden="true">
    {profile.avatar ? <img alt="" src={profile.avatar}/> : letters.toLocaleUpperCase('es')}
  </span>
}

// Re-encode raster files locally, dropping metadata and limiting the stored dimensions.
async function resize(file: File, avatar: boolean) {
  if (file.size>12*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error()
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, (avatar?256:1920)/Math.max(image.width,image.height))
    canvas.width = avatar?256:Math.max(1,Math.round(image.width*ratio))
    canvas.height = avatar?256:Math.max(1,Math.round(image.height*ratio))
    const ctx = canvas.getContext('2d')!
    const w=avatar?Math.min(image.width,image.height):image.width
    const h=avatar?w:image.height
    ctx.drawImage(image,(image.width-w)/2,(image.height-h)/2,w,h,0,0,canvas.width,canvas.height)
    for (const quality of [.86,.69,.5]) {
      const result = canvas.toDataURL('image/jpeg',quality)
      if (result.length <= (avatar?200000:3000000)) return result
    }
    throw Error()
  } finally { image.close() }
}

export function Editor({initial,unlocked,save,close}:{
  initial: Profile; unlocked: Unlocks; save:(value:Profile)=>Promise<void>; close:()=>void
}) {
  const [p,set] = useState(initial)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog = ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  async function upload(file:File, key:'avatar'|'photo') {
    setBusy(true)
    setError('')
    try {
      const data = await resize(file,key==='avatar')
      set(prev=>({...prev,[key]:data,background:key==='photo'?'photo':prev.background}))
    } catch { setError('Elige una imagen JPG, PNG o WebP de hasta 12 MB.') }
    finally { setBusy(false) }
  }
  function picker(key:'avatar'|'photo', text:string) {
    return <label className="tool-btn upload-photo"><ImagePlus size={16}/>{text}
      <input type="file" aria-label={text} accept="image/png,image/jpeg,image/webp" onChange={e=>{
        const file=e.target.files?.[0]
        if(file) void upload(file,key)
        e.target.value=''
      }}/>
    </label>
  }
  return <dialog className="profile-editor" ref={ref} aria-label="Editar perfil" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <form onSubmit={async e=>{
      e.preventDefault()
      if (busy || !p.name.trim()) return
      setBusy(true)
      try { await save(p); close() }
      catch { setBusy(false); setError('No se pudo guardar tu perfil. Vuelve a intentarlo.') }
    }}>
      <header><h2>Editar perfil</h2><button type="button" aria-label="Cerrar" onClick={close} disabled={busy}><X size={20}/></button></header>
      <fieldset disabled={busy}>
        <div className="portrait-row">
          <Avatar profile={p}/>
          <div><label>Nombre<input type="text" maxLength={40} required value={p.name} onChange={e=>set({...p,name:e.target.value})}/></label>
            <div className="profile-line">{picker('avatar','Elegir avatar')}
              {avatarColors.map((c,tint)=><button key={c} type="button" style={{backgroundColor:c}}
                aria-label={'Usar iniciales · '+['Azul','Verde','Cobre','Rosa'][tint]} className="avatar-color"
                onClick={()=>set({...p,tint,avatar:''})}>{!p.avatar && tint===p.tint && <Check size={14}/>}</button>)}
            </div>
          </div>
        </div>
        <h3>Fondo de la biblioteca</h3>
        <div className="profile-line scenes">
          {([...Object.keys(backgrounds),...(p.photo?['photo']:[])] as Profile['background'][]).map(background=>
            <button key={background} type="button" aria-pressed={p.background===background} onClick={()=>set({...p,background})}>
              <span><Landscape profile={{...p,background}}/></span>
              {background==='photo'?'Mi imagen':backgrounds[background]}
            </button>)}
        </div>
        <div className="profile-line">{picker('photo','Subir fondo')}
          {p.photo && <button type="button" className="tool-btn" onClick={()=>set({...p,photo:'',background:p.background==='photo'?'plain':p.background})}>Quitar imagen</button>}
          {p.background!=='plain' && <label>Intensidad · {p.intensity} %
            <input type="range" min="10" max="60" value={p.intensity} onChange={e=>set({...p,intensity:Number(e.target.value)})}/></label>}
        </div>
        <small>JPG, PNG o WebP de hasta 12 MB. Se guarda una copia local.</small>
        <h3>Logros destacados · {p.featured.length}/3</h3>
        <small>Elige hasta tres en el orden que prefieras. Si no eliges ninguno, se muestran automáticamente.</small>
        <div className="profile-line">
          {achievements.filter(item=>unlocked[item.id]).map(({id,name})=>{
            const index=p.featured.indexOf(id)
            return <button type="button" className="tool-btn" key={id} aria-pressed={index>=0} disabled={index<0 && p.featured.length>=3}
              onClick={()=>set({...p,featured:index<0?[...p.featured,id]:p.featured.filter(v=>v!==id)})}>
              {index>=0 && (index+1)+' · '}{name}
            </button>
          })}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" className="tool-btn" onClick={close} disabled={busy}>Cancelar</button>
        <button className="primary-btn" disabled={busy || !p.name.trim()}>Guardar perfil</button></footer>
    </form>
  </dialog>
}
