import { describe, expect, it } from 'vitest'
import { AGENT_TYPES, EMBLEM_LINE_WIDTH, EMBLEM_VIEW_BOX, FANNED_ARMS } from './agent-types'
import { CUP, KEEP_AWAKE_EMBLEMS, KEEP_AWAKE_NAME, keepAwakeTooltip } from './keep-awake'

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

describe("the keep-awake toggle's emblem (#141)", () => {
  const { on, off } = KEEP_AWAKE_EMBLEMS

  it('is named Keep awake, on and off', () => {
    expect(KEEP_AWAKE_NAME).toBe('Keep awake')
  })

  it.each([
    ['on', on],
    ['off', off]
  ])("is drawn %s as the chat's emblem is: the same shape, arms and line widths", (_, emblem) => {
    const chat = AGENT_TYPES[0].icon
    expect(emblem.viewBox).toBe(EMBLEM_VIEW_BOX)
    expect(emblem.arms).toBe(FANNED_ARMS)
    expect(emblem.arms).toEqual(chat.arms)
    const widths = new Set(chat.charge.map((shape) => shape.line?.width))
    for (const shape of emblem.charge) {
      expect(shape.d).toMatch(/^M[\d.\s,A-Za-z-]+$/)
      expect(shape.fill ?? shape.line).toBeDefined()
      if (shape.line) expect(widths).toContain(shape.line.width)
    }
  })

  it("is a cup, cream with a gold rim like the chat's bubble, on and off", () => {
    expect(CUP).toMatchObject({ fill: 'cream', line: { paint: 'gold', width: EMBLEM_LINE_WIDTH } })
    expect(on.charge).toContain(CUP)
    expect(off.charge).toContain(CUP)
  })

  it('differs on and off in shape, not only in colour: on adds the coffee and the steam', () => {
    // Off is the empty cup; on is the same cup with more drawn in it.
    expect(on.charge.slice(0, off.charge.length)).toEqual(off.charge)
    const added = on.charge.slice(off.charge.length)
    // The coffee fills the cup's mouth, and the steam is lines, with no fill.
    expect(added).toEqual([
      expect.objectContaining({ fill: 'ink' }),
      expect.objectContaining({ line: expect.objectContaining({ paint: 'cream' }) })
    ])
    expect(added[1]?.fill).toBeUndefined()
  })

  it('is plain data, as the agent types are', () => {
    expect(structuredClone(KEEP_AWAKE_EMBLEMS)).toEqual(KEEP_AWAKE_EMBLEMS)
  })
})
