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

/**
 * A led team's log as far as its approval (#507): `taskmaster-1` skipped the before step,
 * `worker-1` opened PR #12 and was handed the verdict, and `reviewer-1` approved it on
 * `aaa1111`. Every line carries `time`, so a line a test adds after them keeps its place.
 */
export function ledApproval(time: string): TeamEvent[] {
  const skip = agentEvent(time, 'taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
  return [
    skip,
    appEvent(time, 'request-done', {
      request: requestSource(skip.line),
      step: 'before',
      outcome: 'skipped',
      text: 'skipped the before step.'
    }),
    agentEvent(time, 'worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
    agentEvent(time, 'worker-1', 'waiting'),
    agentEvent(time, 'reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }),
    agentEvent(time, 'reviewer-1', 'waiting'),
    appEvent(time, 'handoff-delivered', { source: 'reviewer-1 verdict x', to: 'worker-1' })
  ]
}
