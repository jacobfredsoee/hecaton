// Which model an agent runs on (#39). Pure.

export interface ModelSources {
  /** Chosen for this one agent, in New agent or when restarting it. */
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
