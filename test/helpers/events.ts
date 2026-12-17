// A team's events, a line of its log as the reader gives it, built for the tests that need them.

import type { RejectReason, TeamEvent } from '../../src/main/events/log'

/** An agent's line, whose role is its id up to the first dash: `worker` for `worker-1`. */
export function agentEvent(
  time: string,
  agent: string,
  type: string,
  fields: Record<string, unknown> = {},
  rejected: RejectReason | null = null
): Extract<TeamEvent, { kind: 'agent' }> {
  const role = agent.split('-')[0] ?? ''
  return { kind: 'agent', line: { time, agent, role, type, ...fields } as never, rejected }
}

/** A line the app wrote. */
export function appEvent(
  time: string,
  type: string,
  fields: Record<string, unknown> = {}
): Extract<TeamEvent, { kind: 'app' }> {
  return { kind: 'app', line: { time, by: 'app', type, ...fields } as never }
}
