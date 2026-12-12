// Which model an agent runs on (#39), and at which effort (#103). Pure.

import type { Effort } from '../../shared/effort'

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
