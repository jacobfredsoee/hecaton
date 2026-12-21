// Why `hecaton <folder>` opened nothing (#303), kept outside React. A start
// given a folder that does not exist says so before the project tabs have
// subscribed, as a terminal's first output can come before its xterm (#92):
// subscribing here, as the page's scripts run, keeps that message.

let listener: ((message: string) => void) | null = null
let waiting: string | null = null

window.hecaton.subscribe('projects.openFailed', ({ message }) => {
  if (listener) listener(message)
  else waiting = message
})

/**
 * Calls `next` with each message, the one that came before it first. Returns
 * a function that stops it.
 */
export function onOpenFailed(next: (message: string) => void): () => void {
  listener = next
  if (waiting !== null) {
    const message = waiting
    waiting = null
    next(message)
  }
  return () => {
    if (listener === next) listener = null
  }
}
