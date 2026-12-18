import { useCallback, useEffect, useState } from 'react'
import { achievements, type Achievement, type AchievementSnapshot } from '../../electron/achievements'
import type { LibraryApi } from '../../electron/types'

export function useAchievements(api?: LibraryApi) {
  const [snapshot, setSnapshot] = useState<AchievementSnapshot>()
  const [notifications, setNotifications] = useState<Achievement[]>([])
  const [error, setError] = useState(false)
  const dismiss = useCallback(() => setNotifications(items => items.slice(1)), [])

  useEffect(() => {
    if (!api) return
    let current: AchievementSnapshot | undefined
    let active = true
    const receive = (next: AchievementSnapshot) => {
      if (!active) return
      const previous = current
      if (previous) {
        const earned = achievements.filter(({ id }) => !previous.unlocked[id] && next.unlocked[id])
        if (earned.length) setNotifications(items => [...items, ...earned])
      }
      current = next
      setError(false)
      setSnapshot(next)
    }
    const unsubscribe = api.onAchievementsChanged(receive)
    void api.getAchievements().then(initial => {
      if (!current) receive(initial)
    }).catch(() => { if (active && !current) setError(true) })
    return () => { active = false; unsubscribe() }
  }, [api])

  return { snapshot, error, notification: notifications[0], dismiss }
}
