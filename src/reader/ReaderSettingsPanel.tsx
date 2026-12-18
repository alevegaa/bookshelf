import { isComic } from '../../electron/types'
import { useState } from 'react'
import { BookOpenText, Columns2, MoveHorizontal, MoveVertical, Palette, RotateCcw, Scan, Type, X, Layers, Maximize2 } from 'lucide-react'
import type { Format } from '../../electron/types'
import type { ReaderSettings } from './model'

type Setting = 'theme'|'font'|'lineHeight'|'margin'|'pageWidth'|'texture'|'spread'|'fit'|'direction'|'reset'
const entries = [
  {id:'theme',label:'Color de página',Icon:Palette},
  {id:'texture',label:'Textura de papel',Icon:Layers,notComic:true},
  {id:'font',label:'Tipografía',Icon:Type,epub:true},
  {id:'lineHeight',label:'Interlineado',Icon:MoveVertical,epub:true},
  {id:'margin',label:'Márgenes',Icon:Scan,epub:true},
  {id:'pageWidth',label:'Ancho de página',Icon:MoveHorizontal,epub:true},
  {id:'fit',label:'Ajuste del PDF',Icon:Maximize2,pdf:true},
  {id:'spread',label:'Vista de página',Icon:BookOpenText},
  {id:'direction',label:'Sentido de lectura',Icon:MoveHorizontal,comic:true},
  {id:'reset',label:'Restablecer ajustes',Icon:RotateCcw},
] as const

