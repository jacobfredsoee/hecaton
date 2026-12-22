import { useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import {
  DEFAULT_STRIP_HEIGHT,
  MIN_STRIP_HEIGHT,
  keyStripHeight,
  largestStripHeight,
  maxStripHeight,
  moveStripHeight,
  shownStripHeight
} from '../../../shared/layout'
import { useResizeHandle } from './useResizeHandle'
import type { StripLayout } from './useStripHeight'

interface StripFrameProps {
  layout: StripLayout
  /** The strip itself: the selected team's status. */
  children: ReactNode
}

/**
 * The strip under a team agent's terminal, at most its chosen height (#522):
 * one with more content scrolls inside it. The handle on its top edge chooses
 * that height. Drag it, or focus it and use the arrow keys, Home and End.
 * Double-click sets it back to the default height. The terminals fit once the
 * drag ends, or the key is released.
 */
export function StripFrame({ layout, children }: StripFrameProps): JSX.Element {
  const { chosen, total } = layout
  const frame = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  // The height the strip would have with no limit: its frame, and what is hidden below the fold.
  const [content, setContent] = useState(0)

  useLayoutEffect(() => {
    const [outer, viewport, contents] = [frame.current, scroll.current, inner.current]
    if (!outer || !viewport || !contents) return
    const measure = (): void => {
      const hidden = Math.max(0, contents.offsetHeight - viewport.clientHeight)
      setContent(outer.offsetHeight + hidden)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(contents)
    observer.observe(outer)
    return () => observer.disconnect()
  }, [])

  const shown = shownStripHeight(chosen, total, content)
  const { dragging, handlers } = useResizeHandle<number>(
    {
      chosen,
      shown,
      // The handle is on the top edge: up makes the strip taller.
      move: (start, delta) => moveStripHeight(start - delta, total),
      key: (from, key) => keyStripHeight(from, key, total),
      differ: (a, b) => a !== b,
      show: layout.show,
      save: layout.save,
      setResizing: layout.setResizing
    },
    'y'
  )

  return (
    <div
      ref={frame}
      id="team-status"
      className="strip-frame"
      style={{ maxHeight: largestStripHeight(chosen, total) }}
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize the team status"
        aria-controls="team-status"
        // A strip whose content is shorter than the smallest height is as short as its content.
        aria-valuemin={Math.min(MIN_STRIP_HEIGHT, shown)}
        aria-valuemax={maxStripHeight(total)}
        aria-valuenow={shown}
        tabIndex={0}
        title="Drag to resize. Double-click for the default height."
        className="strip-handle"
        data-dragging={dragging}
        {...handlers}
        onDoubleClick={() => layout.save(DEFAULT_STRIP_HEIGHT)}
      />
      <div ref={scroll} className="strip-scroll">
        <div ref={inner}>{children}</div>
      </div>
    </div>
  )
}
