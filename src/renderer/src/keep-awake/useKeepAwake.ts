import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeepAwakeView } from '../../../shared/keep-awake'

export interface KeepAwake {
  /** As the main process last sent it. Null until it has answered. */
  view: KeepAwakeView | null
  /** True while a change asked for here runs. */
  busy: boolean
  /** Asks the main process to turn it on or off. Does nothing while a change runs. */
  set(on: boolean): void
}

/** The keep-awake toggle (#114), as the main process reports it. */
export function useKeepAwake(): KeepAwake {
  const [view, setView] = useState<KeepAwakeView | null>(null)
  const [busy, setBusy] = useState(false)
  // A double click asks once: the second click comes before React draws busy.
  const running = useRef(false)

  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('keepAwake.changed', (next) => {
      if (current) setView(next)
    })
    void window.hecaton.request('keepAwake.get').then((result) => {
      if (current && result.ok) setView(result.value)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])

  const set = useCallback((on: boolean): void => {
    if (running.current) return
    running.current = true
    setBusy(true)
    void window.hecaton.request('keepAwake.set', { on }).then((result) => {
      running.current = false
      setBusy(false)
      if (result.ok) setView(result.value)
    })
  }, [])

  return { view, busy, set }
}
