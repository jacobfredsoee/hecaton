import { useCallback, useEffect, useState } from 'react'
import type { Appearance, AppearanceView } from '../../../shared/appearance'

export interface AppearanceChoice {
  /** As the main process last sent it. Null until it has answered. */
  view: AppearanceView | null
  /** Asks the main process for this choice. The switch moves when it says so. */
  choose(appearance: Appearance): void
}

/**
 * System, Light or Dark (#163), as the main process keeps it. A choice in
 * View > Appearance arrives here too, so the switch and the menu agree.
 */
export function useAppearance(): AppearanceChoice {
  const [view, setView] = useState<AppearanceView | null>(null)

  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('appearance.changed', (next) => {
      if (current) setView(next)
    })
    void window.hecaton.request('appearance.get').then((result) => {
      if (current && result.ok) setView(result.value)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])

  const choose = useCallback((appearance: Appearance): void => {
    // The main process says the choice with `appearance.changed` before it is
    // saved, so the switch moves at once. The answer only says it was saved.
    void window.hecaton.request('appearance.set', { appearance })
  }, [])

  return { view, choose }
}
