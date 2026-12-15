// Finding the app's answer to a request in the team's event log (#208). The
// request command waits for it; reading the log is passed in, so the wait is
// unit tested without a file or a clock.

import { requestAnswerText } from '../shared/events'

/** The app's answer: whether it carried the request out, and what it says. */
export interface RequestAnswer {
  done: boolean
  /** "Done: ..." or "Refused: ...". */
  text: string
}

/** How long the command waits for the app's answer. */
export const REQUEST_WAIT_MS = 15_000
/** How often it looks at the log meanwhile. */
export const REQUEST_POLL_MS = 250

/**
 * The app's answer to the request named `source` (`<agent> request <time>`)
 * among these lines of the log, or null when there is none yet. A line that
 * is not whole JSON, such as one still being written, is skipped.
 */
export function findAnswer(text: string, source: string): RequestAnswer | null {
  for (const line of text.split('\n')) {
    let json: unknown
    try {
      json = JSON.parse(line)
    } catch {
      continue
    }
    if (typeof json !== 'object' || json === null) continue
    const fields = json as Record<string, unknown>
    if (fields['by'] !== 'app' || fields['request'] !== source) continue
    const type = String(fields['type'])
    const said = requestAnswerText({ type, text: fields['text'], reason: fields['reason'] })
    if (said !== null) return { done: type === 'request-done', text: said }
  }
  return null
}

/**
 * Looks for the answer every `pollMs` until it is there, or `waitMs` has
 * passed. Null when the app did not answer in time.
 */
export async function waitForAnswer(
  read: () => string,
  source: string,
  options: {
    waitMs: number
    pollMs: number
    now(): number
    sleep(ms: number): Promise<void>
  }
): Promise<RequestAnswer | null> {
  const end = options.now() + options.waitMs
  for (;;) {
    const answer = findAnswer(read(), source)
    if (answer) return answer
    if (options.now() >= end) return null
    await options.sleep(options.pollMs)
  }
}
