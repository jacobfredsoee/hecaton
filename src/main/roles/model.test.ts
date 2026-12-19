import { describe, expect, it } from 'vitest'
import { chooseEffort, chooseModel, chooseSkills } from './model'

describe('chooseModel', () => {
  it('takes the choice for this agent first, then the project, then the role file', () => {
    const all = { agent: 'haiku', project: 'opus', roleFile: 'sonnet' }
    expect(chooseModel(all)).toBe('haiku')
    expect(chooseModel({ ...all, agent: null })).toBe('opus')
    expect(chooseModel({ ...all, agent: null, project: null })).toBe('sonnet')
  })

  it('gives your Claude Code default when nothing chooses one', () => {
    expect(chooseModel({})).toBeNull()
    expect(chooseModel({ agent: '', project: '  ', roleFile: null })).toBeNull()
  })

  it('skips an empty choice rather than letting it win', () => {
    expect(chooseModel({ agent: ' ', project: 'claude-opus-5-5' })).toBe('claude-opus-5-5')
  })

  // #432: the lead's choice for a role left at Default.
  it("puts the lead's choice above the role file and your default, and the project above it", () => {
    expect(chooseModel({ lead: 'sonnet', roleFile: 'opus' })).toBe('sonnet')
    expect(chooseModel({ lead: 'sonnet' })).toBe('sonnet')
    // A setting made since the choice wins, and so does the choice for this one agent.
    expect(chooseModel({ project: 'opus', lead: 'sonnet' })).toBe('opus')
    expect(chooseModel({ agent: 'haiku', project: 'opus', lead: 'sonnet' })).toBe('haiku')
    expect(chooseModel({ lead: ' ', roleFile: 'opus' })).toBe('opus')
  })
})

describe('chooseEffort', () => {
  it('takes the choice for this agent first, then the project, then the role file', () => {
    const all = { agent: 'low', project: 'high', roleFile: 'max' } as const
    expect(chooseEffort(all)).toBe('low')
    expect(chooseEffort({ ...all, agent: null })).toBe('high')
    expect(chooseEffort({ ...all, agent: null, project: null })).toBe('max')
  })

  it('gives your Claude Code default when nothing chooses one', () => {
    expect(chooseEffort({})).toBeNull()
    expect(chooseEffort({ agent: null, project: undefined, roleFile: null })).toBeNull()
  })

  // #432: in the same order as the model.
  it("puts the lead's choice above the role file and your default, and the project above it", () => {
    expect(chooseEffort({ lead: 'high', roleFile: 'max' })).toBe('high')
    expect(chooseEffort({ lead: 'high' })).toBe('high')
    expect(chooseEffort({ project: 'max', lead: 'high' })).toBe('max')
    expect(chooseEffort({ agent: 'low', project: 'max', lead: 'high' })).toBe('low')
  })
})

describe('chooseSkills (#196)', () => {
  const worker = { name: 'worker', skills: ['grill-me', 'tdd'] }
  const reviewer = { name: 'reviewer', skills: [] }

  it("lists the role's own skills first, then the project's more skills for it", () => {
    expect(chooseSkills(worker, { roleSkills: { worker: ['ui-components-preference'] } })).toEqual([
      'grill-me',
      'tdd',
      'ui-components-preference'
    ])
  })

  it('lists a name in both once, where the role file has it', () => {
    expect(
      chooseSkills(worker, { roleSkills: { worker: ['tdd', 'plugin:review', 'plugin:review'] } })
    ).toEqual(['grill-me', 'tdd', 'plugin:review'])
  })

  it("gives the project's skills to a role with none of its own", () => {
    expect(chooseSkills(reviewer, { roleSkills: { reviewer: ['code-review'] } })).toEqual([
      'code-review'
    ])
  })

  it('gives nothing to a role with neither', () => {
    expect(chooseSkills(reviewer, { roleSkills: {} })).toEqual([])
    expect(chooseSkills(reviewer, {})).toEqual([])
    expect(chooseSkills(reviewer, undefined)).toEqual([])
  })

  it("leaves another role's more skills out", () => {
    const settings = { roleSkills: { worker: ['ui-components-preference'] } }
    expect(chooseSkills(reviewer, settings)).toEqual([])
    expect(chooseSkills(worker, { roleSkills: { reviewer: ['code-review'] } })).toEqual([
      'grill-me',
      'tdd'
    ])
  })

  it('never reads a role named like a prototype property off the prototype', () => {
    expect(chooseSkills({ name: 'constructor', skills: [] }, { roleSkills: {} })).toEqual([])
  })

  it('leaves out a saved name that is not a skill name, so it can never reach a brief', () => {
    expect(
      chooseSkills(reviewer, { roleSkills: { reviewer: ['ok', 'two words', 'x`y', 'a\nb', ''] } })
    ).toEqual(['ok'])
  })
})
