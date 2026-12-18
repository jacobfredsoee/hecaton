import { useCallback, useRef, useState } from 'react'

export interface OneAtATime {
  /** True while the task given to `run` runs. */
  busy: boolean
  /**
   * Runs the task unless one runs already, and says whether it did. Busy is
   * set at once, before the window draws again, so a double click asks the
   * main process once: the second click comes before React draws `busy`.
   */
  run(task: () => Promise<unknown>): boolean
}

/** The guard against a double click, for an action that asks the main process (#394). */
export function useOneAtATime(): OneAtATime {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  const run = useCallback((task: () => Promise<unknown>): boolean => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    void (async () => task())().finally(() => {
      running.current = false
      setBusy(false)
    })
    return true
  }, [])

  return { busy, run }
}
