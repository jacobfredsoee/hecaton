import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { DEFAULT_PANE_WIDTHS, shownPaneWidths, type PaneWidths } from '../../../shared/layout'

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

/**
 * The widths come from the main process, which keeps them across restarts.
 * The window measures the pane area and fits the chosen widths into it.
 */
export function usePaneWidths(area: RefObject<HTMLElement | null>): PaneLayout {
  const [chosen, setChosen] = useState<PaneWidths>(DEFAULT_PANE_WIDTHS)
  const [total, setTotal] = useState(() => window.innerWidth)
  const [resizing, setResizing] = useState(false)
  // A change made before the stored widths arrive wins over them.
  const changed = useRef(false)

  useEffect(() => {
    let current = true
    void window.hecaton.request('layout.get').then((result) => {
      if (current && result.ok && !changed.current) setChosen(result.value.paneWidths)
    })
    return () => {
      current = false
    }
  }, [])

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

  const show = useCallback((widths: PaneWidths) => {
    changed.current = true
    setChosen(widths)
  }, [])

  const save = useCallback(
    (widths: PaneWidths) => {
      show(widths)
      void window.hecaton.request('layout.setPaneWidths', widths).then((result) => {
        if (!result.ok) console.error(`Keeping the pane widths failed: ${result.error.message}`)
      })
    },
    [show]
  )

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
