// A team's questions (#213, decision 30): where each question an agent asked
// with `needs-you` stands. Pure, and the one rule for it: describePair, which
// shows the questions and the badges that say what needs you, and
// decideTeam, which types the line into the lead, both read `teamQuestions`,
// so they always agree. Worked out from the log, the lead's session and the
// time, by role facts, never by the names taskmaster and planner.
//
// When it is asked, a question goes to the team's agent at the lead step,
// unless the lead asks it itself, or the agent that asks is at the before
// step: the planner talks to you, that is its job. In a team with no lead it
// comes to you, as before. The lead makes one of three moves, each read from
// the log: an answer (#209) saved for the agent that asked; a start of the
// before step or bringing its agent back (#212), which sends the questions
// with it to planning; or a `needs-you` report of its own, which passes them
// on to you with its note. A question with the lead comes to you all the
// same when the lead cannot act, its session stopped or gone or its latest
// line a failure, and when the lead sat idle for the wait of a silent lead
// (#212) after the line that told it of the question. A question is closed
// when the agent that asked reports again.

import { requestSource } from '../../shared/events'
import type { QuestionState, TeamQuestion } from '../../shared/pairs'
import { inTimeOrder, type TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { pastGrace } from './describe'
import { silentSince } from './lead'
import { savedAnswer } from './messages'
import { bringsInBefore } from './rounds'

export interface QuestionAgent {
  id: string
  role: string
  step: Step | null
  /**
   * Its session as the session list reports it; `unlisted` when it was
   * started but is not in the list; `unknown` while the list has not loaded;
   * null when it was never started.
   */
  session: { status: string | null } | 'unlisted' | 'unknown' | null
  /** When its session was started, in milliseconds. */
  startedAt: number | null
}

export interface QuestionsInput {
  agents: readonly QuestionAgent[]
  events: readonly TeamEvent[]
  now: number
  /** How long the lead may sit idle after its line before the question comes to you: SILENT_AFTER_MS unless a test shortens it. */
  waitMs?: number
}

/** A question, with what decideTeam needs besides what is shown. */
export interface QuestionEntry extends TeamQuestion {
  /** The report that asked it, as `<agent> needs-you <time>`: the source of the lead's line. */
  source: string
  /** When the lead sent it to planning: the time of the app's answer to that request. Else null. */
  sentToPlanningAt: string | null
}

export interface TeamQuestions {
  /** Every question, oldest first. */
  questions: QuestionEntry[]
  /**
   * What the lead's `needs-you` is, while it is the lead's latest line:
   * `passing` while it passes teammates' questions on and one of them is
   * still open, so its badge says "passed to you"; `passed` once they are
   * all closed, which closes it with them. Null when it is the lead's own
   * question, or the lead has none.
   */
  lead: 'passing' | 'passed' | null
}

/** Where each of the team's questions stands. */
export function teamQuestions(input: QuestionsInput): TeamQuestions {
  const lead = input.agents.find((agent) => agent.step === 'lead') ?? null
  const stepOf = (id: string): Step | null =>
    input.agents.find((agent) => agent.id === id)?.step ?? null
  const questions: QuestionEntry[] = []
  /** Each agent's open question, by its id. */
  const open = new Map<string, QuestionEntry>()
  /** When the lead's line about a question was typed, by the question's source. */
  const typedAt = new Map<string, number>()
  /** The text of each answer, by the request that sent it (#209). */
  const answers = new Map<string, string>()
  /** The questions the lead's latest `needs-you` passed on, while it is its latest line. */
  let passedOn: QuestionEntry[] | null = null
  let leadFailed = false

  const close = (agentId: string): void => {
    const entry = open.get(agentId)
    if (entry) entry.open = false
    open.delete(agentId)
  }

  for (const event of inTimeOrder(input.events)) {
    if (event.kind === 'app') {
      const { line } = event
      const { source, to } = line
      if (line.type === 'handoff-delivered' && to === lead?.id && typeof source === 'string') {
        if (!typedAt.has(source)) typedAt.set(source, Date.parse(line.time))
      }
      const saved = savedAnswer(line)
      const entry = saved ? open.get(saved.agent) : undefined
      if (saved && entry) {
        entry.state = 'answered'
        entry.note = { role: saved.fromRole, text: answers.get(saved.request) ?? '' }
      } else if (lead !== null && bringsInBefore(line)) {
        for (const asked of open.values()) {
          if (asked.lead === null || (asked.state !== 'with-lead' && asked.state !== 'passed-on'))
            continue
          asked.state = 'sent-to-planning'
          asked.note = null
          asked.sentToPlanningAt = line.time
        }
      }
      continue
    }
    if (event.rejected !== null) continue
    const { line } = event
    const isLead = line.agent === lead?.id
    if (isLead) {
      leadFailed = line.type === 'failed'
      passedOn = null
    }
    if (line.type === 'request') {
      if (line.request === 'answer' && line.text !== undefined) {
        answers.set(requestSource(line), line.text)
      }
      // A request of the lead is what it did next: it closes its own question (#211).
      if (isLead) close(line.agent)
      continue
    }
    close(line.agent)
    if (line.type !== 'needs-you') continue
    const text = line.question ?? ''
    const withLead = [...open.values()].filter((asked) => asked.state === 'with-lead')
    if (isLead && withLead.length > 0) {
      // The lead passes the questions with it on to you, with its note.
      for (const asked of withLead) {
        asked.state = 'passed-on'
        asked.note = { role: line.role, text }
      }
      passedOn = withLead
      continue
    }
    const toLead = lead !== null && !isLead && stepOf(line.agent) !== 'before'
    const entry: QuestionEntry = {
      agent: line.agent,
      role: line.role,
      time: line.time,
      text,
      open: true,
      state: toLead ? 'with-lead' : 'with-you',
      label: '',
      lead: toLead ? (lead?.role ?? null) : null,
      note: null,
      source: `${line.agent} needs-you ${line.time}`,
      sentToPlanningAt: null
    }
    questions.push(entry)
    open.set(line.agent, entry)
  }

  // A question with the lead comes to you when the lead cannot act, or sat
  // idle the wait after its line without a move.
  const cannotAct = lead !== null && (leadFailed || leadGone(lead, input.now))
  for (const entry of questions) {
    if (lead !== null && entry.open && entry.state === 'with-lead') {
      const typed = typedAt.get(entry.source)
      if (cannotAct) {
        entry.state = 'with-you'
      } else if (typed !== undefined && silentSince(lead.session, typed, input.now, input.waitMs)) {
        entry.state = 'with-you'
        entry.note = { role: null, text: `The ${lead.role} did not answer.` }
      }
    }
    if (!entry.open && (entry.state === 'with-lead' || entry.state === 'with-you')) {
      entry.state = 'closed'
      entry.note = null
    }
    entry.label = questionLabel(entry.state, entry.lead)
  }

  return {
    questions,
    lead: passedOn === null ? null : passedOn.some((asked) => asked.open) ? 'passing' : 'passed'
  }
}

/**
 * Whether the lead's session cannot take a question, or decide about the
 * after step (#219): never started, stopped, or missing from the list past
 * the grace. Not while the list has not loaded.
 */
export function leadGone(lead: QuestionAgent, now: number): boolean {
  const { session } = lead
  if (session === 'unknown') return false
  if (session === null) return true
  if (session === 'unlisted') return pastGrace(lead.startedAt, now)
  return session.status === null
}

/** Where a question stands, as the Questions list says it. */
export function questionLabel(state: QuestionState, lead: string | null): string {
  switch (state) {
    case 'with-lead':
      return `with the ${lead ?? 'lead'}`
    case 'answered':
      return 'answered'
    case 'sent-to-planning':
      return 'sent to planning'
    case 'passed-on':
      return 'passed to you'
    case 'with-you':
      return 'with you'
    case 'closed':
      return 'closed'
  }
}
