// Which roles a project has on (#195, decisions 28 and 41). There is one
// library of roles for all projects, and each project switches every role in
// it on or off. Pure, so the settings, an issue's path (#198) and the agent bar
// (#201) read the same rule and can never disagree: the bar shows the roles
// that are on, in the settings' order, and starts no other.
//
// The rule reads the roles' facts, never their names: a built-in role at the
// build or the review step is on by default, every other role is off, and the
// role at build is always on. An issue's team follows it (#198).

import type { BarRole } from '../../shared/agent-types'
import { roleEmblem } from '../../shared/emblems'
import type { RoleRow, RoleSource } from '../../shared/projects'
import { STEPS, type RoleFacts, type Step } from '../roles/format'

/**
 * What the rule needs to know of a role in the library. Whether its approval
 * counts tells the settings who approves a new team's pull request (#197).
 */
export type LibraryRole = Pick<
  RoleFacts,
  'name' | 'title' | 'description' | 'step' | 'model' | 'effort' | 'skills' | 'approvalCounts'
> & { source: RoleSource }

/** Next to the switch of the role at build, which every project has (decision 28). */
export const ALWAYS_ON = 'Always on. Every issue needs a worker.'

/** What the switch rule reads of a role: its name, its step and where it comes from. */
export type SwitchFacts = Pick<LibraryRole, 'name' | 'step' | 'source'>

/**
 * Why a role's switch cannot be changed in any project. Null when it can:
 * only the built-in role at build is locked, every other role can be
 * switched off, the reviewer too (#198).
 */
export function roleLock(role: SwitchFacts): string | null {
  return role.source === 'built-in' && role.step === 'build' ? ALWAYS_ON : null
}

/** Whether a role is on in a project that has nothing saved for it. */
export function roleOnByDefault(role: SwitchFacts): boolean {
  return role.source === 'built-in' && (role.step === 'build' || role.step === 'review')
}

/** Whether a role is on in a project: locked on, else what is saved, else its default. */
export function roleIsOn(role: SwitchFacts, rolesOn: Readonly<Record<string, boolean>>): boolean {
  if (roleLock(role) !== null) return true
  return saved(rolesOn, role.name) ?? roleOnByDefault(role)
}

/**
 * Whether a project has a role at a step switched on, from the roles' facts
 * and never their names. A role at `after` on, a librarian, is what turns
 * sign-offs on (#215).
 */
export function stepIsOn(
  roles: readonly SwitchFacts[],
  rolesOn: Readonly<Record<string, boolean>>,
  step: Step
): boolean {
  return roles.some((role) => role.step === step && roleIsOn(role, rolesOn))
}

/**
 * The rows of a project's Roles part: every role in the library, the roles of
 * an issue's path first in the order their steps run, then the roles with no
 * step, built-in before yours, each by title.
 */
export function projectRoles(
  roles: readonly LibraryRole[],
  rolesOn: Readonly<Record<string, boolean>>
): RoleRow[] {
  return [...roles].sort(byPlace).map((role) => ({
    name: role.name,
    title: role.title,
    description: role.description,
    source: role.source,
    on: roleIsOn(role, rolesOn),
    locked: roleLock(role),
    model: role.model,
    effort: role.effort,
    skills: [...role.skills]
  }))
}

/**
 * The roles in a project's agent bar, after Generalist (#201, decision 42):
 * every role that is on, in the order of the settings' Roles part, each with
 * its emblem (#200).
 */
export function barRoles(
  roles: readonly LibraryRole[],
  rolesOn: Readonly<Record<string, boolean>>
): BarRole[] {
  return [...roles]
    .sort(byPlace)
    .filter((role) => roleIsOn(role, rolesOn))
    .map((role) => ({
      name: role.name,
      title: role.title,
      description: role.description,
      emblem: roleEmblem({
        name: role.name,
        title: role.title,
        builtIn: role.source === 'built-in'
      })
    }))
}

/**
 * Why a role cannot be started from a project's agent bar (#201): it is not
 * in the library, or it is off in the project. Null when it can.
 */
export function barStartRefusal(
  role: LibraryRole | undefined,
  name: string,
  rolesOn: Readonly<Record<string, boolean>>
): string | null {
  if (!role) return `There is no role "${name}" in the library.`
  if (!roleIsOn(role, rolesOn)) return `The ${role.title} is switched off in this project.`
  return null
}

/** The roles whose switch cannot be changed, by name, each with the reason. */
export function lockedRoles(roles: readonly LibraryRole[]): ReadonlyMap<string, string> {
  const locked = new Map<string, string>()
  for (const role of roles) {
    const reason = roleLock(role)
    if (reason !== null) locked.set(role.name, reason)
  }
  return locked
}

function byPlace(a: LibraryRole, b: LibraryRole): number {
  return (
    stepPlace(a) - stepPlace(b) ||
    sourcePlace(a) - sourcePlace(b) ||
    a.title.localeCompare(b.title) ||
    a.name.localeCompare(b.name)
  )
}

/** The place of a role's step in the path; a role with no step comes after all of them. */
function stepPlace(role: LibraryRole): number {
  return role.step === null ? STEPS.length : STEPS.indexOf(role.step)
}

function sourcePlace(role: LibraryRole): number {
  return role.source === 'built-in' ? 0 : 1
}

/** The skills each role's own file names, by role name (#196). */
export function ownSkills(roles: readonly LibraryRole[]): ReadonlyMap<string, readonly string[]> {
  return new Map(roles.map((role) => [role.name, role.skills]))
}

/** What is saved for a role, if anything. A name such as `constructor` is never read off the prototype. */
function saved(rolesOn: Readonly<Record<string, boolean>>, name: string): boolean | undefined {
  return Object.hasOwn(rolesOn, name) ? rolesOn[name] : undefined
}
