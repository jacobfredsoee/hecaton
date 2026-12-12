import { describe, expect, it } from 'vitest'
import type { RoleFacts } from '../roles/format'
import { defaultAssignment, startingRoles } from './assignment'

function role(
  name: string,
  facts: Partial<RoleFacts> = {},
  source: 'built-in' | 'yours' = 'built-in'
) {
  return {
    name,
    title: name,
    description: name,
    belongsTo: 'issue' as const,
    startedBy: 'app' as const,
    editsFiles: false,
    approvalCounts: false,
    model: null,
    effort: null,
    skills: [],
    source,
    ...facts
  }
}

const roles = [
  role('reviewer', { approvalCounts: true }),
  role('worker', { editsFiles: true }),
  role('planner', { belongsTo: 'project', startedBy: 'you' }, 'yours')
]

describe('defaultAssignment', () => {
  it('takes the built-in issue roles the app starts, workers before approvers, on the default model', () => {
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

  it("puts each role on the project's model for it, else the role file's, else the default (#39)", () => {
    const withFile = [
      role('reviewer', { approvalCounts: true, model: 'sonnet' }),
      role('worker', { editsFiles: true })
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
      role('reviewer', { approvalCounts: true, effort: 'max' }),
      role('worker', { editsFiles: true, model: 'opus' })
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
