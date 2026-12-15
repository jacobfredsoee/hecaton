// Bringing the before step into a running team (#207, design section 11):
// start the team's agent at before with its first prompt, or bring the one it
// has back with a typed line. Pure, like decideTeam, which asks it at the
// round limit; the executor in service.ts starts the agent or types the line,
// then writes `planning-started`. The reason picks the first prompt and the
// line, so #208 and #211, which bring the before step in for reasons of their
// own, use the same decision.

import { planningKickoff, planningLine, type PlanningReason } from '../roles/builtin'
import { UNLISTED_GRACE_MS } from './describe'
import type { TeamAgentFacts } from './team'

export interface PlanningInput {
  reason: PlanningReason
  /**
   * The report that calls for the round, as `<agent> <type> <time>`: at the
   * round limit, the verdict that reached it. It names the round, as a
   * source names a hand-off.
   */
  source: string
  issueKey: string
  /**
   * Whether this planning round has begun: the app wrote `planning-started`
   * for it. Then there is nothing to start or type, only an agent to watch.
   */
  begun: boolean
  /** The team's agent at the before step, if it has one. */
  agent: TeamAgentFacts | undefined
  /** False until the session list has loaded once: until then no session counts as stopped. */
  sessionsKnown: boolean
  now: number
}

export type PlanningStep =
  /** Start the agent: the one the team has, by its id, or a new one when null. */
  | {
      type: 'start'
      agentId: string | null
      kickoff: string
      reason: PlanningReason
      source: string
    }
  /** Type the line into the agent's idle session. */
  | {
      type: 'type'
      agentId: string
      sessionId: string
      line: string
      reason: PlanningReason
      source: string
    }
  /** Nothing to do now: its session is at work, or not known yet. */
  | { type: 'wait' }
  /** The round waits for the agent, but its session is stopped or gone: it needs you. */
  | { type: 'stopped' | 'gone'; role: string }

export function decidePlanning(input: PlanningInput): PlanningStep {
  const { agent, reason, source } = input
  if (!input.begun && !agent?.sessionId) {
    return {
      type: 'start',
      agentId: agent?.id ?? null,
      kickoff: planningKickoff(reason, input.issueKey),
      reason,
      source
    }
  }
  if (!agent?.sessionId || !input.sessionsKnown || agent.session === null) return { type: 'wait' }
  if (agent.session === 'unlisted') {
    // Not listed yet, just after its start, it counts as working.
    const missingFor = agent.startedAt === null ? Infinity : input.now - agent.startedAt
    return missingFor >= UNLISTED_GRACE_MS ? { type: 'gone', role: agent.role } : { type: 'wait' }
  }
  if (agent.session.status === null) return { type: 'stopped', role: agent.role }
  if (!input.begun && agent.session.status === 'idle') {
    return {
      type: 'type',
      agentId: agent.id,
      sessionId: agent.sessionId,
      line: planningLine(reason),
      reason,
      source
    }
  }
  return { type: 'wait' }
}
