// Which model an agent runs on (#39), at which effort (#103), and which skills
// its brief names (#196). Pure.

import type { Effort } from '../../shared/effort'
import { SKILL_NAME, type RoleFacts } from './format'

export interface ModelSources {
  /** Chosen for this one agent, under an icon of the agent bar or when restarting it. */
  agent?: string | null
  /** The project's setting for the agent's role. */
  project?: string | null
  /** The role file's `model` fact. */
  roleFile?: string | null
}

/**
 * The model to start an agent on, strongest first: the choice for this agent,
 * the project's setting for its role, the role file. Null means your Claude
 * Code default: no --model is passed.
 */
export function chooseModel(sources: ModelSources): string | null {
  for (const value of [sources.agent, sources.project, sources.roleFile]) {
    const model = value?.trim()
    if (model) return model
  }
  return null
}

export interface EffortSources {
  /** Chosen for this one agent, under an icon of the agent bar or when restarting it. */
  agent?: Effort | null
  /** The project's setting for the agent's role. */
  project?: Effort | null
  /** The role file's `effort` fact. */
  roleFile?: Effort | null
}

/**
 * The effort to start an agent at, in the same order as the model: the choice
 * for this agent, the project's setting for its role, the role file. Null
 * means your Claude Code default: no --effort is passed.
 */
export function chooseEffort(sources: EffortSources): Effort | null {
  return sources.agent ?? sources.project ?? sources.roleFile ?? null
}

/** What `chooseSkills` reads of a project's settings: the more skills per role. */
export interface SkillSettings {
  roleSkills?: Readonly<Record<string, readonly string[]>>
}

/**
 * The skills a role's brief names in a project (#196, decision 41): the role
 * file's own first, then the project's more skills for the role, each name
 * once. Every place that fills in a brief for a role uses it, so no brief can
 * miss the project's skills. A saved name that is not a skill name, from a
 * hand edit of the file, is left out, so it can never reach a brief.
 */
export function chooseSkills(
  role: Pick<RoleFacts, 'name' | 'skills'>,
  settings: SkillSettings | null | undefined
): string[] {
  const saved = settings?.roleSkills
  // A role named `constructor` is never read off the prototype.
  const more = saved && Object.hasOwn(saved, role.name) ? (saved[role.name] ?? []) : []
  return [...new Set([...role.skills, ...more.filter((name) => SKILL_NAME.test(name))])]
}
