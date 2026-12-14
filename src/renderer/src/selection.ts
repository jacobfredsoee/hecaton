import type { AgentSelection } from './agents/AgentsPane'

/** A terminal shown in the middle: an agent, the trust terminal or a development terminal. */
export type Selection = AgentSelection | { kind: 'dev'; terminalId: string }

/**
 * A choice kept per project, by project id: the issue shown in the middle
 * (#85), or the terminal shown there (#189). Kept while the app runs, not
 * across restarts.
 */
export type PerProject<T> = Readonly<Record<string, T>>

/**
 * The key for the window with no project: development terminals can be shown
 * then too. No project id is empty.
 */
export const NO_PROJECT = ''

/**
 * `current` with the project's choice set to `value`, or cleared with null.
 * Every other project keeps its own.
 */
export function withChoice<T>(
  current: PerProject<T>,
  projectId: string,
  value: T | null
): PerProject<T> {
  const next = { ...current }
  if (value === null) delete next[projectId]
  else next[projectId] = value
  return next
}
