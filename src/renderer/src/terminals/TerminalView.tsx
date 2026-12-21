import { useEffect, useRef, type JSX } from 'react'
import {
  createTerminalInstance,
  getTerminalInstance,
  onTerminalFitsReleased,
  syncScrollbar,
  terminalFitsHeld,
  whenRendererRuns
} from './registry'

interface TerminalViewProps {
  id: string
  visible: boolean
}

/** Shows one terminal. It stays mounted while hidden, so its screen stays current. */
export function TerminalView({ id, visible }: TerminalViewProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const instance = createTerminalInstance(id)
    container.appendChild(instance.element)
    if (!instance.opened) {
      instance.terminal.open(instance.element)
      instance.opened = true
    }
    // Whether the terminal is on screen as xterm sees it. xterm pauses its
    // renderer while the terminal is off screen, and learns that it is back
    // from an intersection observer of its own, which on a busy Mac can be a
    // frame or more after this view's (#500). A fit before that reaches the
    // renderer late: meanwhile xterm's scrollbar works from the old height and
    // can scroll the view (#188). So the view fits only once xterm's renderer
    // runs again.
    let onScreen = false
    // Follow the pane's size. A hidden view has no size and is left alone,
    // and while a side pane is dragged the fit waits for the drag to end.
    const fit = (): void => {
      if (!onScreen || terminalFitsHeld()) return
      if (container.offsetWidth > 0 && container.offsetHeight > 0) instance.fit.fit()
    }
    const resizes = new ResizeObserver(fit)
    resizes.observe(container)
    // On screen again, the terminal fits and its scrollbar syncs, once xterm's
    // renderer runs.
    let stopWaiting = (): void => {}
    const sightings = new IntersectionObserver((entries) => {
      stopWaiting()
      onScreen = false
      if (!(entries.at(-1)?.isIntersecting ?? false)) return
      stopWaiting = whenRendererRuns(instance.terminal, () => {
        onScreen = true
        fit()
        syncScrollbar(instance.terminal)
      })
    })
    sightings.observe(container)
    const stopFollowingHolds = onTerminalFitsReleased(fit)
    return () => {
      resizes.disconnect()
      sightings.disconnect()
      stopWaiting()
      stopFollowingHolds()
      instance.element.remove()
    }
  }, [id])

  // A terminal that is shown takes the keys. It fits once it is on screen, above.
  useEffect(() => {
    const instance = getTerminalInstance(id)
    if (visible && instance?.opened) instance.terminal.focus()
  }, [id, visible])

  return (
    <div ref={containerRef} className="terminal-view" hidden={!visible} data-terminal-id={id} />
  )
}
