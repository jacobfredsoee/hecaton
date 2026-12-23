// Parsing and checking the request command's arguments (#208), the way the
// report command's are checked. Pure, so every rule is unit tested. Messages
// say what to fix, because an agent reads them. An answer (#209) and a
// question for a librarian (#220) take their text on standard input, which
// is read only once the arguments are right. A choice (#432) takes its model
// and effort as flags, and a pick (#222) the name of the role it picks.

import { EFFORT_LEVELS, isEffort, type Effort } from '../shared/effort'
import {
  ANSWER_ON_STANDARD_INPUT,
  answerTextProblem,
  NAME,
  QUESTION_ON_STANDARD_INPUT,
  REQUEST_KINDS,
  REQUEST_STEPS,
  type AgentEventLine,
  type RequestStep
} from '../shared/events'
import { MODEL_NAME } from '../shared/models'
import { joinOr } from '../shared/pairs'
import { readFlags } from './command'
import { checkIdentity } from './report-args'

type RequestLine = Omit<AgentEventLine, 'time'> & { type: 'request' } & (
    | { request: 'start-step' | 'skip-step'; step: RequestStep }
    | { request: 'answer'; to: string; text: string }
    | { request: 'ask-librarian'; text: string }
    | { request: 'choose'; step: RequestStep; model?: string; effort?: Effort }
    | { request: 'pick'; step: RequestStep; name: string }
  )

export interface ParsedRequest {
  log: string
  line: RequestLine
}

const FLAGS = ['log', 'agent', 'role', 'token', 'step', 'to', 'model', 'effort', 'name'] as const

const STEP_LIST = joinOr(REQUEST_STEPS)

export const REQUEST_USAGE = `Usage: hecaton-request start-step    --step <${REQUEST_STEPS.join('|')}>
       hecaton-request skip-step     --step <${REQUEST_STEPS.join('|')}>
       hecaton-request answer        --to <agent id>   (the answer on standard input)
       hecaton-request ask-librarian                   (the question on standard input)
       hecaton-request choose        --step <${REQUEST_STEPS.join('|')}> --model <model> --effort <${EFFORT_LEVELS.join('|')}>
                                     (--model, --effort or both)
       hecaton-request pick          --step <${REQUEST_STEPS.join('|')}> --name <role>
                       --log <path> --agent <id> --role <role> --token <token>
Asks the app to start or skip a step of the issue's path, to give another
agent of the team your answer to its question, to ask a librarian a
question, to choose the model and effort of the agent at a step, or to pick
the role that runs a step, and prints the app's answer.`

/** What the command says when a request's text is not alone after it. */
const ON_STANDARD_INPUT: Readonly<Record<string, string>> = {
  answer: ANSWER_ON_STANDARD_INPUT,
  'ask-librarian': QUESTION_ON_STANDARD_INPUT
}

/**
 * Checks the arguments. Returns the request, or a message that says what to
 * fix. `input` reads standard input; it is called only for an answer or a
 * question whose arguments are right.
 */
export function parseRequestArgs(
  argv: readonly string[],
  input: () => string = () => ''
): ParsedRequest | { error: string } {
  const read = readFlags(argv, FLAGS)
  if ('error' in read) return read
  const { values, positionals } = read

  if (positionals.length === 0) {
    return { error: `Give a request first. Requests: ${REQUEST_KINDS.join(', ')}.` }
  }
  if (positionals.length > 1) {
    const hint = ON_STANDARD_INPUT[positionals[0] ?? '']
    return {
      error: `Give exactly one request, not ${positionals.map((p) => JSON.stringify(p)).join(' ')}.${hint ? ` ${hint}` : ''}`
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

  // Only a choice names a model or an effort (#432).
  if (request !== 'choose') {
    for (const flag of ['model', 'effort'] as const) {
      if (values.has(flag)) return { error: `${request} does not take --${flag}.` }
    }
  }
  // Only a pick names a role (#222).
  if (request !== 'pick' && values.has('name')) {
    return { error: `${request} does not take --name.` }
  }

  if (request === 'answer') {
    if (values.has('step')) return { error: 'answer does not take --step.' }
    const to = values.get('to')
    if (to === undefined) {
      return { error: '--to is required: the agent whose question you answer, such as worker-1.' }
    }
    if (!NAME.test(to)) {
      return { error: `--to must be an agent id, such as worker-1, not "${to}".` }
    }
    const text = input()
    const problem = answerTextProblem(text)
    if (problem) return { error: problem }
    return {
      log,
      line: { agent, role, type: 'request', request: 'answer', to, text, token }
    }
  }

  if (request === 'ask-librarian') {
    if (values.has('step')) return { error: 'ask-librarian does not take --step.' }
    if (values.has('to')) {
      return { error: 'ask-librarian does not take --to: the app starts the librarian.' }
    }
    const text = input()
    const problem = answerTextProblem(text, 'question')
    if (problem) return { error: problem }
    return {
      log,
      line: { agent, role, type: 'request', request: 'ask-librarian', text, token }
    }
  }

  if (values.has('to')) return { error: `${request} does not take --to.` }
  const step = values.get('step')
  if (step === undefined) return { error: `--step is required: ${STEP_LIST}.` }
  if (!(REQUEST_STEPS as readonly string[]).includes(step)) {
    return { error: `--step must be ${STEP_LIST}, not "${step}".` }
  }

  if (request === 'choose') {
    const choice = checkChoice(values.get('model'), values.get('effort'))
    if ('error' in choice) return choice
    return {
      log,
      line: { agent, role, type: 'request', request, step: step as RequestStep, ...choice, token }
    }
  }

  if (request === 'pick') {
    const name = values.get('name')
    if (name === undefined) {
      return { error: '--name is required: the role to pick, such as worker or game-dev.' }
    }
    if (!NAME.test(name)) {
      return { error: `--name must be a role's name, such as worker or game-dev, not "${name}".` }
    }
    return {
      log,
      line: { agent, role, type: 'request', request, step: step as RequestStep, name, token }
    }
  }

  return {
    log,
    line: {
      agent,
      role,
      type: 'request',
      request: request as 'start-step' | 'skip-step',
      step: step as RequestStep,
      token
    }
  }
}

/**
 * The model and effort of a choice (#432): at least one, the model an alias
 * or a full model name, the effort one of the levels. A part not given is
 * left out of the line.
 */
function checkChoice(
  model: string | undefined,
  effort: string | undefined
): { model?: string; effort?: Effort } | { error: string } {
  if (model === undefined && effort === undefined) {
    return { error: 'choose needs --model, --effort or both.' }
  }
  if (model !== undefined && !MODEL_NAME.test(model)) {
    return {
      error: `--model must be an alias such as sonnet, or a full model name such as claude-sonnet-5-5, not "${model}".`
    }
  }
  if (effort !== undefined && !isEffort(effort)) {
    return { error: `--effort must be ${joinOr(EFFORT_LEVELS)}, not "${effort}".` }
  }
  return {
    ...(model === undefined ? {} : { model }),
    ...(effort === undefined ? {} : { effort })
  }
}
