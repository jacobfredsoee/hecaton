import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  revealScroll,
  SCROLLBAR_LINGER_MS,
  scrollThumb,
  wheelScroll,
  type Thumb
} from './tabScroll'

/** The row of project tabs as it scrolls sideways (#485). */
export interface TabScroll {
  /** For the row: the element that scrolls. */
  rowRef: RefObject<HTMLDivElement | null>
  /** Where the row's thin scrollbar draws its thumb, along the strip. Null while every tab fits. */
  thumb: Thumb | null
  /** Set while the row scrolls, and a moment after: the scrollbar shows. */
  scrolling: boolean
  /** For the row's `onScroll`. */
  onScroll(): void
  /** For the row's `onPointerEnter`: the scrollbar is about to show. */
  onPointerEnter(): void
  /** Scrolls the row only as far as needed to show the whole of a tab. */
  reveal(tab: HTMLElement | undefined): void
}

/**
 * Scrolls the row of project tabs as VS Code scrolls its editor tabs (#485):
 * a mouse wheel turned over it scrolls it sideways, and nothing else; a thin
 * scrollbar shows while the pointer is over it, which the stylesheet decides,
 * or while it scrolls; and a tab can be brought into view. The thumb is
 * measured when the scrollbar is about to show, as it is drawn only then.
 */
export function useTabScroll(): TabScroll {
  const rowRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<Thumb | null>(null)
  const [scrolling, setScrolling] = useState(false)
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    // React listens to the wheel passively, so it cannot keep the window from
    // scrolling too: the row listens itself.
    const onWheel = (event: WheelEvent): void => {
      const by = wheelScroll(event.deltaX, event.deltaY)
      if (by === null) return
      event.preventDefault()
      row.scrollLeft += by
    }
    row.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      row.removeEventListener('wheel', onWheel)
      clearTimeout(settle.current)
    }
  }, [])

  const measure = useCallback((): void => {
    const row = rowRef.current
    if (!row) return
    const along = scrollThumb(row)
    // Along the strip: the scrollbar is drawn in it, over the row.
    const next = along ? { left: row.offsetLeft + along.left, width: along.width } : null
    setThumb((current) =>
      current?.left === next?.left && current?.width === next?.width ? current : next
    )
  }, [])

  const onScroll = useCallback((): void => {
    measure()
    setScrolling(true)
    clearTimeout(settle.current)
    settle.current = setTimeout(() => setScrolling(false), SCROLLBAR_LINGER_MS)
  }, [measure])

  const reveal = useCallback((tab: HTMLElement | undefined): void => {
    const row = rowRef.current
    if (!row || !tab) return
    const view = row.getBoundingClientRect()
    const box = tab.getBoundingClientRect()
    // The row's padding is the room for the selected tab's curves (styles.css).
    const margin = Number.parseFloat(getComputedStyle(row).paddingLeft) || 0
    row.scrollLeft = revealScroll(
      row,
      { left: box.left - view.left + row.scrollLeft, width: box.width },
      margin
    )
  }, [])

  return { rowRef, thumb, scrolling, onScroll, onPointerEnter: measure, reveal }
}
