// Watching a folder for files the app does not write itself. How the file
// system reports a change differs on each system, so it lives here.

import { watch } from 'node:fs'

export interface WatchTiming {
  /** How long after the last change to call `onChange`. */
  debounceMs: number
  /** How often to call `onChange` anyway, in case the file system gives no notice. */
  pollMs: number
}

/**
 * Calls `onChange` a moment after the folder changes, and every `pollMs`
 * whatever happens. A watcher that fails to start, or fails later, leaves the
 * poll to do the work. Returns the function that ends both.
 */
export function watchFolder(dir: string, onChange: () => void, timing: WatchTiming): () => void {
  let pending: ReturnType<typeof setTimeout> | undefined
  const poll = setInterval(onChange, timing.pollMs)
  let watcher: ReturnType<typeof watch> | undefined
  try {
    watcher = watch(dir, () => {
      clearTimeout(pending)
      pending = setTimeout(onChange, timing.debounceMs)
    })
    watcher.on('error', () => {})
  } catch {
    // Polling alone will do.
  }
  return () => {
    clearInterval(poll)
    clearTimeout(pending)
    watcher?.close()
  }
}
