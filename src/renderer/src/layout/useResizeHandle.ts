import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { holdTerminalFits } from '../terminals/registry'

/**
 * What a handle resizes (docs/wiki/terminal-pane.md): the side panes' widths
 * (#75) or the strip's height (#522). `T` is what a change keeps.
 */
export interface Resizable<T> {
  /** What is chosen now, to go back to if a change ends where it started. */
  chosen: T
  /** What is shown now, which a change starts from. */
  shown: T
  /**
   * What a drag that began at `start` gives once the pointer has moved
   * `delta` pixels along the handle's axis: right or down is positive.
   */
  move(start: T, delta: number): T
  /** What a key gives, or null for a key the handle does not use. */
  key(from: T, key: { key: string; shiftKey: boolean }): T | null
  /** Whether two values differ in what the handle moves. */
  differ(a: T, b: T): boolean
  /** Shows a value at once, without keeping it. For a change in progress. */
  show(value: T): void
  /** Shows a value and has the main process keep it. */
  save(value: T): void
  setResizing(resizing: boolean): void
}

/** A change in progress, by pointer or by keys. */
interface Change<T> {
  /** What was chosen before it, to go back to if it ends where it started. */
  chosen: T
  /** What was shown when it started. */
  start: T
  value: T
  /** Whether it showed a value, which then stands in for what was chosen until it ends. */
  showed: boolean
  /** Lets the terminals fit again. */
  release(): void
}

/** The event handlers a handle needs, to spread on its element. */
export interface ResizeHandlers {
  onMouseDown(event: { preventDefault(): void }): void
  onPointerDown(event: PointerEvent<HTMLElement>): void
  onPointerMove(event: PointerEvent<HTMLElement>): void
  onPointerUp(): void
  onPointerCancel(): void
  onLostPointerCapture(): void
  onKeyDown(event: KeyboardEvent<HTMLElement>): void
  onKeyUp(): void
  onBlur(): void
}

/**
 * Drags and keys for a handle (#75, #522): it follows the pointer along its
 * axis, `x` for a handle between columns and `y` for one between rows, or
 * the keys while it has the focus. The terminals fit once the drag ends, or
 * the key is released, so a program gets one resize per change.
 */
export function useResizeHandle<T>(
  resizable: Resizable<T>,
  axis: 'x' | 'y'
): { dragging: boolean; handlers: ResizeHandlers } {
  const [dragging, setDragging] = useState(false)
  const drag = useRef<(Change<T> & { pointerId: number; from: number }) | null>(null)
  const keys = useRef<Change<T> | null>(null)

  const begin = (): Change<T> => ({
    chosen: resizable.chosen,
    start: resizable.shown,
    value: resizable.shown,
    showed: false,
    release: holdTerminalFits()
  })

  const finish = (change: Change<T> | null): void => {
    if (!change) return
    const moved = resizable.differ(change.value, change.start)
    // The final value is on screen before the terminals fit to it.
    if (moved) flushSync(() => resizable.show(change.value))
    // Back to where it started, or never moved: what was chosen stays as it was,
    // also when the value is a number that a key gave as it was (#522).
    else if (change.showed) flushSync(() => resizable.show(change.chosen))
    change.release()
    if (moved) resizable.save(change.value)
  }

  const position = (event: PointerEvent<HTMLElement>): number =>
    axis === 'x' ? event.clientX : event.clientY

  const endDrag = (): void => {
    const current = drag.current
    if (!current) return
    drag.current = null
    setDragging(false)
    resizable.setResizing(false)
    finish(current)
  }

  const endKeys = (): void => {
    const current = keys.current
    keys.current = null
    finish(current)
  }

  const handlers: ResizeHandlers = {
    // No text selection, and the focus stays where it was, such as in the terminal.
    onMouseDown: (event) => event.preventDefault(),
    onPointerDown: (event) => {
      if (event.button !== 0 || drag.current) return
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { ...begin(), pointerId: event.pointerId, from: position(event) }
      setDragging(true)
      resizable.setResizing(true)
    },
    onPointerMove: (event) => {
      const current = drag.current
      if (!current || event.pointerId !== current.pointerId) return
      const value = resizable.move(current.start, position(event) - current.from)
      if (!resizable.differ(value, current.value)) return
      current.value = value
      current.showed = true
      resizable.show(value)
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
    onKeyDown: (event) => {
      const value = resizable.key(keys.current?.value ?? resizable.shown, event)
      if (value === null) return
      event.preventDefault()
      keys.current ??= begin()
      keys.current.value = value
      keys.current.showed = true
      resizable.show(value)
    },
    onKeyUp: endKeys,
    onBlur: endKeys
  }

  return { dragging, handlers }
}
