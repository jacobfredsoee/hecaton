import { describe, expect, it } from 'vitest'
import {
  APPEARANCE_LABELS,
  APPEARANCES,
  SWITCH_POSITIONS,
  appearanceAt,
  appearanceForKey,
  appearanceTooltip,
  switchPosition
} from './appearance'

describe('the appearance switch (#163)', () => {
  it('has Light at the left, System in the middle and Dark at the right', () => {
    expect(SWITCH_POSITIONS).toEqual(['light', 'system', 'dark'])
    expect([...SWITCH_POSITIONS].sort()).toEqual([...APPEARANCES].sort())
    expect(SWITCH_POSITIONS.map(switchPosition)).toEqual([0, 1, 2])
  })

  it('says Light, System or Dark, as View > Appearance does', () => {
    expect(SWITCH_POSITIONS.map((appearance) => APPEARANCE_LABELS[appearance])).toEqual([
      'Light',
      'System',
      'Dark'
    ])
  })

  it.each([
    ['light', 'ArrowRight', 'system'],
    ['system', 'ArrowRight', 'dark'],
    ['dark', 'ArrowRight', 'dark'],
    ['dark', 'ArrowLeft', 'system'],
    ['system', 'ArrowLeft', 'light'],
    ['light', 'ArrowLeft', 'light'],
    ['light', 'ArrowUp', 'system'],
    ['system', 'ArrowDown', 'light'],
    ['dark', 'Home', 'light'],
    ['system', 'Home', 'light'],
    ['light', 'End', 'dark'],
    ['system', 'End', 'dark']
  ] as const)('moves from %s with %s to %s', (from, key, to) => {
    expect(appearanceForKey(from, key)).toBe(to)
  })

  it.each(['Enter', ' ', 'Tab', 'a', 'PageUp'])('does not move with %j', (key) => {
    expect(appearanceForKey('system', key)).toBeNull()
  })

  it.each([
    // A third of 68 px is 22.67 px.
    [0, 'light'],
    [22.6, 'light'],
    [22.7, 'system'],
    [34, 'system'],
    [45.3, 'system'],
    [45.4, 'dark'],
    [67.9, 'dark'],
    // A click on the outline, just outside the inside of the track.
    [-1, 'light'],
    [68, 'dark']
  ] as const)('picks the third a click at %d of 68 px is in: %s', (x, appearance) => {
    expect(appearanceAt(x, 68)).toBe(appearance)
  })

  it('picks System for a track with no width', () => {
    expect(appearanceAt(10, 0)).toBe('system')
  })

  it('names the position in its tooltip', () => {
    expect(appearanceTooltip('light')).toBe('Appearance: Light')
    expect(appearanceTooltip('system')).toBe(
      'Appearance: System\nLight or dark, as the system is set.'
    )
    expect(appearanceTooltip('dark')).toBe('Appearance: Dark')
  })
})
