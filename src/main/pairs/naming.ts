// Names for a pair's sessions and agents: design section 9.

import { slugify } from '../../shared/slug'

/** `hecaton-<project>-<repo>-<number>-<role>`, lower case. */
export function pairSessionName(
  projectId: string,
  repo: string,
  issueNumber: number,
  role: string
): string {
  return `hecaton-${projectId}-${slugify(repo, 40) || 'repo'}-${issueNumber}-${role}`
}

/** The agent id within its team, such as `worker-1`. */
export function agentId(role: string, index: number): string {
  return `${role}-${index}`
}
