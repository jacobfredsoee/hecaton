// The skills that ship with the app (decision 40, docs/wiki/skills.md). They
// live in resources/skills/, which is one Claude Code plugin named `hecaton`,
// and are loaded into the app's own sessions with a role through --plugin-dir
// (docs/wiki/sessions.md and docs/wiki/claude-code-plugins.md). Nothing is copied
// into ~/.claude, so your other sessions never see them.

import { access, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Effort } from '../../shared/effort'
import type { StartOptions } from '../sessions/runner'

/**
 * How a role's `skills` names a skill that ships with the app, and the name
 * Claude Code gives it inside a session: the plugin's name, a colon, and the
 * skill's folder, such as `hecaton:skill-check` (see
 * docs/wiki/claude-code-plugins.md).
 */
export const SHIPPED_PREFIX = 'hecaton:'

/** The folder of a skill the app ships, from its name in a role: `skill-check` for `hecaton:skill-check`. Null for a skill of yours. */
export function shippedSkillName(skill: string): string | null {
  return skill.startsWith(SHIPPED_PREFIX) ? skill.slice(SHIPPED_PREFIX.length) : null
}

/** The skills a role names as the app's own that the app does not ship, in the role's order. */
export function missingShippedSkills(
  skills: readonly string[],
  shipped: ReadonlySet<string>
): string[] {
  return skills.filter((skill) => {
    const name = shippedSkillName(skill)
    return name !== null && !shipped.has(name)
  })
}

/** Why a role cannot be loaded because of a shipped skill it names, or null when it names none that is missing. */
export function shippedSkillProblem(
  skills: readonly string[],
  shipped: ReadonlySet<string>
): string | null {
  const missing = missingShippedSkills(skills, shipped)
  if (missing.length === 0) return null
  const names = missing.map((skill) => `"${skill}"`).join(', ')
  const known = [...shipped].sort().map((name) => `${SHIPPED_PREFIX}${name}`)
  return `${names} ${missing.length === 1 ? 'is not a skill that ships' : 'are not skills that ship'} with the app. ${
    known.length > 0 ? `The app's skills are: ${known.join(', ')}.` : 'The app ships no skills.'
  }`
}

/**
 * The skills in the app's skills folder: each folder with a SKILL.md, by its
 * name. The plugin's own `.claude-plugin` folder is not one. A missing folder
 * has none.
 */
export async function readShippedSkills(dir: string): Promise<Set<string>> {
  let entries: { name: string; isDirectory(): boolean }[]
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return new Set()
  }
  const names = new Set<string>()
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    try {
      await access(join(dir, entry.name, 'SKILL.md'))
      names.add(entry.name)
    } catch {
      // A folder with no SKILL.md is no skill.
    }
  }
  return names
}

export interface RoleStart {
  /** The role's brief, filled in for this session. */
  briefFile: string
  /** The app's skills folder. Undefined where there is none, as in tests that do not need it. */
  skillsDir: string | undefined
  /** Null or left out for your Claude Code default. */
  model?: string | null
  effort?: Effort | null
}

/**
 * The start options every session with a role gets: its brief, the skills
 * that ship with the app, and its model and effort when one is chosen. Every
 * start and restart of a pair's agent and of an agent started from the agent bar goes
 * through here, so none can leave the skills out. A chat and a talk have no
 * role, and get no skills (docs/wiki/sessions.md).
 */
export function roleStartOptions({
  briefFile,
  skillsDir,
  model,
  effort
}: RoleStart): Pick<StartOptions, 'briefFile' | 'skillsDir' | 'model' | 'effort'> {
  return {
    briefFile,
    ...(skillsDir ? { skillsDir } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {})
  }
}
