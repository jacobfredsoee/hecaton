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
        { role: 'worker', model: null },
        { role: 'reviewer', model: null }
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
      { role: 'worker', model: null },
      { role: 'reviewer', model: 'sonnet' }
    ])
    expect(
      defaultAssignment({
        roles: withFile,
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false,
        roleModels: { reviewer: 'opus', worker: 'haiku' }
      }).roles
    ).toEqual([
      { role: 'worker', model: 'haiku' },
      { role: 'reviewer', model: 'opus' }
    ])
  })
})
