import { describe, expect, it } from 'vitest'
import { AGENT_TYPES, EMBLEM_VIEW_BOX, type Emblem } from './agent-types'
import {
  KEEP_AWAKE_CUP_PAINT,
  KEEP_AWAKE_EMBLEMS,
  KEEP_AWAKE_NAMES,
  STEAM,
  keepAwakeTooltip
} from './keep-awake'

describe('keepAwakeTooltip', () => {
  it('says whether it is on, and that closing the lid still sleeps', () => {
    expect(keepAwakeTooltip({ supported: true, on: true, problem: null })).toBe(
      'Keep this Mac awake: on\nClosing the lid still puts it to sleep.'
    )
    expect(keepAwakeTooltip({ supported: true, on: false, problem: null })).toBe(
      'Keep this Mac awake: off\nClosing the lid still puts it to sleep.'
    )
  })

  it('adds what went wrong', () => {
    expect(
      keepAwakeTooltip({ supported: true, on: false, problem: 'Turned off: caffeinate ended.' })
    ).toBe(
      'Keep this Mac awake: off\nClosing the lid still puts it to sleep.\nTurned off: caffeinate ended.'
    )
  })
})

describe("the keep-awake toggle's emblem (#141, #154)", () => {
  const { on, off } = KEEP_AWAKE_EMBLEMS

  /** The paints the cup's parts are filled with, leaving out the purple drawn on them. */
  const cupPaints = (emblem: Emblem): Set<string> =>
    new Set(
      emblem.charge.flatMap((shape) => (shape.fill && shape.fill !== 'ink' ? [shape.fill] : []))
    )

  it('is named Keeping awake when on and Keep awake when off (#172)', () => {
    expect(KEEP_AWAKE_NAMES).toEqual({ on: 'Keeping awake', off: 'Keep awake' })
  })

  it.each([
    ['on', on],
    ['off', off]
  ])(
    "is drawn %s as Generalist's emblem is: one picture in the same square, with no arms, and the same line widths",
    (_, emblem) => {
      const generalist = AGENT_TYPES[0].icon
      expect(emblem.viewBox).toBe(EMBLEM_VIEW_BOX)
      expect(emblem.viewBox).toBe(generalist.viewBox)
      expect(Object.keys(emblem).sort()).toEqual(['charge', 'viewBox'])
      const widths = new Set(generalist.charge.map((shape) => shape.line?.width))
      for (const shape of emblem.charge) {
        expect(shape.d).toMatch(/^M[\d.\s,A-Za-z-]+$/)
        expect(shape.fill ?? shape.line).toBeDefined()
        if (shape.line) expect(widths).toContain(shape.line.width)
      }
    }
  )

  it('is a grey cup when off and a gold one when on', () => {
    expect(KEEP_AWAKE_CUP_PAINT).toEqual({ off: 'grey', on: 'gold' })
    expect(cupPaints(off)).toEqual(new Set(['grey']))
    expect(cupPaints(on)).toEqual(new Set(['gold']))
  })

  it('differs on and off in shape, not only in colour: on adds the coffee and the steam', () => {
    // On is the same cup, in gold, with more drawn in it.
    expect(on.charge.slice(0, off.charge.length).map((shape) => shape.d)).toEqual(
      off.charge.map((shape) => shape.d)
    )
    const added = on.charge.slice(off.charge.length)
    // The coffee fills the cup's mouth, and the steam is lines, with no fill.
    expect(added).toEqual([expect.objectContaining({ fill: 'ink' }), STEAM])
    expect(STEAM).toMatchObject({ line: { paint: 'cream' } })
    expect(STEAM.fill).toBeUndefined()
    expect(off.charge).not.toContain(STEAM)
  })

  it('is plain data, as the agent types are', () => {
    expect(structuredClone(KEEP_AWAKE_EMBLEMS)).toEqual(KEEP_AWAKE_EMBLEMS)
  })
})
