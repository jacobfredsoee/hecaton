// Requests (#208, docs/wiki/requests.md and docs/wiki/request-command.md): an
// agent asks the app to start or skip a step of the issue's path with the
// request command, or to give another agent of the team its answer as a message
// file (#209), or to ask a librarian a question (#220), and the app answers
// each request once, with a line of its own in the same log. Pure, like
// decideTeam: it takes what is known and returns the answers, and the executor
// in service.ts carries out those it accepts and writes every answer. The rules
// are checked in order, and the first that fails refuses the request with its
// reason. Decided by the steps of the team's agents and the facts of the
// project's roles, never by a role's name; a reason names a role by its title.
// The after step (#219) is started or skipped by three rules of its own: a role
// is on at it, it is due, and its agent was not started yet. In a project that
// lets it, the lead chooses the model and effort of the agent at a step whose
// role the project leaves at Default, before that agent first starts (#432).
// It picks the role that runs a step, the built-in role or a project role at
// it, also before that step's agent first starts (#222).
// Only the role that leads the issue makes requests, with one exception
// (#220): a librarian started for a question sends its answer to the agent
// that asked it, once.

import { isEffort, type Effort } from '../../shared/effort'
import {
  answerTextProblem,
  NAME,
  requestSource,
  type AppEventLine,
  type RequestStep
} from '../../shared/events'
import { choiceText, MODEL_NAME } from '../../shared/models'
import { inTimeOrder, type TeamEvent } from '../events/log'
import { pastGrace } from './describe'
import { ASKED_LIBRARIAN, questionLibrarians, type AskedLibrarian } from './librarian'
import { messageFileName, nextMessageNumber, type MessageFile } from './messages'
import type { Step } from '../roles/format'
import type { TeamAgentFacts } from './team'

export interface RequestAgent extends TeamAgentFacts {
  /** Its role's title, which a reason names it by. */
  title: string
}

/**
 * The role at a step a choice is for (#432): the role of the team's agent at
 * the step, else the role the project has on there, with its title and
 * whether the project sets its model and its effort.
 */
export interface StepChoice {
  role: string
  title: string
  modelSet: boolean
  effortSet: boolean
}

/**
 * A role of the project, as a pick of the lead's reads it (#222): its name,
 * its title, its step, and whether the project has it on.
 */
export interface PickRole {
  name: string
  title: string
  step: Step | null
  on: boolean
}

/**
 * What a pick of the lead's may be (#222): the title of the role the team
 * runs at each step, its agent's there, else the role it would add there,
 * and every role the project has, by name.
 */
export interface Picking {
  /** A step missing here has no role in the team and none on in the project. */
  steps: Partial<Record<RequestStep, string>>
  roles: PickRole[]
}

export interface RequestState {
  /** Whether the team is running. A merged team's log is read until it is cleaned up. */
  running: boolean
  agents: RequestAgent[]
  events: TeamEvent[]
  /**
   * The title of the role the project has on at each step, by its role
   * switches as they are now. A step missing here has no role on.
   */
  stepRoles: Partial<Record<RequestStep, string>>
  /**
   * The role a question is asked of (#220): the one the project has on that
   * is read-only when started from the agent bar, by its facts, with its
   * title. Null when the project has none on.
   */
  questionRole: { name: string; title: string } | null
  /**
   * What a choice of the lead's may be for (#432): null when the project does
   * not let it choose, else the role at each step that has one.
   */
  choosing: Partial<Record<RequestStep, StepChoice>> | null
  /** What a pick of the lead's may be (#222). */
  picking: Picking
  /** How far the issue's path has come, as decideTeam says. */
  reached: { review: boolean; after: boolean }
  /** False until the session list has loaded once: until then no agent is known to be at rest. */
  sessionsKnown: boolean
  now: number
}

