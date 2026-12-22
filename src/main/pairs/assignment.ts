// A team's make-up: which roles take part, on which model and effort each, and which kind
// of checkout (decision 23). The app writes this default one. The role that
// leads the issue (#211) decides which steps run (decision 35), in a
// project that lets it, the model and effort of a role left at Default
// (#432), and which role runs a step, the built-in role or a project role at
// it (#222), so carrying it out stays the same.

import type { Effort } from '../../shared/effort'
import type { ModelAndEffort } from '../../shared/models'
import { roleSetting } from '../../shared/projects'
import { roleIsOn, type SwitchFacts } from '../projects/roles'
import { chooseEffort, chooseModel } from '../roles/model'
import { PROJECT_ROLE_STEPS, type RoleFacts, type Step } from '../roles/format'
import type { AgentRecord, Assignment } from './record'

/** What the team rule reads of a role in the library. */
export type TeamCandidate = SwitchFacts & Pick<RoleFacts, 'model' | 'effort'>

export interface AssignmentInput {
  /** The loaded roles. Those at the lead, build, review and after steps that the project has on take part. */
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

/** What the role that leads the issue chose for a role (#432), as an assignment keeps it. */
export type LeadChoice = NonNullable<Assignment['roles'][number]['chosen']>

/**
 * A role's assignment in a project: the project's setting for the role, then
 * what the role that leads the issue chose for it (#432), then the role
 * file's, else null for your Claude Code default. The one place the model and
 * effort of a role are chosen, read without the prototype.
 */
export function roleAssignment(
  role: Pick<RoleFacts, 'name' | 'model' | 'effort'>,
  settings: Pick<AssignmentInput, 'roleModels' | 'roleEfforts'>,
  chosen: LeadChoice = {}
): Assignment['roles'][number] {
  return {
    role: role.name,
    model: chooseModel({
      project: roleSetting(settings.roleModels, role.name),
      lead: chosen.model,
      roleFile: role.model
    }),
    effort: chooseEffort({
      project: roleSetting(settings.roleEfforts, role.name),
      lead: chosen.effort,
      roleFile: role.effort
    })
  }
}

/**
 * The assignment with a choice the role that leads the issue made for a role
 * (#432): kept on the role's entry, over what it chose before for the same
 * part, and the entry runs on it as `roleAssignment` gives. A role the
 * assignment does not list yet, such as the role at before, which joins a
 * team later, is added to it.
 */
export function withChoice(
  assignment: Assignment,
  role: Pick<RoleFacts, 'name' | 'model' | 'effort'>,
  settings: Pick<AssignmentInput, 'roleModels' | 'roleEfforts'>,
  choice: LeadChoice
): Assignment {
  const listed = assignment.roles.some((entry) => entry.role === role.name)
  const roles = listed ? assignment.roles : [...assignment.roles, roleAssignment(role, settings)]
  return {
    ...assignment,
    roles: roles.map((entry) => {
      if (entry.role !== role.name) return entry
      const chosen = { ...entry.chosen, ...choice }
      // The rest of the entry stays, such as that the lead picked it (#222).
      return { ...entry, ...roleAssignment(role, settings, chosen), chosen }
    })
  }
}

/**
 * The role the role that leads the issue picked for a step (#222), by its
 * name: the role of the entry it marked picked in the team's assignment
 * whose role is at that step, by its facts. Null when it picked none there.
 */
export function pickedFor(
  assignment: Pick<Assignment, 'roles'>,
  step: Step,
  facts: (name: string) => Pick<RoleFacts, 'step'> | undefined
): string | null {
  return (
    assignment.roles.find((entry) => entry.picked === true && facts(entry.role)?.step === step)
      ?.role ?? null
  )
}

/**
 * The assignment with the role the role that leads the issue picked for its
 * step (#222): an entry marked picked, on the model and effort
 * `roleAssignment` gives, takes the place of every entry at that step, where
 * the first was in the list, and keeps what the lead chose there (#432). So
 * a team never has two roles at one step. With no entry at the step yet,
 * such as the role at before of a led team, it is added at the end. Entries
 * are put at a step by `facts`, the roles as they are now.
 */
export function withPick(
  assignment: Assignment,
  role: Pick<RoleFacts, 'name' | 'step' | 'model' | 'effort'>,
  settings: Pick<AssignmentInput, 'roleModels' | 'roleEfforts'>,
  facts: (name: string) => Pick<RoleFacts, 'step'> | undefined
): Assignment {
  const atStep = (entry: Assignment['roles'][number]): boolean =>
    facts(entry.role)?.step === role.step
  const place = assignment.roles.findIndex(atStep)
  const chosen = assignment.roles[place]?.chosen
  const picked = {
    ...roleAssignment(role, settings, chosen),
    ...(chosen === undefined ? {} : { chosen }),
    picked: true as const
  }
  if (place === -1) return { ...assignment, roles: [...assignment.roles, picked] }
  return {
    ...assignment,
    roles: assignment.roles.flatMap((entry, index) =>
      index === place ? [picked] : atStep(entry) ? [] : [entry]
    )
  }
}

/**
 * The model and effort an agent of a team starts on: what its record gives
 * it, except at the first start of an agent whose role the role that leads
 * the issue chose for (#432). That one runs on `roleAssignment` with the
 * choice, under the project's setting as it is now, so a setting made since
 * the choice wins. Once started, an agent keeps what it ran on, also when it
 * is started again. A librarian asked a question (#220) is at no step, and
 * never gets a choice.
 */
export function startsOn(
  agent: Pick<AgentRecord, 'role' | 'model' | 'effort' | 'sessionId' | 'question'>,
  assignment: Pick<Assignment, 'roles'>,
  role: Pick<RoleFacts, 'name' | 'model' | 'effort'>,
  settings: Pick<AssignmentInput, 'roleModels' | 'roleEfforts'>
): ModelAndEffort {
  const own = { model: agent.model, effort: agent.effort }
  if (agent.sessionId !== null || agent.question !== undefined) return own
  const chosen = assignment.roles.find((entry) => entry.role === agent.role)?.chosen
  if (chosen === undefined) return own
  const { model, effort } = roleAssignment(role, settings, chosen)
  return { model, effort }
}

/**
 * The steps an issue's team runs, in the order its roles are listed: the role
 * that leads it first (#211), then the path's. After joined with #217. The
 * role at before is not in a team from Start: it clarifies an issue alone
 * (#206), or joins a running team when a request or the round limit brings
 * it in (#207, #208).
 */
const TEAM_STEPS: readonly Step[] = ['lead', 'build', 'review', 'after']

/**
 * Whether a role takes part in an issue's path by itself: every role but a
 * project role (#533), which joins one only when the role that leads the
 * issue picks it for a step (#222), even while it is on. So an issue's team,
 * Clarify, a question librarian and a planning round take the built-in role
 * at each step, unless the lead picked another for the step (`teamStepRole`).
 */
function inPath(role: Pick<SwitchFacts, 'source'>): boolean {
  return role.source !== 'project'
}

/**
 * The roles of a new team (#198), from the roles' facts and the project's
 * role switches, never from a role's name: every role at a step this team
 * runs that the project has on, the role that leads it first (#211), then
 * the role at build, then the roles at review, then the roles at after
 * (#217), each step by name. With the role at review switched off, and no
 * role at lead or after on, the role at build is the whole team. Never a
 * project role (#533).
 */
export function teamRoles<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): Role[] {
  const order = (role: Pick<RoleFacts, 'step'>): number =>
    role.step ? TEAM_STEPS.indexOf(role.step) : -1
  return roles
    .filter((role) => inPath(role) && order(role) !== -1 && roleIsOn(role, rolesOn))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
}

