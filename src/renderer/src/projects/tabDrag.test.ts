import { describe, expect, it } from 'vitest'
import {
  dragShift,
  dropIndex,
  moveKeyStep,
  startsDrag,
  tabPlaceText,
  tabShifts,
  type TabSpan
} from './tabDrag'

// Four tabs of different widths, side by side from x = 8, as the strip draws
// them: 8-108, 108-188, 188-308 and 308-368.
const TABS: TabSpan[] = [
  { left: 8, width: 100 },
  { left: 108, width: 80 },
  { left: 188, width: 120 },
  { left: 308, width: 60 }
]

describe('startsDrag (#183)', () => {
  it('is a click until the press has moved more than a few pixels along the strip', () => {
    expect(startsDrag(100, 100)).toBe(false)
    expect(startsDrag(100, 104)).toBe(false)
    expect(startsDrag(100, 96)).toBe(false)
    expect(startsDrag(100, 105)).toBe(true)
    expect(startsDrag(100, 95)).toBe(true)
  })
})

describe('dragShift (#183)', () => {
  it('follows the pointer along the strip', () => {
    expect(dragShift(TABS, 1, 150, 150)).toBe(0)
    expect(dragShift(TABS, 1, 150, 190)).toBe(40)
    expect(dragShift(TABS, 1, 150, 120)).toBe(-30)
  })

  it('keeps the tab between the two ends of the strip', () => {
    // The second tab can go 100 to the left and 180 to the right.
    expect(dragShift(TABS, 1, 150, -500)).toBe(-100)
    expect(dragShift(TABS, 1, 150, 5000)).toBe(180)
    // The first cannot go left, the last cannot go right.
    expect(dragShift(TABS, 0, 50, 10)).toBe(0)
    expect(dragShift(TABS, 3, 330, 400)).toBe(0)
  })
})

describe('dropIndex (#183)', () => {
  it('lands back in place when let go where it started, or after a short way', () => {
    for (const [from, tab] of TABS.entries()) {
      const middle = tab.left + tab.width / 2
      expect(dropIndex(TABS, from, middle, middle), `tab ${from}`).toBe(from)
    }
    expect(dropIndex(TABS, 1, 150, 170)).toBe(1)
    expect(dropIndex(TABS, 1, 150, 130)).toBe(1)
  })

  it('puts the last tab first when dragged to the front, and the first last when dragged to the end', () => {
    expect(dropIndex(TABS, 3, 330, 0)).toBe(0)
    expect(dropIndex(TABS, 3, 330, -1000)).toBe(0)
    // The first tab is wider than the last, and still takes the end place.
    expect(dropIndex(TABS, 0, 50, 400)).toBe(3)
    expect(dropIndex(TABS, 0, 50, 5000)).toBe(3)
  })

  it('passes a neighbour once it is over half of it, either way', () => {
    // Right, over the third tab, 120 wide: past 60.
    expect(dropIndex(TABS, 1, 150, 150 + 59)).toBe(1)
    expect(dropIndex(TABS, 1, 150, 150 + 61)).toBe(2)
    // Left, over the first tab, 100 wide: past 50.
    expect(dropIndex(TABS, 1, 150, 150 - 49)).toBe(1)
    expect(dropIndex(TABS, 1, 150, 150 - 51)).toBe(0)
  })

  it('goes over several tabs in one drag', () => {
    // The first tab, 100 wide, over the second and third: its left at 208 is the third place.
    expect(dropIndex(TABS, 0, 50, 250)).toBe(2)
    // The last, back over the third and second: its left at 108 is the second place.
    expect(dropIndex(TABS, 3, 330, 130)).toBe(1)
  })

  it('stays put with a single tab', () => {
    const one = [{ left: 8, width: 100 }]
    expect(dropIndex(one, 0, 50, -200)).toBe(0)
    expect(dropIndex(one, 0, 50, 900)).toBe(0)
  })
})

describe('tabShifts (#183)', () => {
  it('moves nothing until the dragged tab passes a neighbour, except the tab itself', () => {
    expect(tabShifts(TABS, 1, 150, 150)).toEqual([0, 0, 0, 0])
    expect(tabShifts(TABS, 1, 150, 180)).toEqual([0, 30, 0, 0])
  })

  it('slides the tabs it passes aside by its width, to the left when it goes right', () => {
    expect(tabShifts(TABS, 0, 50, 5000)).toEqual([260, -100, -100, -100])
    expect(tabShifts(TABS, 1, 150, 211)).toEqual([0, 61, -80, 0])
  })

  it('and to the right when it goes left', () => {
    expect(tabShifts(TABS, 3, 330, 0)).toEqual([60, 60, 60, -300])
    expect(tabShifts(TABS, 2, 250, 140)).toEqual([0, 120, -110, 0])
  })
})

describe('moveKeyStep (#183)', () => {
  const key = (key: string, mods: Partial<Record<'alt' | 'shift' | 'ctrl' | 'meta', boolean>>) => ({
    key,
    altKey: mods.alt ?? false,
    shiftKey: mods.shift ?? false,
    ctrlKey: mods.ctrl ?? false,
    metaKey: mods.meta ?? false
  })

  it('moves one place with Option+Shift+Left and Option+Shift+Right', () => {
    expect(moveKeyStep(key('ArrowLeft', { alt: true, shift: true }))).toBe(-1)
    expect(moveKeyStep(key('ArrowRight', { alt: true, shift: true }))).toBe(1)
  })

  it('leaves every other key alone', () => {
    expect(moveKeyStep(key('ArrowLeft', {}))).toBeNull()
    expect(moveKeyStep(key('ArrowLeft', { alt: true }))).toBeNull()
    expect(moveKeyStep(key('ArrowRight', { shift: true }))).toBeNull()
    expect(moveKeyStep(key('ArrowRight', { alt: true, shift: true, meta: true }))).toBeNull()
    expect(moveKeyStep(key('ArrowLeft', { alt: true, shift: true, ctrl: true }))).toBeNull()
    expect(moveKeyStep(key('ArrowUp', { alt: true, shift: true }))).toBeNull()
    expect(moveKeyStep(key('Enter', { alt: true, shift: true }))).toBeNull()
  })
})

describe('tabPlaceText (#183)', () => {
  it('says the name and the new place, counted from 1', () => {
    expect(tabPlaceText('hecaton', 2, 7)).toBe('hecaton, 3 of 7')
    expect(tabPlaceText('memini', 0, 1)).toBe('memini, 1 of 1')
  })
})
