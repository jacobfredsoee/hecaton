// Which roles a project has on (#195, decisions 28 and 41). There is one
// library of roles for all projects, and each project has its own project
// roles too, from its repos (#533), and the role packs it added, project roles
// of its other projects (#577). Each project switches every role it has on or
// off. Pure, so the settings, an issue's path (#198) and the agent bar
// (#201) read the same rule and can never disagree: the bar shows the roles
// that are on, in the settings' order, and starts no other.
//
// The rule reads the roles' facts, never their names: every built-in role and
// every project role is on by default (#326, #533), your own roles are off,
// and the built-in role at build is always on. An issue's team follows it
// (#198).

import type { BarRole } from '../../shared/agent-types'
import { roleEmblem } from '../../shared/emblems'
import {
  roleSetting,
  type OfferedPack,
  type RolePack,
  type RoleRow,
  type RoleSource
} from '../../shared/projects'
import { ownDrawing, type DrawingRead } from '../roles/drawing'
import { STEPS, type RoleFacts } from '../roles/format'

/**
 * What the rule needs to know of a role in the library. Whether its approval
 * counts tells the settings who approves a new team's pull request (#197).
 */
export type LibraryRole = Pick<
  RoleFacts,
  'name' | 'title' | 'description' | 'step' | 'model' | 'effort' | 'skills' | 'approvalCounts'
> & {
  source: RoleSource
  /** A project role's file, its path in its repo (#533). */
  file?: string
  /** The folder of the repo a project role comes from (#533). */
  repo?: string
  /** A project role's own icon, or why it shows its letter (#534). */
  icon?: DrawingRead
  /** For a role pack (#577), the project it was added from, by its id and its name. */
  addedFrom?: { id: string; name: string }
}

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

/**
 * Whether a role is on in a project that has nothing saved for it: every
 * built-in role is (#326), so a new project starts with the full suite, and
 * so is a project role, once it is in a repo of the project (#533). Your own
 * roles are off until you switch them on.
 */
export function roleOnByDefault(role: SwitchFacts): boolean {
  return role.source !== 'yours'
}

/**
 * Whether a role was on by default before #326, when only the built-in roles
 * at build and review were. Read only by the one-time save below.
 */
function onByDefaultBefore326(role: SwitchFacts): boolean {
  return role.source === 'built-in' && (role.step === 'build' || role.step === 'review')
}

/**
 * The switches of a project added before #326, with the switch of every
 * built-in role it has nothing saved for written as it was by default then,
 * so its team stays what it was and the full suite reaches only projects
 * added later. What is saved, and your own roles, which were off by default
 * then as now, are left as they are.
 */
export function withSwitchesBefore326(
  roles: readonly SwitchFacts[],
  rolesOn: Readonly<Record<string, boolean>>
): Record<string, boolean> {
  const kept = { ...rolesOn }
  for (const role of roles) {
    if (role.source !== 'built-in' || roleSetting(rolesOn, role.name) !== undefined) continue
    kept[role.name] = onByDefaultBefore326(role)
  }
  return kept
}

/** Whether a role is on in a project: locked on, else what is saved, else its default. */
export function roleIsOn(role: SwitchFacts, rolesOn: Readonly<Record<string, boolean>>): boolean {
  if (roleLock(role) !== null) return true
  return roleSetting(rolesOn, role.name) ?? roleOnByDefault(role)
}

/**
 * The rows of a project's Roles part: every role it has, the roles at a step
 * first in the order their steps run, built-in before the project's own
 * (#533), then the roles with no step, built-in before yours, each by title.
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
    from: projectRoleFrom(role),
    iconFallback: role.icon?.ok === false ? role.icon.reason : null,
    on: roleIsOn(role, rolesOn),
    locked: roleLock(role),
    model: role.model,
    effort: role.effort,
    skills: [...role.skills],
    pack: role.addedFrom ? { project: role.addedFrom.id, role: role.name } : null,
    problem: null
  }))
}

/**
 * The row of a role pack a project added that cannot run (#577): it stays,
 * by its name, with the reason and Remove, and nothing to switch or choose.
 */
export function brokenPackRow(pack: RolePack & { reason: string }): RoleRow {
  return {
    name: pack.role,
    title: pack.role,
    description: '',
    source: 'project',
    from: null,
    iconFallback: null,
    on: false,
    locked: null,
    model: null,
    effort: null,
    skills: [],
    pack: { project: pack.project, role: pack.role },
    problem: pack.reason
  }
}

/**
 * A project role of another project, offered to a project to add as a role
 * pack (#577), with its title, its description and where it comes from.
 */
export function offeredPack(role: LibraryRole & { addedFrom: { id: string } }): OfferedPack {
  return {
    project: role.addedFrom.id,
    role: role.name,
    title: role.title,
    description: role.description,
    from: projectRoleFrom(role) ?? ''
  }
}

/**
 * Where a project role comes from (#533), as its row says it, such as "From
 * godot: .hecaton/roles/game-dev.md", and a role pack the project it was
 * added from too (#577): "From the project godot: .hecaton/roles/game-tester.md
 * in gamedev-notes". Null for any other role.
 */
function projectRoleFrom(role: LibraryRole): string | null {
  if (role.source !== 'project' || role.repo === undefined || role.file === undefined) return null
  if (role.addedFrom) return `From the project ${role.addedFrom.name}: ${role.file} in ${role.repo}`
  return `From ${role.repo}: ${role.file}`
}

/**
 * The roles in a project's agent bar, after Generalist (#201, decision 42):
 * every role that is on, in the order of the settings' Roles part, each with
 * its emblem (#200), a project role's own drawing if it has one (#534).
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
        builtIn: role.source === 'built-in',
        drawing: ownDrawing(role)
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
