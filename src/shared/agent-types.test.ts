import { describe, expect, it } from 'vitest'
import { AGENT_TYPE_IDS, AGENT_TYPES, agentTypeEmblem, roleChoiceKey } from './agent-types'
import { EMBLEMS } from './emblems'

const TYPES = AGENT_TYPES.map((type) => [type.id, type] as const)

describe('the agent types of the agent bar (#113)', () => {
  it.each(TYPES)('%s has an emblem, a name and what it starts', (_, type) => {
    expect(type.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
    expect(type.name.trim()).not.toBe('')
    expect(type.description.trim()).not.toBe('')
    // Its two sizes are drawn in `emblems.ts`, and tested there.
    expect(Object.keys(EMBLEMS)).toContain(type.emblem)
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

describe("the agent types' emblems (#131, #154, #200)", () => {
  it("draws Generalist's own emblem: a speech bubble, a filled charge with a line in front", () => {
    expect(AGENT_TYPES[0].emblem).toBe('generalist')
    const [bubble, plus] = EMBLEMS[AGENT_TYPES[0].emblem].large.charge
    expect(bubble).toMatchObject({ fill: 'cream', line: { paint: 'gold' } })
    expect(plus).toMatchObject({ line: { paint: 'ink' } })
  })

  it("gives a chat or a talk Generalist's emblem, with its name as the tooltip and no letter", () => {
    expect(agentTypeEmblem('general')).toEqual({
      id: 'generalist',
      letter: null,
      title: 'Generalist'
    })
  })
})

describe("a role's key in the agent bar's kept choices (#201)", () => {
  it("is role:<name>, so no role can take an agent type's key", () => {
    expect(roleChoiceKey('reviewer')).toBe('role:reviewer')
    for (const id of AGENT_TYPE_IDS) expect(roleChoiceKey(id)).not.toBe(id)
  })
})
