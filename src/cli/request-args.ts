// Parsing and checking the request command's arguments (#208), the way the
// report command's are checked. Pure, so every rule is unit tested. Messages
// say what to fix, because an agent reads them.

import {
  REQUEST_KINDS,
  REQUEST_STEPS,
  type AgentEventLine,
  type RequestKind,
  type RequestStep
} from '../shared/events'
import { checkIdentity, readFlags } from './report-args'

export interface ParsedRequest {
  log: string
  line: Omit<AgentEventLine, 'time'> & { type: 'request'; request: RequestKind; step: RequestStep }
}

const FLAGS = ['log', 'agent', 'role', 'token', 'step'] as const

const STEP_LIST = `${REQUEST_STEPS.slice(0, -1).join(', ')} or ${REQUEST_STEPS.at(-1)}`

export const REQUEST_USAGE = `Usage: hecaton-request start-step --step <${REQUEST_STEPS.join('|')}>
       hecaton-request skip-step  --step <${REQUEST_STEPS.join('|')}>
                       --log <path> --agent <id> --role <role> --token <token>
Asks the app to start or skip a step of the issue's path, and prints its answer.`

/** Checks the arguments. Returns the request, or a message that says what to fix. */
export function parseRequestArgs(argv: readonly string[]): ParsedRequest | { error: string } {
  const read = readFlags(argv, FLAGS)
  if ('error' in read) return read
  const { values, positionals } = read

  if (positionals.length === 0) {
    return { error: `Give a request first. Requests: ${REQUEST_KINDS.join(', ')}.` }
  }
  if (positionals.length > 1) {
    return {
      error: `Give exactly one request, not ${positionals.map((p) => JSON.stringify(p)).join(' ')}.`
    }
  }
  const request = positionals[0] ?? ''
  if (request === 'merge') return { error: 'The app merges. A merge is never a request.' }
  if (!(REQUEST_KINDS as readonly string[]).includes(request)) {
    return { error: `Unknown request "${request}". Requests: ${REQUEST_KINDS.join(', ')}.` }
  }

  const identity = checkIdentity(values)
  if ('error' in identity) return identity
  const { log, agent, role, token } = identity

  const step = values.get('step')
  if (step === undefined) return { error: `--step is required: ${STEP_LIST}.` }
  if (!(REQUEST_STEPS as readonly string[]).includes(step)) {
    return { error: `--step must be ${STEP_LIST}, not "${step}".` }
  }

  return {
    log,
    line: {
      agent,
      role,
      type: 'request',
      request: request as RequestKind,
      step: step as RequestStep,
      token
    }
  }
}
