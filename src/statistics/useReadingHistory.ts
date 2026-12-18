import { useEffect, useState } from 'react'
import { emptyHistory, localDay, type ReadingHistory } from '../../electron/readingStats'
import type { LibraryApi } from '../../electron/types'

export function useReadingHistory(api?: LibraryApi, reading = false) {
  const [today, setToday] = useState(() => localDay())
  const [history, setHistory] = useState<ReadingHistory>()
  const [error, setError] = useState('')

  // Closing a reader flushes its last interval. getReadingHistory waits for
  // those queued writes so the home feed reflects the session just finished.
  useEffect(() => {
    if (reading) return
    let active = true
    setToday(localDay())
    setError('')
    if (!api) setHistory(emptyHistory())
    else void api.getReadingHistory().then(value => {
      if (active) setHistory(value)
    }).catch(() => { if (active) setError('No se pudo cargar el historial de lectura.') })
    const timer = setInterval(() => setToday(localDay()), 30000)
    return () => { active = false; clearInterval(timer) }
  }, [api, reading])

  return { today, history, setHistory, error }
}