export type RequestAnswer =
  | { type: 'refuse'; source: string; reason: string }
  /**
   * Start the step's agent: the team's, by its id, or with null, the role
   * the project has on at the step, added to the team.
   */
  | { type: 'start'; source: string; step: RequestStep; agentId: string | null }
  /**
   * Bring the team's agent at the step back: resume its session if it is
   * stopped, then type the line that sends the issue back to it once it is
   * idle, as a hand-off.
   */
  | {
      type: 'bring-back'
      source: string
      step: RequestStep
      agentId: string
      title: string
      sessionId: string
      stopped: boolean
    }
  /** Record that the lead left the step out. */
  | { type: 'skip'; source: string; step: RequestStep }
  /**
   * Save an answer to another agent's open question as this message file
   * (#209). The line that tells that agent to read it is a hand-off.
   */
  | { type: 'answer'; source: string; message: MessageFile }
  /**
   * Save the lead's question as this message file, and start a read-only
   * agent of the role a question is asked of as `agentId`, with the line that
   * names the file as its first prompt (#220).
   */
  | { type: 'ask-librarian'; source: string; agentId: string; role: string; message: MessageFile }
  /**
   * Keep the lead's choice of a model, an effort or both for the role at the
   * step (#432), by its name, for that role's agent from its first start.
   */
  | {
      type: 'choose'
      source: string
      step: RequestStep
      role: string
      title: string
      choice: { model?: string; effort?: Effort }
    }
  /**
   * Keep the lead's pick of the role that runs the step (#222), by its name:
   * it takes the place of the role there for the issue, from that step's
   * first start.
   */
  | { type: 'pick'; source: string; step: RequestStep; role: string; title: string }

type AgentEvent = Extract<TeamEvent, { kind: 'agent' }>

/** The steps that can be skipped: the before step (#208), and the after step (#219). */
const SKIPPABLE: readonly RequestStep[] = ['before', 'after']

/**
 * The answers to the team's requests that have none in the log yet, oldest
 * first. A request whose answer needs the session list waits, with those
 * after it, until the list has loaded: the answers keep the requests' order.
 * Within one run, a step started or brought back counts as at work, so a
 * second request for it is refused.
 */
export function decideRequests(state: RequestState): RequestAnswer[] {
  const answered = new Set<string>()
  for (const event of state.events) {
    const { request } = event.line as Record<string, unknown>
    if (event.kind === 'app' && isAnswer(event.line) && typeof request === 'string') {
      answered.add(request)
    }
  }
  const requests = inTimeOrder(state.events).filter(
    (event): event is AgentEvent =>
      event.kind === 'agent' &&
      event.line.type === 'request' &&
      !answered.has(requestSource(event.line))
  )

  const answers: RequestAnswer[] = []
  /** The steps started or brought back in this run, and the title of their agent. */
  const taken = new Map<RequestStep, string>()
  /** The number the next message file saved gets (#209). */
  let number = nextMessageNumber(state.events)
  /** The librarians started for a question, from the log (#220). */
  const librarians = questionLibrarians(state.events)
  for (const event of requests) {
    const answer = decideOne(event, state, { taken, number, librarians, answers })
    if (answer === 'wait') break
    if (answer.type === 'answer' || answer.type === 'ask-librarian') number++
    if (answer.type === 'start') {
      const agent = state.agents.find((candidate) => candidate.id === answer.agentId)
      taken.set(answer.step, agent?.title ?? state.stepRoles[answer.step] ?? answer.step)
    } else if (answer.type === 'bring-back') {
      taken.set(answer.step, answer.title)
    }
    answers.push(answer)
  }
  return answers
}

/** What a run has decided so far, for the requests after it. */
interface Run {
  /** The steps started or brought back in this run, and the title of their agent. */
  taken: ReadonlyMap<RequestStep, string>
  /** The number the next message file saved gets (#209). */
  number: number
  /** The librarians started for a question, from the log (#220). */
  librarians: ReadonlyMap<string, AskedLibrarian>
  /** The answers given in this run so far, oldest first. */
  answers: readonly RequestAnswer[]
}