interface Props {
  format:Format
  settings:ReaderSettings
  change:(patch:Partial<ReaderSettings>)=>void
  reset:()=>void
  close:()=>void
}
export function ReaderSettingsPanel({format,settings,change,reset,close}:Props) {
  const [active,setActive]=useState<Setting|null>(null)
  const comic = isComic(format)
  const continuous = comic && settings.continuous
  const available=entries.filter(item => !continuous || (item.id !== 'direction' && item.id !== 'fit')).filter(item=>!('epub' in item && format!=='epub')&&!('pdf' in item && format==='epub')&&!('notComic' in item&&comic)&&!('comic' in item&&!comic)).map(item=>item.id==='theme'&&comic?{...item,label:'Color del entorno'}:item.id==='fit'&&comic?{...item,label:'Ajuste de página'}:item)
  const selected=available.find(item=>item.id===active)
  const range=(key:'lineHeight'|'margin'|'pageWidth',min:number,max:number,step:number,unit='')=><div className="setting-range">
    <output>{key==='lineHeight'?settings[key].toFixed(2).replace(/0$/,''):settings[key]+unit}</output>
    <input type="range" aria-label={selected?.label} min={min} max={max} step={step} value={settings[key]} onChange={e=>change({[key]:Number(e.target.value)})}/>
    <div className="setting-range-limits"><span>{min}{unit}</span><span>{max}{unit}</span></div>
  </div>
  return <div id="reader-settings" className="reader-settings-dock" onKeyDown={event=>{
    if(event.key==='Escape'){event.stopPropagation();if(active)setActive(null);else close()}
  }}>
    <div className="reader-settings-rail" role="group" aria-label="Ajustes de página">
      {available.map(({id,label,Icon})=><button type="button" key={id} className={'setting-circle'+(active===id?' active':'')} title={label} aria-label={label} aria-expanded={active===id} aria-controls={active===id?'reader-setting-popover':undefined} onClick={()=>setActive(old=>old===id?null:id)}><Icon size={20} strokeWidth={1.7}/></button>)}
      <button type="button" className="setting-circle setting-close" title="Cerrar ajustes" aria-label="Cerrar ajustes" onClick={close}><X size={19}/></button>
    </div>
    {selected&&<section className="reader-setting-popover" id="reader-setting-popover" role="group" aria-label={selected.label}>
      <div className="setting-heading"><h3>{selected.label}</h3><button type="button" aria-label="Cerrar este ajuste" onClick={()=>setActive(null)}><X size={17}/></button></div>
      {active==='theme'&&<>
        <div className="theme-choices">
          {([{id:'light',label:'Blanco',paper:'#ffffff',ink:'#20262c'},{id:'sepia',label:'Sepia',paper:'#f5ead5',ink:'#372c20'},{id:'dark',label:'Oscuro',paper:'#20252d',ink:'#e5e2dc'}] as const).map(item=><button type="button" key={item.id} aria-pressed={settings.theme===item.id} className={'theme-option'+(settings.theme===item.id?' selected':'')} onClick={()=>change({theme:item.id})}><span style={{background:item.paper,color:item.ink}}>Aa</span>{item.label}</button>)}
        </div>
        {format!=='epub'&&<small>Las páginas conservan sus colores originales; el tema cambia el entorno.</small>}
      </>}
      {active==='texture'&&<div className="setting-options">
        {([{id:'paper',label:'Papel natural'},{id:'grain',label:'Papel con más relieve'},{id:'smooth',label:'Sin textura'}] as const).map(item=><button type="button" className={'setting-option'+(settings.texture===item.id?' selected':'')} key={item.id} aria-pressed={settings.texture===item.id} onClick={()=>change({texture:item.id})}><span className={'texture-swatch texture-'+item.id}/>{item.label}</button>)}
      </div>}
      {active==='font'&&<div className="setting-options">
        {([{id:'original',label:'Original',font:'inherit'},{id:'serif',label:'Serif',font:'Georgia, serif'},{id:'sans',label:'Sans serif',font:'Segoe UI, sans-serif'},{id:'mono',label:'Monoespaciada',font:'Consolas, monospace'}] as const).map(item=><button type="button" className={'setting-option'+(settings.font===item.id?' selected':'')} key={item.id} aria-pressed={settings.font===item.id} onClick={()=>change({font:item.id})}><span style={{fontFamily:item.font,fontSize:19}}>Aa</span>{item.label}</button>)}
      </div>}
      {active==='lineHeight'&&range('lineHeight',1.1,2.2,.05)}
      {active==='margin'&&range('margin',12,64,4,' px')}
      {active==='pageWidth'&&range('pageWidth',560,1200,40,' px')}
      {active==='fit'&&<div className="setting-options">
        {([{id:'page',label:'Página completa'},{id:'width',label:'Al ancho'},{id:'actual',label:'Tamaño original'}] as const).map(item=><button type="button" className={'setting-option'+(settings.fit===item.id?' selected':'')} key={item.id} aria-pressed={settings.fit===item.id} onClick={()=>change({fit:item.id,pdfScale:100})}>{item.label}</button>)}
      </div>}
      {active==='spread'&&<div className="setting-options">
        <button type="button" className={'setting-option'+(!settings.spread&&!continuous?' selected':'')} aria-pressed={!settings.spread&&!continuous} onClick={()=>change({spread:false,continuous:false})}><BookOpenText size={19}/> Una página</button>
        <button type="button" className={'setting-option'+(settings.spread?' selected':'')} aria-pressed={settings.spread} onClick={()=>change({spread:true,continuous:false})}><Columns2 size={19}/> Doble página</button>
        {comic&&<button type="button" className={'setting-option'+(continuous?' selected':'')} aria-pressed={continuous}
          onClick={()=>change({continuous:true, spread:false})}><MoveVertical size={19}/> Desplazamiento vertical continuo</button>}
        {continuous&&<small>Usa la rueda, las flechas ↑ ↓ o Av Pág y Re Pág. Ajusta el ancho con el zoom.</small>}
      </div>}
      {active==='direction'&&<div className="setting-options"><button type="button" className={'setting-option'+(settings.direction==='rtl'?' selected':'')} aria-pressed={settings.direction==='rtl'} onClick={()=>change({direction:'rtl'})}>Derecha a izquierda (manga)</button><button type="button" className={'setting-option'+(settings.direction==='ltr'?' selected':'')} aria-pressed={settings.direction==='ltr'} onClick={()=>change({direction:'ltr'})}>Izquierda a derecha (cómic)</button></div>}
      {active==='reset'&&<div className="setting-options"><small>{comic?'Restaura los ajustes iniciales del lector de manga.':'Restaura el fondo blanco, el papel natural y los demás valores iniciales.'}</small><button type="button" className="reader-button" onClick={()=>{reset();setActive(null)}}>Restablecer</button></div>}
    </section>}
  </div>
}