/**
 * The role a question is asked of (#220): the role the project has on that
 * is read-only when started from the agent bar (`read-only-from-bar`, #214),
 * by its facts and never by its name, and never a project role (#533). With
 * several, the first by name, as `clarifyRole` picks. Null when the project
 * has none on.
 */
export function questionRole<Role extends TeamCandidate & Pick<RoleFacts, 'readOnlyFromBar'>>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): Role | null {
  return (
    roles
      .filter((role) => inPath(role) && role.readOnlyFromBar && roleIsOn(role, rolesOn))
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  )
}

/**
 * The role that clarifies an issue (#206): the role at the before step that
 * the project has on, by role facts and never by name, and never a project
 * role (#533). With several, the first by name, as `teamRoles` orders a
 * step's roles. Null when the project has none on, so there is no Clarify.
 */
export function clarifyRole<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): Role | null {
  return (
    roles
      .filter((role) => inPath(role) && role.step === 'before' && roleIsOn(role, rolesOn))
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  )
}

/**
 * The role the project has on at a step of an issue's path (#208), by role
 * facts and never by name: at before the role of `clarifyRole`, at the other
 * steps the first that `teamRoles` gives there, so never a project role
 * (#533). Null when it has none on.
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
 * The role a team runs at a step of its path when it adds an agent there
 * (#208, #222): the role the lead picked for the step, while that role is
 * loaded, at the step and on, else the role the project has on there
 * (`stepRole`). So a planner of a planning round, at the round limit or from
 * a request, is the role picked at before. Null when there is neither.
 */
export function teamStepRole<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>,
  assignment: Pick<Assignment, 'roles'>,
  step: Exclude<Step, 'lead'>
): Role | null {
  const byName = (name: string): Role | undefined =>
    roles.find((candidate) => candidate.name === name)
  const picked = byName(pickedFor(assignment, step, byName) ?? '')
  if (picked && roleIsOn(picked, rolesOn)) return picked
  return stepRole(roles, rolesOn, step)
}

/**
 * What the role that leads the issue may pick at each step of its path
 * (#222), as its brief lists it: at each step with a project role on whose
 * built-in role the project has on, that built-in role (`stepRole`), then
 * those project roles, in the order of the library. A step with none is left
 * out: it runs its built-in role.
 */
export function pickable<Role extends TeamCandidate>(
  roles: readonly Role[],
  rolesOn: Readonly<Record<string, boolean>>
): { step: Exclude<Step, 'lead'>; builtIn: Role; variants: Role[] }[] {
  return PROJECT_ROLE_STEPS.flatMap((step) => {
    const builtIn = stepRole(roles, rolesOn, step)
    const variants = roles.filter(
      (role) => !inPath(role) && role.step === step && roleIsOn(role, rolesOn)
    )
    return builtIn && variants.length > 0 ? [{ step, builtIn, variants }] : []
  })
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
    roles: [roleAssignment(role, input)],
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
  const roles = teamRoles(input.roles, input.rolesOn).map((role) => roleAssignment(role, input))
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
 * The roles started when the team starts (#198): the role that leads it,
 * when it has one (#211), else those at build. A led team's roles at build
 * start once its lead has settled the before step. The roles at review are
 * started once a pull request is reported, and the roles at after once it is
 * approved and signed off (#217). By the step, never by a role's name.
 */
export function startingRoles(
  assignment: Assignment,
  facts: (name: string) => Pick<RoleFacts, 'step'> | undefined
): string[] {
  const names = assignment.roles.map(({ role }) => role)
  const at = (step: Step): string[] => names.filter((role) => facts(role)?.step === step)
  const lead = at('lead')
  return lead.length > 0 ? lead : at('build')
}
