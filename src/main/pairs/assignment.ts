// A team's make-up: which roles take part, on which model and effort each, and which kind
// of checkout (decision 23). In the beta the app writes this default one;
// later a taskmaster writes it per issue, and carrying it out stays the same.

import type { Effort } from '../../shared/effort'
import { chooseEffort, chooseModel } from '../roles/model'
import type { RoleFacts } from '../roles/format'
import type { Assignment } from './record'

export interface AssignmentInput {
  /** The loaded roles. Only built-in issue roles the app starts take part in the beta. */
  roles: (RoleFacts & { source: 'built-in' | 'yours' })[]
  firstPairUsesMainCheckout: boolean
  /** Whether another running team in this repo already uses the main checkout. */
  mainCheckoutInUse: boolean
  /** The project's model per role (#39). */
  roleModels?: Readonly<Record<string, string>>
  /** The project's effort per role (#103). */
  roleEfforts?: Readonly<Record<string, Effort>>
}

/**
 * The default assignment: every built-in role that belongs to an issue and is
 * started by the app, those that do the work before those whose approval
 * counts, on the model and effort the project or role file gives, else the default. The main checkout when the project allows it
 * and no other team has it; otherwise a worktree.
 */
export function defaultAssignment(input: AssignmentInput): Assignment {
  const roles = input.roles
    .filter(
      (role) => role.source === 'built-in' && role.belongsTo === 'issue' && role.startedBy === 'app'
    )
    .sort(
      (a, b) => Number(a.approvalCounts) - Number(b.approvalCounts) || a.name.localeCompare(b.name)
    )
    // The project's setting for the role, then the role file; null for the default.
    .map((role) => ({
      role: role.name,
      model: chooseModel({ project: input.roleModels?.[role.name], roleFile: role.model }),
      effort: chooseEffort({ project: input.roleEfforts?.[role.name], roleFile: role.effort })
    }))
  return {
    roles,
    checkout: input.firstPairUsesMainCheckout && !input.mainCheckoutInUse ? 'main' : 'worktree'
  }
}

/** The roles started when the team starts: those whose approval does not count. */
export function startingRoles(
  assignment: Assignment,
  facts: (name: string) => RoleFacts | undefined
): string[] {
  return assignment.roles
    .map(({ role }) => role)
    .filter((role) => facts(role)?.approvalCounts === false)
}
