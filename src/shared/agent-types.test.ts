import { describe, expect, it } from 'vitest'
import { AGENT_TYPE_IDS, AGENT_TYPES } from './agent-types'

describe('the agent types of the agent bar (#113)', () => {
  it.each(AGENT_TYPES.map((type) => [type.id, type] as const))(
    '%s has an icon, a name and what it starts',
    (_, type) => {
      expect(type.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
      expect(type.name.trim()).not.toBe('')
      expect(type.description.trim()).not.toBe('')
      expect(type.icon.viewBox).toMatch(/^0 0 \d+ \d+$/)
      expect(type.icon.paths.length).toBeGreaterThan(0)
      for (const path of type.icon.paths) expect(path).toMatch(/^M[\d.\s,A-Za-z-]+$/)
      expect(['chat']).toContain(type.starts.kind)
    }
  )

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