function decideOne(event: AgentEvent, state: RequestState, run: Run): RequestAnswer | 'wait' {
  const { line } = event
  const source = requestSource(line)
  const refuse = (reason: string): RequestAnswer => ({ type: 'refuse', source, reason })

  if (event.rejected !== null) return refuse('The token or role of the request does not match.')
  if (!state.running) return refuse('The team is not running.')
  // The one exception (#220): a librarian started for a question answers it.
  const librarian = run.librarians.get(line.agent)
  if (librarian) return decideLibrarianAnswer(event, state, librarian, run, refuse)
  const asker = state.agents.find((agent) => agent.id === line.agent)
  if (asker?.step !== 'lead')
    return refuse('Only the role that leads the issue can make a request.')
  if (line.request === 'answer') return decideAnswer(event, state, run.number, refuse)
  if (line.request === 'ask-librarian') return decideAsk(event, state, run, refuse)
  if (line.request === 'choose') return decideChoose(event, state, asker.title, run.taken, refuse)
  if (line.request === 'pick') return decidePick(event, state, run.taken, refuse)
  const { request, step } = line
  if (request === undefined || step === undefined) {
    return refuse('A request names what it asks for and its step.')
  }
  if (request === 'skip-step' && !SKIPPABLE.includes(step)) {
    return refuse(`The ${step} step cannot be skipped.`)
  }
  if (step === 'after') {
    const reason = afterStepRefusal(state, run.taken)
    if (reason !== null) return refuse(reason)
  }
  // A step with no role on is left out all the same, so skipping it is
  // allowed: the lead's team goes on to build in a project with no role at
  // before on (#211). Only a start needs a role there.
  if (request === 'skip-step') return { type: 'skip', source, step }
  if (state.stepRoles[step] === undefined) {
    return refuse(`This project has no role on at the ${step} step.`)
  }
  return decideStart(step, source, state, run.taken, refuse)
}

/**
 * The rules of a choice (#432), after the lead's, in order: it names its step
 * and a model, an effort or both; the project lets the lead choose; the model
 * is a model and the effort a level, checked again here for a line not
 * written by the command; a role is on at the step; the project leaves what
 * is chosen at Default for that role; and the agent at the step was never
 * started, before or in this run. A choice is for one step, so the lead's own
 * model and effort are never chosen: no request names the lead step.
 */
