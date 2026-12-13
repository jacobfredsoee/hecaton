// Moving a project tab along the strip (#183), by pointer or by keys. These
// are the decisions, kept pure so they are unit tested without a window: tab
// positions and the pointer's x in, where each tab is drawn and where the
// dragged one lands out. The order itself is kept by the main process.

/** A tab's place on the strip, measured when the drag starts, before anything moves. */
export interface TabSpan {
  left: number
  width: number
}

/** How far, in pixels along the strip, a press may move and still be a click. */
export const DRAG_THRESHOLD = 4

/** Whether a press has moved far enough along the strip to be a drag. Up and down do not count. */
export function startsDrag(startX: number, x: number): boolean {
  return Math.abs(x - startX) > DRAG_THRESHOLD
}

/**
 * How far the dragged tab is drawn from its place: the way the pointer went
 * along the strip since the press, kept between the first tab's left edge and
 * the last tab's right edge.
 */
export function dragShift(
  tabs: readonly TabSpan[],
  from: number,
  startX: number,
  x: number
): number {
  const tab = tabs[from]
  const first = tabs[0]
  const last = tabs.at(-1)
  if (!tab || !first || !last) return 0
  const min = first.left - tab.left
  const max = last.left + last.width - (tab.left + tab.width)
  return Math.min(max, Math.max(min, x - startX))
}

/**
 * The place, counted from 0, where the dragged tab lands if let go at `x`:
 * the place, with the other tabs closed up around it, nearest to where it is
 * drawn. So it passes a neighbour once it is over half of it, and at either
 * end of the strip it takes the end place, however wide the tabs are. Let go
 * where it started, it lands back in place.
 */
export function dropIndex(
  tabs: readonly TabSpan[],
  from: number,
  startX: number,
  x: number
): number {
  const tab = tabs[from]
  const first = tabs[0]
  if (!tab || !first) return from
  const left = tab.left + dragShift(tabs, from, startX, x)
  const others = tabs.filter((_, i) => i !== from)
  let best = 0
  let slot = first.left
  let nearest = Math.abs(left - slot)
  others.forEach((other, i) => {
    slot += other.width
    const distance = Math.abs(left - slot)
    if (distance < nearest) {
      nearest = distance
      best = i + 1
    }
  })
  return best
}

/**
 * Where each tab is drawn while one is dragged, as a shift along the strip
 * from its place. The dragged tab follows the pointer; the tabs between its
 * place and where it would land slide aside by its width to make room.
 */
export function tabShifts(
  tabs: readonly TabSpan[],
  from: number,
  startX: number,
  x: number
): number[] {
  const to = dropIndex(tabs, from, startX, x)
  const width = tabs[from]?.width ?? 0
  return tabs.map((_, i) => {
    if (i === from) return dragShift(tabs, from, startX, x)
    if (from < i && i <= to) return -width
    if (to <= i && i < from) return width
    return 0
  })
}

/** What the keyboard decision needs of a key event. A DOM `KeyboardEvent` has it all. */
export interface MoveKeyFacts {
  key: string
  altKey: boolean
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

/**
 * Option+Shift+Left and Option+Shift+Right (Alt+Shift on Windows) move the
 * focused tab one place: -1 or 1. Any other key is null.
 */
export function moveKeyStep(event: MoveKeyFacts): -1 | 1 | null {
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return null
  if (event.key === 'ArrowLeft') return -1
  if (event.key === 'ArrowRight') return 1
  return null
}

/** What a screen reader hears after a tab moved: its name and its new place, "hecaton, 3 of 7". */
export function tabPlaceText(name: string, index: number, count: number): string {
  return `${name}, ${index + 1} of ${count}`
}
