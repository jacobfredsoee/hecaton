import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { DEFAULT_STRIP_HEIGHT } from '../../../shared/layout'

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

/**
 * The chosen height comes from the main process, which keeps it across
 * restarts, as it keeps the pane widths. The window measures the height the
 * terminal and the strip share, `body`.
 */
export function useStripHeight(body: RefObject<HTMLElement | null>): StripLayout {
  const [chosen, setChosen] = useState(DEFAULT_STRIP_HEIGHT)
  const [total, setTotal] = useState(() => window.innerHeight)
  const [resizing, setResizing] = useState(false)
  // A change made before the stored height arrives wins over it.
  const changed = useRef(false)

  useEffect(() => {
    let current = true
    void window.hecaton.request('layout.get').then((result) => {
      if (current && result.ok && !changed.current) setChosen(result.value.stripHeight)
    })
    return () => {
      current = false
    }
  }, [])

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

  const show = useCallback((height: number) => {
    changed.current = true
    setChosen(height)
  }, [])

  const save = useCallback(
    (height: number) => {
      show(height)
      void window.hecaton.request('layout.setStripHeight', { height }).then((result) => {
        if (!result.ok) console.error(`Keeping the strip height failed: ${result.error.message}`)
      })
    },
    [show]
  )

  return { chosen, total, resizing, setResizing, show, save }
}
