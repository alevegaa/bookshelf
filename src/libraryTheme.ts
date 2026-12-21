import type { Unlocks } from '../electron/achievements'
import { useState, type CSSProperties } from 'react'

export const libraryThemes = [
  { id: 'default', label: 'Predeterminado' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'light', label: 'Claro' },
  { id: 'black-red', label: 'Negro y rojo' },
  { id: 'white-red', label: 'Blanco y rojo' },
  { id: 'christmas', label: 'Navideño' }
] as const
export type LibraryTheme = typeof libraryThemes[number]['id']
export const colorNames = {
  canvas:'Fondo', sidebar:'Barra lateral', topbar:'Barra superior', surface:'Paneles', text:'Texto', accent:'Acento',
}
export type ColorKey = keyof typeof colorNames
export type Palette = Record<ColorKey,string>
export type CustomTheme = {id:string; label:string; colors:Palette}
export const rewards = [
  { id:'amber', label:'Ámbar', goal:'first', colors:{canvas:'#241915',sidebar:'#1a1210',topbar:'#201613',surface:'#36251d',text:'#fff1d9',accent:'#ffbd6b'} },
  { id:'lagoon', label:'Laguna', goal:'marathon', colors:{canvas:'#e1f3ec',sidebar:'#c9e6db',topbar:'#f0faf6',surface:'#f9fffc',text:'#133932',accent:'#09645a'} },
  { id:'nebula', label:'Nebulosa', goal:'ten', colors:{canvas:'#171329',sidebar:'#120f20',topbar:'#19132d',surface:'#292241',text:'#f7f1ff',accent:'#c19afa'} },
] as const
export const colorKeys = Object.keys(colorNames) as ColorKey[]
export const isHex = (value:unknown):value is string => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value)
const storageKey = 'bookshelf.library.theme'
const customKey = 'bookshelf.library.customThemes'

export function presetColors(id: LibraryTheme): Palette {
  // Read the same CSS tokens as the original six previews, including short hex colors.
  const node = document.createElement('span')
  node.dataset.libraryTheme = id
  document.body.appendChild(node)
  try {
    const styles = getComputedStyle(node)
    return Object.fromEntries(colorKeys.map(key => {
      const color = styles.getPropertyValue('--' + key).trim()
      return [key,color.length === 4 ? '#' + color.slice(1).split('').map(v=>v+v).join('') : color]
    })) as Palette
  } finally { node.remove() }
}

function brightness(hex: string) {
  const values = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4)
  return values[0]*0.2126 + values[1]*0.7152 + values[2]*0.0722
}
function contrast(a: string, b: string) {
  const x = brightness(a), y = brightness(b)
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)
}
export const baseFor = (colors: Palette) => brightness(colors.canvas) > 0.18 ? 'light' : 'dark'
const ink = (bg: string) => brightness(bg) > 0.18 ? '#000000' : '#ffffff'
export const lowContrast = (p: Palette) => [p.canvas,p.surface,p.sidebar,p.topbar].some(bg=>contrast(bg,p.text)<3)
export function themeStyle(p: Palette): CSSProperties {
  const mix = (a: string, percent: number, b: string) => 'color-mix(in srgb, ' + a + ' ' + percent + '%, ' + b + ')'
  const readable = (bg: string) => contrast(bg,p.text) >= 3 ? p.text : ink(bg)
  const text = readable(p.surface)
  const line = mix(text,18,p.surface)
  const active = mix(p.accent,18,p.surface)
  const accentText = contrast(p.surface,p.accent) >= 3 ? p.accent : mix(text,72,p.accent)
  return {
    '--sidebar-ink':readable(p.sidebar), '--canvas-ink':readable(p.canvas), '--topbar-ink':readable(p.topbar),
    '--canvas':p.canvas, '--sidebar':p.sidebar, '--topbar':p.topbar, '--surface':p.surface, '--panel':p.surface,
    '--field':mix(p.canvas,50,p.surface), '--text':text, '--title':text, '--heading':text, '--field-text':text,
    '--secondary':mix(text,80,p.surface), '--muted':mix(text,68,p.surface), '--control-text':mix(text,80,p.surface),
    '--line':line, '--control-line':mix(text,28,p.surface), '--tile-border':line, '--divider':line, '--button-line':line,
    '--soft-line':line, '--tool-border':line, '--focus-line':accentText, '--track':mix(text,19,p.surface),
    '--hover':mix(text,9,p.surface), '--action':mix(text,6,p.surface), '--active':active, '--emphasis':active,
    '--accent':p.accent, '--accent-hover':mix(p.accent,88,ink(p.accent)), '--accent-text':accentText,
    '--accent-muted':accentText, '--accent-surface':active, '--accent-border':mix(p.accent,60,p.surface),
    '--accent-ink':ink(p.accent), '--selected-fill':p.accent, '--selected-ink':ink(p.accent),
    '--selection-ring':p.accent+'44', '--overlay-button':p.surface+'f0',
  } as CSSProperties
}

function load() {
  let theme = 'default'
  const custom: CustomTheme[] = []
  try {
    const saved = localStorage.getItem(storageKey)
    if ([...libraryThemes,...rewards].some(t=>t.id===saved)) theme = saved!
    const entries = JSON.parse(localStorage.getItem(customKey) ?? '[]')
    if (Array.isArray(entries)) for (const item of entries) {
      if (typeof item?.id !== 'string' || !/^custom-[a-f0-9-]{36}$/i.test(item.id) ||
        typeof item.label !== 'string' || !item.label.trim() || item.label.length > 40 ||
        custom.some(t=>t.id===item.id) || !colorKeys.every(k=>isHex(item.colors?.[k]))) continue
      custom.push(item)
      if (item.id === saved) theme = item.id
    }
  } catch { /* Keep the built-in choices usable if settings are unavailable. */ }
  return {theme,custom}
}

export function useLibraryTheme(unlocked: Unlocks = {}) {
  const [{theme:saved,custom},setState] = useState(load)
  const allowed = (id: string) => !rewards.some(t=>t.id===id && !unlocked[t.goal])
  const theme = allowed(saved) ? saved : 'default'
  const [saveError, setSaveError] = useState(false)
  const active = [...custom,...rewards].find(t=>t.id===theme)
  function changeTheme(next: string, list = custom) {
    if (!allowed(next)) return
    setState({theme:next,custom:list})
    try {
      if (list !== custom) localStorage.setItem(customKey,JSON.stringify(list))
      localStorage.setItem(storageKey,next)
      setSaveError(false)
    } catch { setSaveError(true) }
  }
  function saveTheme(item: CustomTheme) {
    const list = custom.some(t=>t.id===item.id) ? custom.map(t=>t.id===item.id ? item : t) : [...custom,item]
    changeTheme(item.id,list)
  }
  function deleteTheme(id: string) {
    changeTheme(id===theme?'default':theme,custom.filter(t=>t.id!==id))
  }
  return {
    theme, custom, allowed, active, changeTheme, saveTheme, deleteTheme, saveError,
    base:active ? baseFor(active.colors) : theme, style:active && themeStyle(active.colors),
  }
}
