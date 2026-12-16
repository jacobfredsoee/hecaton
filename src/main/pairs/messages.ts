// Message files (#209, docs/wiki/data-on-disk.md): an answer from one agent
// of a team to another's question, or a question the lead asks a librarian
// (#220), saved in the team's messages folder. Pure: the file's name, its number and its text are worked out here from the log,
// and the executor in service.ts writes it. The file's name is made from a number
// and two agent ids alone, so the line that points at it is plain text.

import { NAME, type AppEventLine } from '../../shared/events'
import type { TeamEvent } from '../events/log'

/** A message file's name: `<number>-<from>-to-<to>.md`, numbered from 001. */
export const MESSAGE_FILE_NAME = /^\d{3,}-[a-z0-9][a-z0-9-]*-to-[a-z0-9][a-z0-9-]*\.md$/

/** An answer or a question to save (#220), and what its file says. */
export interface MessageFile {
  /** Its file name, `<number>-<from>-to-<to>.md`. */
  name: string
  from: { agent: string; role: string }
  to: { agent: string; role: string }
  /** When it was sent: the time of the request that sent it. */
  time: string
  /**
   * The question it answers, as it was asked. Null for a file that is the
   * question itself, for a librarian (#220).
   */
  question: string | null
  /** The answer, or the question, as the agent gave it. */
  text: string
}

/** The name of a team's message file number `number`, from one agent to another. */
export function messageFileName(number: number, from: string, to: string): string {
  return `${String(number).padStart(3, '0')}-${from}-to-${to}.md`
}

/**
 * The number the team's next message file gets: one more than the files the
 * log says were saved, answers and questions for a librarian (#220) alike. A
 * request answered once is never decided again, so a number the log names is
 * never given twice.
 */
export function nextMessageNumber(events: readonly TeamEvent[]): number {
  return events.filter((event) => event.kind === 'app' && savedFile(event.line)).length + 1
}

/** Whether a line is the app's answer to a request that saved a message file. */
function savedFile(line: AppEventLine): boolean {
  const { message } = line
  return (
    line.type === 'request-done' && typeof message === 'string' && MESSAGE_FILE_NAME.test(message)
  )
}

/**
 * What a message file holds: who it is from and to, when it was sent and the
 * question it answers, if it is an answer, then the text as the agent gave it.
 */
export function messageFileText(message: MessageFile): string {
  const { from, to, question } = message
  return [
    `From: ${from.agent} (${from.role})`,
    `To: ${to.agent} (${to.role})`,
    `Time: ${message.time}`,
    ...(question === null ? [] : [`Question: ${question.replace(/\s+/g, ' ').trim()}`]),
    '',
    '---',
    '',
    message.text
  ].join('\n')
}

/** What a `request-done` line for a saved answer says. */
export interface SavedAnswer {
  /** The request that sent it, as `<agent> request <time>`. */
  request: string
  /** The agent it is for. */
  agent: string
  /** The role of the agent that sent it, which the line is worded from. */
  fromRole: string
  /** The message file's name. */
  message: string
}

/**
 * The answer a `request-done` line says was saved (#209), for the hand-off
 * that tells its agent to read it. Null for any other line, and for one
 * whose file name or role could not be typed as plain text.
 */
export function savedAnswer(line: AppEventLine): SavedAnswer | null {
  const { request, agent, outcome, fromRole, message } = line
  if (line.type !== 'request-done' || outcome !== 'answered') return null
  if (typeof request !== 'string' || typeof agent !== 'string') return null
  if (typeof fromRole !== 'string' || !NAME.test(fromRole)) return null
  if (typeof message !== 'string' || !MESSAGE_FILE_NAME.test(message)) return null
  return { request, agent, fromRole, message }
}
