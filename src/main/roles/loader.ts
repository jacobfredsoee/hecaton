// Loading roles: the built-in ones from resources/roles/ and your own from
// roles/ in the app's data folder (docs/wiki/data-on-disk.md and
// docs/wiki/role-files.md). A file that breaks a rule is listed as invalid with
// the reason. It is never loaded, and never silently dropped.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RoleSource } from '../../shared/projects'
import { watchFolder } from '../platform/watch'
import type { DrawingRead } from './drawing'
import { parseRoleFile, type RoleFile, type Step } from './format'
import { readShippedSkills, shippedSkillProblem } from './skills'

export type { RoleSource }

export interface LoadedRole extends RoleFile {
  source: RoleSource
  /**
   * The file's name; for a project role (#533), its path in its repo, such as
   * `.hecaton/roles/game-dev.md`; for a role pack (#600), its path in full.
   */
  file: string
  /** The folder of the repo a project role comes from (#533), such as `godot`. Only a project role has one. */
  repo?: string
  /**
   * A project role's own icon (#534): the shapes kept from the drawing next to
   * its file, or why it shows its letter. Only a project role has one.
   */
  icon?: DrawingRead
  /**
   * For a role pack (#600), a role file the project loaded from anywhere on
   * this Mac, whose `file` is its path in full, as picked: that path as its
   * row shows it, with the home folder as `~`, and the folder whose
   * `.claude/skills/` its sessions get, the nearest above its file that has
   * one, or null for none.
   */
  pack?: { shown: string; skillsFolder: string | null }
}

export interface InvalidRole {
  source: RoleSource
  file: string
  reason: string
}

export interface LoadedRoles {
  roles: LoadedRole[]
  invalid: InvalidRole[]
}

/**
 * A role's step, found by its name in a project's roles, its project roles
 * included (#533, #222). Null when no role of the project has that name.
 */
export function roleStep(roles: readonly LoadedRole[], name: string): Step | null {
  return roles.find((candidate) => candidate.name === name)?.step ?? null
}

/**
 * Names your own roles may not take, besides the built-in ones. `chat` would
 * give the same session names as chat sessions (`hecaton-<project>-chat-<n>`),
 * `talk`, as a pair's role, the same as talks
 * (`hecaton-<project>-<number>-talk`, #123, #140), and `explain` the same as
 * explainers (`hecaton-<project>-<number>-explain`, #305).
 */
export const RESERVED_NAMES: readonly string[] = ['chat', 'talk', 'explain']

/**
 * The rules for your own roles (decisions 21 and 43): they are in no issue's
 * path yet, so they have no step and their approval never counts. Null when
 * the role keeps them.
 */
export function betaRuleBroken(role: RoleFile, builtInNames: ReadonlySet<string>): string | null {
  if (builtInNames.has(role.name)) {
    return `"${role.name}" is the name of a built-in role. Choose another name.`
  }
  if (RESERVED_NAMES.includes(role.name)) {
    return `"${role.name}" is reserved. Choose another name.`
  }
  if (role.step !== null) {
    return 'Your own roles cannot have a step yet. Remove the "step" line. The role then starts from the agent bar.'
  }
  if (role.approvalCounts) {
    return 'In the beta your own roles must have "approval-counts: false".'
  }
  return null
}

/**
 * Reads both folders and applies every rule. Missing folders have no roles.
 * With the app's skills folder, a role that names a skill as the app's own
 * (`hecaton:<name>`) that the app does not ship is invalid, so a typo is
 * caught (docs/wiki/skills.md).
 */
