import { describe, expect, it } from 'vitest'
import { MIN_THUMB_WIDTH, revealScroll, scrollThumb, wheelScroll } from './tabScroll'

// A row 300 wide, with room of 8 for the selected tab's curves, scrolled 200
// along: it shows 200-500 of its tabs.
const ROW = { scrollLeft: 200, clientWidth: 300 }
const MARGIN = 8

describe('revealScroll (#485)', () => {
  it('leaves the row where it is when the whole tab and its curves are in view', () => {
    expect(revealScroll(ROW, { left: 208, width: 100 }, MARGIN)).toBe(200)
    expect(revealScroll(ROW, { left: 392, width: 100 }, MARGIN)).toBe(200)
  })

  it('scrolls only as far as needed: a tab hidden on the right ends at the right end', () => {
    // Partly hidden: 450-550, with its curve to 558.
    expect(revealScroll(ROW, { left: 450, width: 100 }, MARGIN)).toBe(258)
    // Wholly hidden.
    expect(revealScroll(ROW, { left: 900, width: 100 }, MARGIN)).toBe(708)
    // Only its curve is hidden.
    expect(revealScroll(ROW, { left: 396, width: 100 }, MARGIN)).toBe(204)
  })

  it('scrolls only as far as needed: a tab hidden on the left starts at the left end', () => {
    expect(revealScroll(ROW, { left: 150, width: 100 }, MARGIN)).toBe(142)
    expect(revealScroll(ROW, { left: 20, width: 100 }, MARGIN)).toBe(12)
    // The first tab, after the row's own room for its curve, goes back to the start.
    expect(revealScroll(ROW, { left: 8, width: 100 }, MARGIN)).toBe(0)
  })

  it('shows the start of a tab wider than the row', () => {
    expect(revealScroll(ROW, { left: 600, width: 400 }, MARGIN)).toBe(592)
    expect(revealScroll(ROW, { left: 100, width: 400 }, MARGIN)).toBe(92)
  })
})

describe('scrollThumb (#485)', () => {
  it('has no thumb while every tab fits', () => {
    expect(scrollThumb({ scrollLeft: 0, clientWidth: 300, scrollWidth: 300 })).toBeNull()
    expect(scrollThumb({ scrollLeft: 0, clientWidth: 300, scrollWidth: 200 })).toBeNull()
  })

  it('is as wide as the part of the tabs in view, and as far along as the row is scrolled', () => {
    // A third of the tabs in view: a thumb a third of the row wide.
    expect(scrollThumb({ scrollLeft: 0, clientWidth: 300, scrollWidth: 900 })).toEqual({
      left: 0,
      width: 100
    })
    expect(scrollThumb({ scrollLeft: 300, clientWidth: 300, scrollWidth: 900 })).toEqual({
      left: 100,
      width: 100
    })
    // Scrolled to the end, it ends at the row's right end.
    expect(scrollThumb({ scrollLeft: 600, clientWidth: 300, scrollWidth: 900 })).toEqual({
      left: 200,
      width: 100
    })
  })

  it('is never narrower than its smallest width, and still runs from end to end', () => {
    const many = { clientWidth: 300, scrollWidth: 30_000 }
    expect(scrollThumb({ ...many, scrollLeft: 0 })).toEqual({ left: 0, width: MIN_THUMB_WIDTH })
    expect(scrollThumb({ ...many, scrollLeft: 29_700 })).toEqual({
      left: 300 - MIN_THUMB_WIDTH,
      width: MIN_THUMB_WIDTH
    })
  })

  it('stays inside the row when the row is scrolled past either end, as it is while it bounces', () => {
    const row = { clientWidth: 300, scrollWidth: 900 }
    expect(scrollThumb({ ...row, scrollLeft: -40 })).toEqual({ left: 0, width: 100 })
    expect(scrollThumb({ ...row, scrollLeft: 640 })).toEqual({ left: 200, width: 100 })
  })
})

describe('wheelScroll (#485)', () => {
  it('scrolls the row sideways when a wheel is turned down or up', () => {
    expect(wheelScroll(0, 120)).toBe(120)
    expect(wheelScroll(0, -120)).toBe(-120)
    // Mostly down, a little sideways.
    expect(wheelScroll(5, 40)).toBe(40)
  })

  it('leaves a sideways swipe to the row', () => {
    expect(wheelScroll(80, 0)).toBeNull()
    expect(wheelScroll(-40, 10)).toBeNull()
    expect(wheelScroll(0, 0)).toBeNull()
  })
})
