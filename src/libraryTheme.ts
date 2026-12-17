import { useState } from 'react'

export const libraryThemes = [
  { id: 'default', label: 'Predeterminado' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'light', label: 'Claro' },
  { id: 'black-red', label: 'Negro y rojo' },
  { id: 'white-red', label: 'Blanco y rojo' },
  { id: 'christmas', label: 'Navideño' }
] as const
export type LibraryTheme = typeof libraryThemes[number]['id']

const storageKey = 'bookshelf.library.theme'

function loadTheme(): LibraryTheme {
  try {
    const saved = localStorage.getItem(storageKey)
    return libraryThemes.find(theme => theme.id === saved)?.id ?? 'default'
  } catch {
    return 'default'
  }
}

export function useLibraryTheme() {
  const [theme, setTheme] = useState(loadTheme)
  const [saveError, setSaveError] = useState(false)

  function changeTheme(next: LibraryTheme) {
    setTheme(next)
    try {
      localStorage.setItem(storageKey, next)
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }

  return { theme, changeTheme, saveError }
}
