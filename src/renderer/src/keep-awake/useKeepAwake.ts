import { useCallback, useRef, useState } from 'react'
import type { KeepAwakeView } from '../../../shared/keep-awake'
import { useMainView } from '../useMainView'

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
  const view = useMainView('keepAwake.changed', 'keepAwake.get')
  const [busy, setBusy] = useState(false)
  // A double click asks once: the second click comes before React draws busy.
  const running = useRef(false)

  const set = useCallback((on: boolean): void => {
    if (running.current) return
    running.current = true
    setBusy(true)
    // The new state arrives as `keepAwake.changed`, which the main process
    // sends for the change before it answers.
    void window.hecaton.request('keepAwake.set', { on }).then(() => {
      running.current = false
      setBusy(false)
    })
  }, [])

  return { view, busy, set }
}
