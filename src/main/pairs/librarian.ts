// A librarian the lead asks a question (#220, decision 30): the lead's
// `ask-librarian` request, once the app accepted it, started a read-only
// agent of the role the project has on that is read-only from the agent bar,
// such as `librarian-q1`, with the question as a message file. Pure, and read
// from the log alone: the accepted request is what makes the librarian's one
// answer allowed (decideRequests), what puts a question with it
// (teamQuestions), and what the app stops it after (decideLibrarianStops).
// Decided by the request that started it, never by a role's name.

import { requestSource, type AppEventLine } from '../../shared/events'
import { inTimeOrder, type TeamEvent } from '../events/log'
import { MESSAGE_FILE_NAME, savedAnswer } from './messages'
import type { TeamAgentFacts } from './team'

/** The `outcome` of the app's answer to an `ask-librarian` request it carried out. */
export const ASKED_LIBRARIAN = 'asked-librarian'

/** What a `request-done` line for a question asked of a librarian says. */
export interface AskedLine {
  /** The lead's request, as `<agent> request <time>`. */
  request: string
  /** The librarian it started. */
  agent: string
  /** The message file that holds the question. */
  message: string
}

/** A librarian started for a question, and what became of it, from the log. */
export interface AskedLibrarian extends AskedLine {
  /** The agent that asked it: the lead whose request started it. */
  by: string
  /** The question, as the lead asked it. */
  question: string
  /** Its answer the app accepted, as `<librarian> request <time>`, or null before. */
  answered: string | null
  /** Its `failed` report, as `<librarian> failed <time>`, or null. */
  failed: string | null
  /** Whether the app stopped its session once it was done (`agent-stopped`). */
  stopped: boolean
}

/**
 * The librarian a `request-done` line says the app started for a question.
 * Null for any other line, and for one whose agent or file name could not be
 * typed as plain text.
 */
export function askedLine(line: AppEventLine): AskedLine | null {
  const { request, agent, outcome, message } = line
  if (line.type !== 'request-done' || outcome !== ASKED_LIBRARIAN) return null
  if (typeof request !== 'string' || typeof agent !== 'string') return null
  if (typeof message !== 'string' || !MESSAGE_FILE_NAME.test(message)) return null
  return { request, agent, message }
}

/** The team's librarians started for a question, by their agent id. */
export function questionLibrarians(events: readonly TeamEvent[]): Map<string, AskedLibrarian> {
  const librarians = new Map<string, AskedLibrarian>()
  /** Each request by its source, for who made it and its text. */
  const requests = new Map<string, { agent: string; text: string }>()
  for (const event of inTimeOrder(events)) {
    if (event.kind === 'agent') {
      if (event.rejected !== null) continue
      const { line } = event
      if (line.type === 'request') {
        requests.set(requestSource(line), { agent: line.agent, text: line.text ?? '' })
      }
      const librarian = librarians.get(line.agent)
      if (librarian && line.type === 'failed') {
        librarian.failed ??= `${line.agent} failed ${line.time}`
      }
      continue
    }
    const { line } = event
    const asked = askedLine(line)
    if (asked) {
      const request = requests.get(asked.request)
      librarians.set(asked.agent, {
        ...asked,
        by: request?.agent ?? asked.request.split(' ')[0] ?? '',
        question: request?.text ?? '',
        answered: null,
        failed: null,
        stopped: false
      })
      continue
    }
    const answer = savedAnswer(line)
    const from = answer ? requests.get(answer.request)?.agent : undefined
    const librarian = from === undefined ? undefined : librarians.get(from)
    if (answer && librarian) librarian.answered ??= answer.request
    const { agent } = line
    if (line.type === 'agent-stopped' && typeof agent === 'string') {
      const stopped = librarians.get(agent)
      if (stopped) stopped.stopped = true
    }
  }
  return librarians
}

/** A librarian's session to stop, and the line that made it done. */
export interface LibrarianStop {
  agentId: string
  sessionId: string
  /** Its accepted answer, `<librarian> request <time>`, or its failure, `<librarian> failed <time>`. */
  source: string
}

/**
 * The librarians started for a question whose sessions the app stops now
 * (#220): once each has answered, with an answer the app accepted, or
 * reported that it failed, and its session is listed and not busy, so it has
 * finished its turn. Once each: the `agent-stopped` line says it was done,
 * so a librarian you restart runs on. Stopping keeps the conversation, and
 * it stays listed with the team.
 */
export function decideLibrarianStops(input: {
  agents: readonly TeamAgentFacts[]
  events: readonly TeamEvent[]
}): LibrarianStop[] {
  const stops: LibrarianStop[] = []
  for (const librarian of questionLibrarians(input.events).values()) {
    const source = librarian.answered ?? librarian.failed
    if (source === null || librarian.stopped) continue
    const agent = input.agents.find((candidate) => candidate.id === librarian.agent)
    const { session } = agent ?? {}
    if (!agent?.sessionId || !session || session === 'unlisted') continue
    if (session.status === null || session.status === 'busy') continue
    stops.push({ agentId: agent.id, sessionId: agent.sessionId, source })
  }
  return stops
}
