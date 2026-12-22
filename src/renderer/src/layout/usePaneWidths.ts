import { useEffect, useState, type RefObject } from 'react'
import type { IpcResult } from '../../../shared/ipc'
import { shownPaneWidths, type PaneWidths } from '../../../shared/layout'
import { useKeptLayout } from './useKeptLayout'

/** The side pane widths (#75): what is chosen, and what fits the window now. */
export interface PaneLayout {
  /** The chosen widths, as the main process keeps them, or as a drag in progress has them. */
  chosen: PaneWidths
  /** The widths the panes are shown at: the chosen ones, narrower while the window is too narrow. */
  shown: PaneWidths
  /** The width of the area the three panes share. */
  total: number
  /** Whether a handle is being dragged. */
  resizing: boolean
  setResizing(resizing: boolean): void
  /** Shows new chosen widths at once, without keeping them. For a drag in progress. */
  show(widths: PaneWidths): void
  /** Shows new chosen widths and has the main process keep them. */
  save(widths: PaneWidths): void
}

/** Has the main process keep the chosen widths. */
function keepPaneWidths(widths: PaneWidths): Promise<IpcResult<PaneWidths>> {
  return window.hecaton.request('layout.setPaneWidths', widths)
}

/**
 * The widths come from the main process, which keeps them across restarts.
 * The window measures the pane area and fits the chosen widths into it.
 */
export function usePaneWidths(area: RefObject<HTMLElement | null>): PaneLayout {
  const { value: chosen, show, save } = useKeptLayout('paneWidths', keepPaneWidths)
  const [total, setTotal] = useState(() => window.innerWidth)
  const [resizing, setResizing] = useState(false)

  useEffect(() => {
    const element = area.current
    if (!element) return
    const measure = (): void => {
      if (element.clientWidth > 0) setTotal(element.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [area])

  return {
    chosen,
    shown: shownPaneWidths(chosen, total),
    total,
    resizing,
    setResizing,
    show,
    save
  }
}