export async function loadRoles(
  builtInDir: string,
  userDir: string,
  skillsDir?: string
): Promise<LoadedRoles> {
  const roles: LoadedRole[] = []
  const invalid: InvalidRole[] = []
  const shipped = skillsDir === undefined ? null : await readShippedSkills(skillsDir)
  const skillProblem = (role: RoleFile): string | null =>
    shipped && shippedSkillProblem(role.skills, shipped)

  for (const { file, text } of await readRoleFiles(builtInDir)) {
    const parsed = parseRoleFile(text, file)
    const problem = parsed.ok ? skillProblem(parsed.role) : null
    if (!parsed.ok) invalid.push({ source: 'built-in', file, reason: parsed.error })
    else if (problem) invalid.push({ source: 'built-in', file, reason: `${file}: ${problem}` })
    else if (roles.some((role) => role.name === parsed.role.name)) {
      invalid.push({
        source: 'built-in',
        file,
        reason: `${file}: another built-in role is named "${parsed.role.name}".`
      })
    } else roles.push({ ...parsed.role, source: 'built-in', file })
  }

  const builtInNames = new Set(roles.map((role) => role.name))
  for (const { file, text } of await readRoleFiles(userDir)) {
    const parsed = parseRoleFile(text, file)
    if (!parsed.ok) {
      invalid.push({ source: 'yours', file, reason: parsed.error })
      continue
    }
    const broken = betaRuleBroken(parsed.role, builtInNames) ?? skillProblem(parsed.role)
    if (broken) {
      invalid.push({ source: 'yours', file, reason: `${file}: ${broken}` })
    } else if (roles.some((role) => role.name === parsed.role.name)) {
      invalid.push({
        source: 'yours',
        file,
        reason: `${file}: another of your roles is named "${parsed.role.name}".`
      })
    } else {
      roles.push({ ...parsed.role, source: 'yours', file })
    }
  }
  return { roles, invalid }
}

/** The `.md` files in a folder, by name, with their text. A missing folder has none. */
export async function readRoleFiles(dir: string): Promise<{ file: string; text: string }[]> {
  let names: string[]
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith('.md')).sort()
  } catch {
    return []
  }
  const files: { file: string; text: string }[] = []
  for (const name of names) {
    try {
      files.push({ file: name, text: await readFile(join(dir, name), 'utf8') })
    } catch {
      // Gone between listing and reading; the next load sees the folder as it is.
    }
  }
  return files
}

export interface RoleLibraryOptions {
  builtInDir: string
  userDir: string
  /** The skills that ship with the app, which a role may name as `hecaton:<name>`. */
  skillsDir?: string
  /** Called with the roles after every load that changed them. */
  onChange?(roles: LoadedRoles): void
  /** How long to wait after a file change before loading, so a save is read once. */
  debounceMs?: number
  /**
   * How often to load anyway. File watching can miss a change, for example
   * when an editor saves by renaming a file, so this catches what it missed.
   */
  pollMs?: number
}

/** The roles, kept current: reloaded when a file in your roles folder changes, and on demand. */
export class RoleLibrary {
  private current: LoadedRoles = { roles: [], invalid: [] }
  private stopWatching: (() => void) | undefined
  private last = ''

  constructor(private readonly options: RoleLibraryOptions) {}

  get roles(): LoadedRoles {
    return structuredClone(this.current)
  }

  role(name: string): LoadedRole | undefined {
    return structuredClone(this.current.roles.find((role) => role.name === name))
  }

  /** Loads both folders now. */
  async reload(): Promise<LoadedRoles> {
    const loaded = await loadRoles(
      this.options.builtInDir,
      this.options.userDir,
      this.options.skillsDir
    )
    this.current = loaded
    const serialized = JSON.stringify(loaded)
    if (serialized !== this.last) {
      this.last = serialized
      this.options.onChange?.(structuredClone(loaded))
    }
    return structuredClone(loaded)
  }

  /** Loads, then watches your roles folder. The folder must exist. */
  async start(): Promise<void> {
    await this.reload()
    this.stopWatching = watchFolder(this.options.userDir, () => void this.reload(), {
      debounceMs: this.options.debounceMs ?? 100,
      pollMs: this.options.pollMs ?? 5_000
    })
  }

  stop(): void {
    this.stopWatching?.()
    this.stopWatching = undefined
  }
}