function decideChoose(
  event: AgentEvent,
  state: RequestState,
  lead: string,
  taken: ReadonlyMap<RequestStep, string>,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer {
  const { step, model, effort } = event.line
  if (step === undefined || (model === undefined && effort === undefined)) {
    return refuse('A choice names its step and a model, an effort or both.')
  }
  if (state.choosing === null) {
    return refuse(`This project does not let the ${lead} choose models and effort.`)
  }
  if (model !== undefined && !MODEL_NAME.test(model)) return refuse(`Not a model: ${model}.`)
  if (effort !== undefined && !isEffort(effort)) return refuse(`Not an effort level: ${effort}.`)
  const at = state.choosing[step]
  if (at === undefined) return refuse(`This project has no role on at the ${step} step.`)
  if (model !== undefined && at.modelSet) {
    return refuse(`The ${at.title}'s model is set in this project.`)
  }
  if (effort !== undefined && at.effortSet) {
    return refuse(`The ${at.title}'s effort is set in this project.`)
  }
  const started =
    taken.has(step) || state.agents.some((agent) => agent.step === step && agent.sessionId !== null)
  if (started) {
    return refuse(
      `The ${at.title} was already started. A choice counts only before its first start.`
    )
  }
  return {
    type: 'choose',
    source: requestSource(event.line),
    step,
    role: at.role,
    title: at.title,
    choice: {
      ...(model === undefined ? {} : { model }),
      ...(effort === undefined ? {} : { effort })
    }
  }
}

/**
 * The rules of a pick (#222), after the lead's, in order: it names its step
 * and a role; the team has a role at the step; the role is one of the
 * project's; it is at that step; it is on; and the agent at the step was
 * never started, before or in this run. The built-in role at the step can be
 * picked too, which keeps it there. No request names the lead step, so the
 * role that leads the issue is never picked.
 */
function decidePick(
  event: AgentEvent,
  state: RequestState,
  taken: ReadonlyMap<RequestStep, string>,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer {
  const { step, name } = event.line
  if (step === undefined || name === undefined) {
    return refuse('A pick names its step and a role.')
  }
  const at = state.picking.steps[step]
  if (at === undefined) return refuse(`This project has no role on at the ${step} step.`)
  const role = state.picking.roles.find((candidate) => candidate.name === name)
  if (!role) return refuse(`This project has no role named ${name}.`)
  if (role.step !== step) {
    return refuse(
      role.step === null
        ? `The ${role.title} is at no step of an issue's path.`
        : `The ${role.title} works at the ${role.step} step, not the ${step} step.`
    )
  }
  if (!role.on) return refuse(`The ${role.title} is off in this project.`)
  const started =
    taken.has(step) || state.agents.some((agent) => agent.step === step && agent.sessionId !== null)
  if (started) {
    return refuse(`The ${at} was already started. A pick counts only before its first start.`)
  }
  return {
    type: 'pick',
    source: requestSource(event.line),
    step,
    role: role.name,
    title: role.title
  }
}

/**
 * The rules of a question for a librarian (#220), after the lead's: its text
 * is a question, checked again here for a line not written by the command,
 * the project has a role on that is read-only from the agent bar, and no
 * agent of that role is at work in the team, one started in this run
 * included. Its new agent is `<role>-q<n>`, numbered past the team's others.
 */
function decideAsk(
  event: AgentEvent,
  state: RequestState,
  run: Run,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer | 'wait' {
  const { line } = event
  if (line.text === undefined) return refuse('A question for a librarian holds its text.')
  const problem = answerTextProblem(line.text, 'question')
  if (problem) return refuse(problem)
  const role = state.questionRole
  if (role === null) return refuse('This project has no librarian on.')
  const busy = `A ${role.title} is already at work on this issue.`
  if (run.answers.some((answer) => answer.type === 'ask-librarian')) return refuse(busy)
  const ofRole = state.agents.filter((agent) => agent.role === role.name)
  if (!state.sessionsKnown && ofRole.some((agent) => agent.sessionId !== null)) return 'wait'
  if (ofRole.some((agent) => atWork(agent, state.now))) return refuse(busy)

  const numbers = state.agents.map((agent) => /-q(\d+)$/.exec(agent.id)?.[1]).map(Number)
  const agentId = `${role.name}-q${Math.max(0, ...numbers.filter(Number.isInteger)) + 1}`
  return {
    type: 'ask-librarian',
    source: requestSource(line),
    agentId,
    role: role.name,
    message: {
      name: messageFileName(run.number, line.agent, agentId),
      from: { agent: line.agent, role: line.role },
      to: { agent: agentId, role: role.name },
      time: line.time,
      question: null,
      text: line.text
    }
  }
}

/**
 * The one request a librarian started for a question may make (#220): an
 * answer to the agent that asked it, once. Every other request of it is
 * refused, and so is an answer to anyone else. The answer needs no open
 * question of that agent: the accepted request that started the librarian
 * is what allows it.
 */
function decideLibrarianAnswer(
  event: AgentEvent,
  state: RequestState,
  librarian: AskedLibrarian,
  run: Run,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer {
  const { line } = event
  if (line.request !== 'answer')
    return refuse('An agent started for a question can only answer it.')
  const { to, text } = line
  if (to === undefined || !NAME.test(to) || text === undefined) {
    return refuse('An answer names the agent it is for and holds its text.')
  }
  const problem = answerTextProblem(text)
  if (problem) return refuse(problem)
  if (to !== librarian.by) {
    return refuse(
      `An agent started for a question can only answer ${librarian.by}, which asked it.`
    )
  }
  const again = run.answers.some(
    (answer) => answer.type === 'answer' && answer.message.from.agent === line.agent
  )
  if (librarian.answered !== null || again) {
    return refuse('An agent started for a question answers it once.')
  }
  const target = state.agents.find((agent) => agent.id === to)
  if (!target) return refuse(`${to} is not an agent of this team.`)
  return {
    type: 'answer',
    source: requestSource(line),
    message: {
      name: messageFileName(run.number, line.agent, to),
      from: { agent: line.agent, role: line.role },
      to: { agent: to, role: target.role },
      time: line.time,
      question: librarian.question,
      text
    }
  }
}

/**
 * The two rules of an answer (#209): it is for another agent of the team,
 * and that agent has an open question, its latest report being `needs-you`,
 * asked before the answer was sent. The text is checked again here, for a
 * line not written by the command.
 */
function decideAnswer(
  event: AgentEvent,
  state: RequestState,
  number: number,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer {
  const { line } = event
  const { to, text } = line
  if (to === undefined || !NAME.test(to) || text === undefined) {
    return refuse('An answer names the agent it is for and holds its text.')
  }
  const problem = answerTextProblem(text)
  if (problem) return refuse(problem)
  if (to === line.agent) return refuse('An agent cannot answer its own question.')
  const target = state.agents.find((agent) => agent.id === to)
  if (!target) return refuse(`${to} is not an agent of this team.`)
  const question = openQuestion(state.events, to, line.time)
  if (question === null) return refuse(`${to} has no open question.`)
  return {
    type: 'answer',
    source: requestSource(line),
    message: {
      name: messageFileName(number, line.agent, to),
      from: { agent: line.agent, role: line.role },
      to: { agent: to, role: target.role },
      time: line.time,
      question,
      text
    }
  }
}

/**
 * The agent's open question for an answer sent at `sentAt`: what it asked in
 * its latest report, when that report is `needs-you` and came before the
 * answer. Null when it has none. Any later report closes it, also one made
 * while the answer waited to be read, so a line never points an agent that
 * has gone on at an answer it no longer needs.
 */
function openQuestion(
  events: readonly TeamEvent[],
  agentId: string,
  sentAt: string
): string | null {
  const latest = inTimeOrder(events)
    .filter(
      (event): event is AgentEvent =>
        event.kind === 'agent' &&
        event.rejected === null &&
        event.line.agent === agentId &&
        event.line.type !== 'request'
    )
    .at(-1)?.line
  if (latest?.type !== 'needs-you' || latest.time > sentAt) return null
  return latest.question ?? ''
}

/**
 * The three rules of a request to start or skip the after step (#219), in
 * order: the project has a role on at it, the pull request is approved and
 * signed off, and no agent at it was started, before or in this run. Null
 * when all three hold.
 */
function afterStepRefusal(
  state: RequestState,
  taken: ReadonlyMap<RequestStep, string>
): string | null {
  if (state.stepRoles.after === undefined) return 'This project has no role on at the after step.'
  if (!state.reached.after) {
    return 'There is nothing to decide yet. The pull request is not approved and signed off.'
  }
  const started =
    taken.get('after') ??
    state.agents.find((agent) => agent.step === 'after' && agent.sessionId !== null)?.title
  return started === undefined ? null : `The ${started} was already started on this pull request.`
}

/** The last two rules, for a request to start a step, and what starting it means. */
function decideStart(
  step: RequestStep,
  source: string,
  state: RequestState,
  taken: ReadonlyMap<RequestStep, string>,
  refuse: (reason: string) => RequestAnswer
): RequestAnswer | 'wait' {
  // The path reaches the review step once a pull request is reported. The
  // after step has its own rule for it (#219).
  if (step === 'review' && !state.reached.review) {
    return refuse(`The turn of the ${step} step has not come.`)
  }

  const atStep = state.agents.filter((agent) => agent.step === step)
  const takenBy = taken.get(step)
  if (takenBy !== undefined) return refuse(`The ${takenBy} is already at work on this issue.`)
  if (!state.sessionsKnown && atStep.some((agent) => agent.sessionId !== null)) return 'wait'
  const working = atStep.find((agent) => atWork(agent, state.now))
  if (working) return refuse(`The ${working.title} is already at work on this issue.`)

  const agent = atStep[0]
  if (!agent?.sessionId) return { type: 'start', source, step, agentId: agent?.id ?? null }
  return {
    type: 'bring-back',
    source,
    step,
    agentId: agent.id,
    title: agent.title,
    sessionId: agent.sessionId,
    stopped: agent.session !== 'unlisted' && agent.session?.status === null
  }
}

/**
 * Whether an agent is at work: its session busy or on a permission prompt,
 * or just started and not listed yet. One that is idle, stopped or gone is
 * not, and can be brought back.
 */
function atWork(agent: TeamAgentFacts, now: number): boolean {
  if (!agent.sessionId || agent.session === null) return false
  if (agent.session === 'unlisted') {
    return !pastGrace(agent.startedAt, now)
  }
  return agent.session.status !== null && agent.session.status !== 'idle'
}

function isAnswer(line: AppEventLine): boolean {
  return line.type === 'request-done' || line.type === 'request-refused'
}

/** What the app did for a request it carried out, as its `request-done` line holds it. */
export interface RequestDone {
  /** The request it answers, as `<agent> request <time>`. */
  request: string
  /**
   * The step started, brought back, skipped, chosen or picked for. An answer,
   * or a question, has none.
   */
  step?: RequestStep
  outcome:
    | 'started'
    | 'brought-back'
    | 'skipped'
    | 'answered'
    | typeof ASKED_LIBRARIAN
    | 'chose'
    | 'picked'
  /**
   * The agent started or brought back, the agent an answer is for, or the
   * librarian started for a question (#220).
   */
  agent?: string
  /**
   * For an answer (#209), or a question for a librarian (#220): the role of
   * the agent that sent it, and its message file's name.
   */
  fromRole?: string
  message?: string
  /** For a choice (#432): the model and the effort chosen, each when it was. */
  model?: string
  effort?: Effort
  /** For a pick (#222): the name of the role picked. */
  role?: string
  /** What the request command prints after "Done: ". */
  text: string
}

/**
 * The `request-done` line for an answer the app carried out. `agent` is the
 * agent it started or brought back, with its role's title.
 */
export function requestDone(
  answer: Exclude<RequestAnswer, { type: 'refuse' }>,
  agent: { id: string; title: string } | null
): RequestDone {
  if (answer.type === 'answer') {
    const { message } = answer
    return {
      request: answer.source,
      outcome: 'answered',
      agent: message.to.agent,
      fromRole: message.from.role,
      message: message.name,
      text: `saved ${message.name} for ${message.to.agent}.`
    }
  }
  if (answer.type === 'ask-librarian') {
    const { message } = answer
    return {
      request: answer.source,
      outcome: ASKED_LIBRARIAN,
      agent: answer.agentId,
      fromRole: message.from.role,
      message: message.name,
      text: `asked ${answer.agentId} the question in ${message.name}.`
    }
  }
  if (answer.type === 'choose') {
    return {
      request: answer.source,
      step: answer.step,
      outcome: 'chose',
      ...answer.choice,
      text: `chose ${choiceText(answer.choice)} for the ${answer.title}.`
    }
  }
  if (answer.type === 'pick') {
    return {
      request: answer.source,
      step: answer.step,
      outcome: 'picked',
      role: answer.role,
      text: `picked ${answer.title} for the ${answer.step} step.`
    }
  }
  const { source: request, step } = answer
  switch (answer.type) {
    case 'skip':
      return { request, step, outcome: 'skipped', text: `skipped the ${step} step.` }
    case 'start':
      return {
        request,
        step,
        outcome: 'started',
        ...(agent ? { agent: agent.id } : {}),
        text: `started the ${step} step.`
      }
    case 'bring-back':
      return {
        request,
        step,
        outcome: 'brought-back',
        agent: answer.agentId,
        text: `sent the issue back to the ${answer.title}.`
      }
  }
}

/**
 * The agent a `request-done` line says was brought back, and the request
 * that did it, for the hand-off that tells it so. Null for any other line.
 */
export function broughtBack(line: AppEventLine): { request: string; agent: string } | null {
  const { request, agent, outcome } = line
  if (line.type !== 'request-done' || outcome !== 'brought-back') return null
  return typeof request === 'string' && typeof agent === 'string' ? { request, agent } : null
}
