import { describe, expect, it } from 'vitest'
import type { RoleFacts } from '../roles/format'
import { defaultAssignment, newTeamApprovers, startingRoles } from './assignment'

function role(name: string, facts: Partial<RoleFacts> = {}): RoleFacts {
  return {
    name,
    title: name,
    description: name,
    step: null,
    editsFiles: false,
    approvalCounts: false,
    model: null,
    effort: null,
    skills: [],
    ...facts
  }
}

const roles = [
  role('reviewer', { step: 'review', approvalCounts: true }),
  role('worker', { step: 'build', editsFiles: true }),
  role('planner')
]

describe('defaultAssignment', () => {
  it('takes the role at build, then the roles at review, on the default model', () => {
    expect(
      defaultAssignment({ roles, firstPairUsesMainCheckout: false, mainCheckoutInUse: false })
    ).toEqual({
      roles: [
        { role: 'worker', model: null, effort: null },
        { role: 'reviewer', model: null, effort: null }
      ],
      checkout: 'worktree'
    })
  })

  it('uses the main checkout when the project allows it and no other team has it', () => {
    expect(
      defaultAssignment({ roles, firstPairUsesMainCheckout: true, mainCheckoutInUse: false })
        .checkout
    ).toBe('main')
    expect(
      defaultAssignment({ roles, firstPairUsesMainCheckout: true, mainCheckoutInUse: true })
        .checkout
    ).toBe('worktree')
  })

  it('starts the roles whose approval does not count', () => {
    const assignment = defaultAssignment({
      roles,
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })
    expect(
      startingRoles(assignment, (name) => roles.find((candidate) => candidate.name === name))
    ).toEqual(['worker'])
  })

  it('picks the roles by step and never by name', () => {
    const made = [
      role('aardvark', { step: 'review', approvalCounts: true }),
      role('lookout', { step: 'lead' }),
      role('zebra', { step: 'build', editsFiles: true }),
      role('scout', { step: 'before' }),
      role('worker'),
      role('reviewer'),
      role('archivist', { step: 'after' }),
      role('mole', { step: 'review', approvalCounts: true })
    ]
    expect(
      defaultAssignment({ roles: made, firstPairUsesMainCheckout: false, mainCheckoutInUse: false })
        .roles
    ).toEqual([
      { role: 'zebra', model: null, effort: null },
      { role: 'aardvark', model: null, effort: null },
      { role: 'mole', model: null, effort: null }
    ])
  })

  it('has no roles when no role has the build or review step', () => {
    expect(
      defaultAssignment({
        roles: [role('worker', { editsFiles: true }), role('reviewer', { approvalCounts: true })],
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false
      }).roles
    ).toEqual([])
  })

  it("puts each role on the project's model for it, else the role file's, else the default (#39)", () => {
    const withFile = [
      role('reviewer', { step: 'review', approvalCounts: true, model: 'sonnet' }),
      role('worker', { step: 'build', editsFiles: true })
    ]
    expect(
      defaultAssignment({
        roles: withFile,
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false
      }).roles
    ).toEqual([
      { role: 'worker', model: null, effort: null },
      { role: 'reviewer', model: 'sonnet', effort: null }
    ])
    expect(
      defaultAssignment({
        roles: withFile,
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false,
        roleModels: { reviewer: 'opus', worker: 'haiku' }
      }).roles
    ).toEqual([
      { role: 'worker', model: 'haiku', effort: null },
      { role: 'reviewer', model: 'opus', effort: null }
    ])
  })

  it("keeps one effort per role: the project's, else the role file's, else the default (#103)", () => {
    const withFile = [
      role('reviewer', { step: 'review', approvalCounts: true, effort: 'max' }),
      role('worker', { step: 'build', editsFiles: true, model: 'opus' })
    ]
    const assigned = (roleEfforts?: Record<string, 'low' | 'high'>) =>
      defaultAssignment({
        roles: withFile,
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false,
        ...(roleEfforts ? { roleEfforts } : {})
      }).roles
    expect(assigned()).toEqual([
      { role: 'worker', model: 'opus', effort: null },
      { role: 'reviewer', model: null, effort: 'max' }
    ])
    expect(assigned({ worker: 'low', reviewer: 'high' })).toEqual([
      { role: 'worker', model: 'opus', effort: 'low' },
      { role: 'reviewer', model: null, effort: 'high' }
    ])
  })
})

describe('newTeamApprovers (#197)', () => {
  it('counts the roles of a new team whose approval counts', () => {
    expect(newTeamApprovers(roles)).toBe(1)
    expect(
      newTeamApprovers([...roles, role('second', { step: 'review', approvalCounts: true })])
    ).toBe(2)
  })

  it('is none for a team with nobody whose approval counts', () => {
    expect(newTeamApprovers([role('worker', { step: 'build' }), role('planner')])).toBe(0)
  })

  it('leaves out a role whose approval counts but that is in no team', () => {
    expect(
      newTeamApprovers([role('worker', { step: 'build' }), role('judge', { approvalCounts: true })])
    ).toBe(0)
  })
})
