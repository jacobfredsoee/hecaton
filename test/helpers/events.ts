// A team's events, a line of its log as the reader gives it, built for the tests that need them.

import type { RejectReason, TeamEvent } from '../../src/main/events/log'
import { requestSource } from '../../src/shared/events'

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

/**
 * The lead asking a librarian (#220): its `ask-librarian` request, and the app's `request-done` that
 * started `librarian-q1` with the question saved in `message`. Both lines carry `time`.
 */
export function askedLibrarian(
  time: string,
  text: string,
  message = '001-taskmaster-1-to-librarian-q1.md'
): [Extract<TeamEvent, { kind: 'agent' }>, Extract<TeamEvent, { kind: 'app' }>] {
  const request = agentEvent(time, 'taskmaster-1', 'request', { request: 'ask-librarian', text })
  return [
    request,
    appEvent(time, 'request-done', {
      request: requestSource(request.line),
      outcome: 'asked-librarian',
      agent: 'librarian-q1',
      fromRole: 'taskmaster',
      message,
      text: `asked librarian-q1 the question in ${message}.`
    })
  ]
}
