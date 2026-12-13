import { describe, expect, it } from 'vitest'
import { AGENT_TYPE_IDS, AGENT_TYPES, EMBLEM_VIEW_BOX } from './agent-types'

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

  it('starts with Generalist: a chat with no role, under the id its choices are kept by', () => {
    expect(AGENT_TYPES[0]).toMatchObject({
      id: 'general',
      name: 'Generalist',
      description: 'Starts a chat with no role.',
      starts: { kind: 'chat' }
    })
  })

  it('is plain data: no functions or components, so a copy is the same', () => {
    expect(structuredClone(AGENT_TYPES)).toEqual(AGENT_TYPES)
  })
})

describe("the agent types' emblems, in the app icon's style (#131, #154)", () => {
  it('draws every emblem in a square', () => {
    const [x, y, width, height] = EMBLEM_VIEW_BOX.split(' ').map(Number)
    expect([x, y]).toEqual([0, 0])
    expect(width).toBe(height)
  })

  it.each(TYPES)(
    '%s is drawn as the others are: one picture in the square, with no arms',
    (_, type) => {
      expect(type.icon.viewBox).toBe(EMBLEM_VIEW_BOX)
      expect(Object.keys(type.icon).sort()).toEqual(['charge', 'viewBox'])
    }
  )

  it('starts Generalist with a speech bubble: a filled charge with a line in front', () => {
    const [bubble, plus] = AGENT_TYPES[0].icon.charge
    expect(bubble).toMatchObject({ fill: 'cream', line: { paint: 'gold' } })
    expect(plus).toMatchObject({ line: { paint: 'ink' } })
  })
})
