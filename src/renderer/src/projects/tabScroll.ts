// Scrolling the row of project tabs sideways, as VS Code's editor tabs scroll
// (#485). These are the decisions, kept pure so they are unit tested without a
// window: the row's scroll, a tab's place and a wheel in, where the row
// scrolls to and where its scrollbar's thumb is drawn out.

import type { TabSpan } from './tabDrag'

/** The row of tabs as it scrolls, in pixels: how far it is scrolled, and how wide its visible part and all its tabs are. */
export interface RowScroll {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}

/** The thumb of the row's scrollbar: where it starts along the row's visible part, and how wide it is. */
export interface Thumb {
  left: number
  width: number
}

/** The narrowest the thumb is drawn, so it is still seen with many tabs. */
export const MIN_THUMB_WIDTH = 24

/** How long the scrollbar stays after the row last scrolled, in milliseconds. */
export const SCROLLBAR_LINGER_MS = 1000

/**
 * Where the row scrolls to show the whole of a tab, with `margin` beside it
 * for the selected tab's curves. It scrolls only as far as needed: a tab
 * already in view leaves the row where it is, one hidden on the right ends
 * at the row's right end, one hidden on the left starts at its left end. A
 * tab wider than the row shows its start. `tab.left` is measured along the
 * row's tabs, from the start of the row, not from where it is scrolled to.
 */
export function revealScroll(
  row: Pick<RowScroll, 'scrollLeft' | 'clientWidth'>,
  tab: TabSpan,
  margin: number
): number {
  const start = Math.max(0, tab.left - margin)
  const end = tab.left + tab.width + margin
  if (start < row.scrollLeft) return start
  if (end > row.scrollLeft + row.clientWidth) return Math.min(start, end - row.clientWidth)
  return row.scrollLeft
}

/**
 * The thumb of the row's thin scrollbar: as wide as the part of the tabs in
 * view, but never narrower than `MIN_THUMB_WIDTH`, and as far along as the
 * row is scrolled. Null while every tab fits, when there is nothing to scroll.
 */
export function scrollThumb(row: RowScroll): Thumb | null {
  const hidden = row.scrollWidth - row.clientWidth
  if (hidden <= 0 || row.clientWidth <= 0) return null
  const width = Math.min(
    row.clientWidth,
    Math.max(MIN_THUMB_WIDTH, (row.clientWidth * row.clientWidth) / row.scrollWidth)
  )
  const along = Math.min(Math.max(row.scrollLeft, 0), hidden) / hidden
  return { left: along * (row.clientWidth - width), width }
}

/**
 * How far a wheel turned over the row scrolls it sideways, in pixels. A
 * mouse wheel turned down scrolls it to the right and up to the left, as in
 * VS Code. A trackpad's sideways swipe is left to the row, which scrolls
 * itself: null. Chromium gives a wheel's turn in pixels, also a mouse's.
 */
export function wheelScroll(deltaX: number, deltaY: number): number | null {
  return Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : null
}
