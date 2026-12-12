import { useRef, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import {
  MIN_PANE_WIDTHS,
  keyPaneWidths,
  maxPaneWidth,
  movePaneWidth,
  resetPaneWidth,
  type PaneWidths,
  type SidePane
} from '../../../shared/layout'
import { holdTerminalFits } from '../terminals/registry'
import type { PaneLayout } from './usePaneWidths'

const LABELS: Record<SidePane, string> = {
  agents: 'Resize the agents pane',
  issues: 'Resize the issue list'
}

/** A change of width in progress, by pointer or by keys. */
interface Change {
  /** The chosen widths before it, to go back to if the pane ends where it started. */
  chosen: PaneWidths
  /** The shown widths when it started. */
  start: PaneWidths
  widths: PaneWidths
  /** Lets the terminals fit again. */
  release(): void
}

interface PaneHandleProps {
  pane: SidePane
  layout: PaneLayout
  /** The id of the pane it resizes. */
  controls: string
}

/**
 * The handle on a side pane's inner edge (#75). Drag it, or focus it and use
 * the arrow keys, Home and End. Double-click sets the pane back to its default
 * width. The terminals fit once the drag ends, or the key is released.
 */
export function PaneHandle({ pane, layout, controls }: PaneHandleProps): JSX.Element {
  const { shown, total } = layout
  const [dragging, setDragging] = useState(false)
  const drag = useRef<(Change & { pointerId: number; startX: number }) | null>(null)
  const keys = useRef<Change | null>(null)

  const begin = (): Change => ({
    chosen: layout.chosen,
    start: shown,
    widths: shown,
    release: holdTerminalFits()
  })

  const finish = (change: Change | null): void => {
    if (!change) return
    const moved = change.widths[pane] !== change.start[pane]
    // The final widths are on screen before the terminals fit to them.
    if (moved) flushSync(() => layout.show({ ...change.widths }))
    // Moved and back to where it started: the chosen widths stay as they were.
    else if (change.widths !== change.start) flushSync(() => layout.show(change.chosen))
    change.release()
    if (moved) layout.save(change.widths)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { ...begin(), pointerId: event.pointerId, startX: event.clientX }
    setDragging(true)
    layout.setResizing(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    const moved = event.clientX - current.startX
    // The agents pane grows to the right, the issue list to the left.
    const wanted = current.start[pane] + (pane === 'agents' ? moved : -moved)
    const widths = movePaneWidth(current.start, pane, wanted, total)
    if (widths[pane] === current.widths[pane]) return
    current.widths = widths
    layout.show(widths)
  }

  const endDrag = (): void => {
    const current = drag.current
    if (!current) return
    drag.current = null
    setDragging(false)
    layout.setResizing(false)
    finish(current)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const widths = keyPaneWidths(keys.current?.widths ?? shown, pane, event, total)
    if (!widths) return
    event.preventDefault()
    keys.current ??= begin()
    keys.current.widths = widths
    layout.show(widths)
  }

  const endKeys = (): void => {
    const current = keys.current
    keys.current = null
    finish(current)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={LABELS[pane]}
      aria-controls={controls}
      aria-valuemin={MIN_PANE_WIDTHS[pane]}
      aria-valuemax={maxPaneWidth(shown, pane, total)}
      aria-valuenow={shown[pane]}
      tabIndex={0}
      title="Drag to resize. Double-click for the default width."
      className="pane-handle"
      data-pane={pane}
      data-dragging={dragging}
      style={pane === 'agents' ? { left: shown.agents } : { right: shown.issues }}
      // No text selection, and the focus stays where it was, such as in the terminal.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => layout.save(resetPaneWidth(layout.chosen, pane))}
      onKeyDown={onKeyDown}
      onKeyUp={endKeys}
      onBlur={endKeys}
    />
  )
}
