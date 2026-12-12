import { useEffect, useRef, type JSX } from 'react'
import {
  createTerminalInstance,
  getTerminalInstance,
  onTerminalFitsReleased,
  terminalFitsHeld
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
    // Follow the pane's size. A hidden view has no size and is left alone,
    // and while a side pane is dragged the fit waits for the drag to end.
    const fit = (): void => {
      if (terminalFitsHeld()) return
      if (container.offsetWidth > 0 && container.offsetHeight > 0) instance.fit.fit()
    }
    const observer = new ResizeObserver(fit)
    observer.observe(container)
    const stopFollowingHolds = onTerminalFitsReleased(fit)
    return () => {
      observer.disconnect()
      stopFollowingHolds()
      instance.element.remove()
    }
  }, [id])

  useEffect(() => {
    const instance = getTerminalInstance(id)
    if (visible && instance?.opened) {
      instance.fit.fit()
      instance.terminal.focus()
    }
  }, [id, visible])

  return (
    <div ref={containerRef} className="terminal-view" hidden={!visible} data-terminal-id={id} />
  )
}
