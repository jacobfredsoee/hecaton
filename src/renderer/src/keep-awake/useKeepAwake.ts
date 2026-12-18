import { useCallback } from 'react'
import type { KeepAwakeView } from '../../../shared/keep-awake'
import { useMainView } from '../useMainView'
import { useOneAtATime } from '../useOneAtATime'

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
  const { busy, run } = useOneAtATime()

  const set = useCallback(
    (on: boolean): void => {
      // The new state arrives as `keepAwake.changed`, which the main process
      // sends for the change before it answers.
      run(() => window.hecaton.request('keepAwake.set', { on }))
    },
    [run]
  )

  return { view, busy, set }
}
