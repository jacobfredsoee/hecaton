// Which roles a project has on (#195, decisions 28 and 41). There is one
// library of roles for all projects, and each project has its own project
// roles too, from its repos (#533), and the role files it loaded from anywhere,
// its role packs (#600). Each project switches every role it has on or
// off. Pure, so the settings, an issue's path (#198) and the agent bar
// (#201) read the same rule and can never disagree: the bar shows the roles
// that are on, in the settings' order, and starts no other. Both list the
// built-in roles first, then the custom roles, every role that is not built
// in (#610).
//
// The rule reads the roles' facts, never their names: every built-in role and
// every project role is on by default (#326, #533), your own roles are off,
// and the built-in role at build is always on. An issue's team follows it
// (#198).

import { basename } from 'node:path'
import type { BarRole } from '../../shared/agent-types'
import { roleEmblem } from '../../shared/emblems'
import { isCustomRole, roleSetting, type RoleRow, type RoleSource } from '../../shared/projects'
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
  /** A project role's file, its path in its repo (#533); a role pack's path in full (#600). */
  file?: string
  /** The folder of the repo a project role comes from (#533). */
  repo?: string
  /** A project role's own icon, or why it shows its letter (#534). */
  icon?: DrawingRead
  /** For a role pack (#600), its path as its row shows it, with the home folder as `~`. */
  pack?: { shown: string }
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
 * The rows of a project's Roles part: every role it has, the built-in roles
 * first, then the custom roles (#610): yours, its project roles (#533) and its
 * role packs (#600). Each in the order their steps run, then the roles with no
 * step, each by title.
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
    pack: role.pack && role.file !== undefined ? { path: role.file } : null,
    problem: null
  }))
}

/**
 * The row of a role pack a project loaded that cannot run (#600): it stays,
 * by its file's name, with where it comes from, the reason and Remove, and
 * nothing to switch or choose. Its file may hold no name.
 */
export function brokenPackRow(pack: { path: string; shown: string; reason: string }): RoleRow {
  const name = basename(pack.path).replace(/\.md$/, '')
  return {
    name,
    title: name,
    description: '',
    source: 'project',
    from: `From ${pack.shown}`,
    iconFallback: null,
    on: false,
    locked: null,
    model: null,
    effort: null,
    skills: [],
    pack: { path: pack.path },
    problem: pack.reason
  }
}

/**
 * Where a project role comes from (#533), as its row says it, such as "From
 * godot: .hecaton/roles/game-dev.md", and a role pack its file (#600): "From
 * ~/workspace/gamedev-notes/roles/game-tester.md". Null for any other role.
 */
function projectRoleFrom(role: LibraryRole): string | null {
  if (role.pack) return `From ${role.pack.shown}`
  if (role.source !== 'project' || role.repo === undefined || role.file === undefined) return null
  return `From ${role.repo}: ${role.file}`
}

/**
 * The roles in a project's agent bar, after Generalist (#201, decision 42):
 * every role that is on, in the order of the settings' Roles part, each with
 * its emblem (#200), a project role's own drawing if it has one (#534), and
 * whether it is a custom role, which the bar draws after a line (#610).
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
      custom: isCustomRole(role),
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

/** The built-in roles first, then the custom ones (#610); each by step, then title. */
function byPlace(a: LibraryRole, b: LibraryRole): number {
  return (
    Number(isCustomRole(a)) - Number(isCustomRole(b)) ||
    stepPlace(a) - stepPlace(b) ||
    a.title.localeCompare(b.title) ||
    a.name.localeCompare(b.name)
  )
}

/** The place of a role's step in the path; a role with no step comes after all of them. */
function stepPlace(role: LibraryRole): number {
  return role.step === null ? STEPS.length : STEPS.indexOf(role.step)
}

/** The skills each role's own file names, by role name (#196). */
export function ownSkills(roles: readonly LibraryRole[]): ReadonlyMap<string, readonly string[]> {
  return new Map(roles.map((role) => [role.name, role.skills]))
}
