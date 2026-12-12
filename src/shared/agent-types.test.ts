import { describe, expect, it } from 'vitest'
import {
  AGENT_TYPE_IDS,
  AGENT_TYPES,
  EMBLEM_ARM_WIDTH,
  EMBLEM_HAND_RADIUS,
  EMBLEM_VIEW_BOX,
  FANNED_ARMS
} from './agent-types'

const TYPES = AGENT_TYPES.map((type) => [type.id, type] as const)

describe('the agent types of the agent bar (#113)', () => {
  it.each(TYPES)('%s has an icon, a name and what it starts', (_, type) => {
    expect(type.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
    expect(type.name.trim()).not.toBe('')
    expect(type.description.trim()).not.toBe('')
    expect(type.icon.viewBox).toMatch(/^0 0 \d+ \d+$/)
    expect(type.icon.charge.length).toBeGreaterThan(0)
    for (const shape of type.icon.charge) {
      expect(shape.d).toMatch(/^M[\d.\s,A-Za-z-]+$/)
      // Something of it is drawn.
      expect(shape.fill ?? shape.line).toBeDefined()
      if (shape.line) expect(shape.line.width).toBeGreaterThan(0)
    }
    expect(['chat']).toContain(type.starts.kind)
  })

  it('has unique ids and names', () => {
    expect(new Set(AGENT_TYPE_IDS).size).toBe(AGENT_TYPES.length)
    expect(new Set(AGENT_TYPES.map((type) => type.name)).size).toBe(AGENT_TYPES.length)
  })

  it('starts with general purpose: a chat, named so it matches the "Chat N" it adds', () => {
    expect(AGENT_TYPES[0]).toMatchObject({
      id: 'general',
      name: 'New chat',
      description: 'General purpose, no role.',
      starts: { kind: 'chat' }
    })
  })

  it('is plain data: no functions or components, so a copy is the same', () => {
    expect(structuredClone(AGENT_TYPES)).toEqual(AGENT_TYPES)
  })
})

describe("the agent types' emblems, in the app icon's style (#131)", () => {
  it.each(TYPES)(
    '%s is drawn as the others are: the same shape, with the arms of the app icon',
    (_, type) => {
      expect(type.icon.viewBox).toBe(EMBLEM_VIEW_BOX)
      expect(type.icon.arms.length).toBeGreaterThan(0)
    }
  )

  it.each(TYPES)(
    '%s has every hand inside its drawing, not cut by the edge of the button',
    (_, type) => {
      const [, , width = 0, height = 0] = type.icon.viewBox.split(' ').map(Number)
      for (const { from, hand } of type.icon.arms) {
        for (const [x, y] of [from, hand]) {
          expect(x).toBeGreaterThanOrEqual(EMBLEM_HAND_RADIUS)
          expect(x).toBeLessThanOrEqual(width - EMBLEM_HAND_RADIUS)
          expect(y).toBeGreaterThanOrEqual(EMBLEM_HAND_RADIUS)
          expect(y).toBeLessThanOrEqual(height - EMBLEM_HAND_RADIUS)
        }
      }
    }
  )

  it('has hands bigger than the arms are wide, as in the app icon', () => {
    expect(EMBLEM_HAND_RADIUS * 2).toBeGreaterThan(EMBLEM_ARM_WIDTH)
  })

  it('fans the arms out to both sides alike, as the app icon does', () => {
    const [, , width = 0] = EMBLEM_VIEW_BOX.split(' ').map(Number)
    const hands = FANNED_ARMS.map(({ hand }) => `${hand[0].toFixed(1)} ${hand[1].toFixed(1)}`)
    const mirrored = FANNED_ARMS.map(
      ({ hand }) => `${(width - hand[0]).toFixed(1)} ${hand[1].toFixed(1)}`
    )
    expect(new Set(mirrored)).toEqual(new Set(hands))
  })

  it('starts general purpose with a speech bubble: a filled charge with a line in front', () => {
    const [bubble, plus] = AGENT_TYPES[0].icon.charge
    expect(bubble).toMatchObject({ fill: 'cream', line: { paint: 'gold' } })
    expect(plus).toMatchObject({ line: { paint: 'ink' } })
  })
})
