import { useEffect, useState, type RefObject } from 'react'
import type { IpcResult } from '../../../shared/ipc'
import { useKeptLayout } from './useKeptLayout'

/** The height of the strip under a team agent's terminal (#522): what is chosen, and the room for it. */
export interface StripLayout {
  /** The chosen height, the strip's largest, as the main process keeps it or a change in progress has it. */
  chosen: number
  /** The height the terminal and the strip share. */
  total: number
  /** Whether the strip's handle is being dragged. */
  resizing: boolean
  setResizing(resizing: boolean): void
  /** Shows a new chosen height at once, without keeping it. For a change in progress. */
  show(height: number): void
  /** Shows a new chosen height and has the main process keep it. */
  save(height: number): void
}

/** Has the main process keep the chosen height. */
function keepStripHeight(height: number): Promise<IpcResult<number>> {
  return window.hecaton.request('layout.setStripHeight', { height })
}

/**
 * The chosen height comes from the main process, which keeps it across
 * restarts, as it keeps the pane widths. The window measures the height the
 * terminal and the strip share, `body`.
 */
export function useStripHeight(body: RefObject<HTMLElement | null>): StripLayout {
  const { value: chosen, show, save } = useKeptLayout('stripHeight', keepStripHeight)
  const [total, setTotal] = useState(() => window.innerHeight)
  const [resizing, setResizing] = useState(false)

  useEffect(() => {
    const element = body.current
    if (!element) return
    const measure = (): void => {
      if (element.clientHeight > 0) setTotal(element.clientHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [body])

  return { chosen, total, resizing, setResizing, show, save }
}
