// A team's make-up: which roles take part, on which model and effort each, and which kind
// of checkout (decision 23). In the beta the app writes this default one;
// later a taskmaster writes it per issue, and carrying it out stays the same.

import type { Effort } from '../../shared/effort'
import { roleIsOn, type SwitchFacts } from '../projects/roles'
import { chooseEffort, chooseModel } from '../roles/model'
import type { RoleFacts, Step } from '../roles/format'
import type { Assignment } from './record'

/** What the team rule reads of a role in the library. */
export type TeamCandidate = SwitchFacts & Pick<RoleFacts, 'model' | 'effort'>

export interface AssignmentInput {
  /** The loaded roles. Those at the build, review and after steps that the project has on take part. */
  roles: readonly TeamCandidate[]
  /** The project's role switches, by role name (#195, #198). */
  rolesOn: Readonly<Record<string, boolean>>
  firstPairUsesMainCheckout: boolean
  /** Whether another running team in this repo already uses the main checkout. */
  mainCheckoutInUse: boolean
  /** The project's model per role (#39). */
  roleModels?: Readonly<Record<string, string>>
  /** The project's effort per role (#103). */
  roleEfforts?: Readonly<Record<string, Effort>>
}

/**
 * The steps an issue's team runs, in the order its roles are listed. The
 * steps lead and before join a team in the issues that build them (#211,
 * #206); after joined with #217.
 */
const TEAM_STEPS: readonly Step[] = ['build', 'review', 'after']

/**
 * The roles of a new team (#198), from the roles' facts and the project's
 * role switches, never from a role's name: every role at a step this team
 * runs that the project has on, the role at build first, then the roles at
 * review, then the roles at after (#217), each step by name. With the role
 * at review switched off, and no role at after on, the role at build is the
 * whole team.
 */
export function teamRoles<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): Role[] {
  const order = (role: Pick<RoleFacts, 'step'>): number =>
    role.step ? TEAM_STEPS.indexOf(role.step) : -1
  return roles
    .filter((role) => order(role) !== -1 && roleIsOn(role, rolesOn))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
}

/**
 * The role that clarifies an issue (#206): the role at the before step that
 * the project has on, by role facts and never by name. With several, the
 * first by name, as `teamRoles` orders a step's roles. Null when the project
 * has none on, so there is no Clarify.
 */
export function clarifyRole<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): Role | null {
  return (
    roles
      .filter((role) => role.step === 'before' && roleIsOn(role, rolesOn))
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  )
}

/**
 * The role the project has on at a step of an issue's path (#208), by role
 * facts and never by name: at before the role of `clarifyRole`, at the other
 * steps the first that `teamRoles` gives there. Null when it has none on.
 */
export function stepRole<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>,
  step: Exclude<Step, 'lead'>
): Role | null {
  if (step === 'before') return clarifyRole(roles, rolesOn)
  return teamRoles(roles, rolesOn).find((role) => role.step === step) ?? null
}

/**
 * The assignment of a team that clarifies an issue (#206): the role of
 * `clarifyRole` alone, on the model and effort the project or role file
 * gives, with no checkout. Null when the project has no such role on.
 */
export function clarifyAssignment(
  input: Pick<AssignmentInput, 'roles' | 'rolesOn' | 'roleModels' | 'roleEfforts'>
): Assignment | null {
  const role = clarifyRole(input.roles, input.rolesOn)
  if (!role) return null
  return {
    roles: [
      {
        role: role.name,
        model: chooseModel({ project: input.roleModels?.[role.name], roleFile: role.model }),
        effort: chooseEffort({ project: input.roleEfforts?.[role.name], roleFile: role.effort })
      }
    ],
    checkout: 'none'
  }
}

/**
 * The default assignment: the roles of `teamRoles`, on the model and effort
 * the project or role file gives, else the default. The main checkout when
 * the project allows it and no other team has it; otherwise a worktree.
 */
export function defaultAssignment(
  input: AssignmentInput
): Assignment & { checkout: 'worktree' | 'main' } {
  const roles = teamRoles(input.roles, input.rolesOn)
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
 * (#197): the roles of `teamRoles`, with the roles the project has on
 * (#198). With none, and the Approved gate on, your click on Merge is the
 * approval, so the settings do not offer auto-merge by default.
 */
export function newTeamApprovers(
  roles: readonly (TeamCandidate & Pick<RoleFacts, 'approvalCounts'>)[],
  rolesOn: Readonly<Record<string, boolean>>
): number {
  return teamRoles(roles, rolesOn).filter((role) => role.approvalCounts).length
}

/**
 * How many of a running team's agents have a role whose approval counts
 * (#197, #245): each agent's role read from the loaded roles by name, as it
 * is now, so a team keeps its roles (#198). An agent whose role is not
 * loaded does not count. `whoApproves` takes this number.
 */
export function teamApprovers(
  roles: readonly Pick<RoleFacts, 'name' | 'approvalCounts'>[],
  roleNames: readonly string[]
): number {
  return roleNames.filter(
    (name) => roles.find((role) => role.name === name)?.approvalCounts === true
  ).length
}

/**
 * The roles started when the team starts (#198): those at build. The roles
 * at review are started once a pull request is reported, and the roles at
 * after once it is approved and signed off (#217).
 */
export function startingRoles(
  assignment: Assignment,
  facts: (name: string) => Pick<RoleFacts, 'step'> | undefined
): string[] {
  return assignment.roles.map(({ role }) => role).filter((role) => facts(role)?.step === 'build')
}
