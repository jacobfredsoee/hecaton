// A team's make-up: which roles take part, on which model and effort each, and which kind
// of checkout (decision 23). In the beta the app writes this default one;
// later a taskmaster writes it per issue, and carrying it out stays the same.

import type { Effort } from '../../shared/effort'
import { chooseEffort, chooseModel } from '../roles/model'
import type { RoleFacts, Step } from '../roles/format'
import type { Assignment } from './record'

export interface AssignmentInput {
  /** The loaded roles. Those at the build and review steps take part. */
  roles: readonly Pick<RoleFacts, 'name' | 'step' | 'model' | 'effort'>[]
  firstPairUsesMainCheckout: boolean
  /** Whether another running team in this repo already uses the main checkout. */
  mainCheckoutInUse: boolean
  /** The project's model per role (#39). */
  roleModels?: Readonly<Record<string, string>>
  /** The project's effort per role (#103). */
  roleEfforts?: Readonly<Record<string, Effort>>
}

/**
 * The steps of the default team, in the order its roles are listed. The
 * steps lead, before and after join a team in the issues that add their
 * roles (#211, #205, #214).
 */
const TEAM_STEPS: readonly Step[] = ['build', 'review']

/**
 * The default assignment: the role at the build step, then the roles at the
 * review step, on the model and effort the project or role file gives, else
 * the default. The main checkout when the project allows it and no other team
 * has it; otherwise a worktree.
 */
export function defaultAssignment(input: AssignmentInput): Assignment {
  const order = (role: Pick<RoleFacts, 'step'>): number =>
    role.step ? TEAM_STEPS.indexOf(role.step) : -1
  const roles = input.roles
    .filter((role) => order(role) !== -1)
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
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

/**
 * How many roles of a new team of the project have an approval that counts
 * (#197): the roles of the default assignment. With none, and the Approved
 * gate on, your click on Merge is the approval, so the settings do not offer
 * auto-merge by default.
 */
export function newTeamApprovers(
  roles: readonly Pick<RoleFacts, 'name' | 'step' | 'model' | 'effort' | 'approvalCounts'>[]
): number {
  const team = defaultAssignment({
    roles,
    firstPairUsesMainCheckout: false,
    mainCheckoutInUse: false
  })
  return team.roles.filter(
    ({ role }) => roles.find((candidate) => candidate.name === role)?.approvalCounts === true
  ).length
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
