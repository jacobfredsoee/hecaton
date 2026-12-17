// hecaton-request: an agent asks the app to start or skip a step of the issue's
// path (#208, docs/wiki/request-command.md), to give another agent its
// answer (#209), or to ask a librarian a question (#220); the answer's text
// and the question it reads from standard input. It appends one
// request line to the team's event log, as the report command appends a report,
// then waits up to 15 seconds for the app's answer and prints it. A refusal
// exits non-zero. With no answer in time it says so and exits zero. On a
// mistake of shape it says what to fix, exits non-zero and writes nothing. It
// never creates folders.

import {
  closeSync,
  constants,
  openSync,
  readFileSync,
  readSync,
  statSync,
  writeSync
} from 'node:fs'
import { requestSource } from '../shared/events'
import { folderExists, parseOrExit } from './command'
import { parseRequestArgs, REQUEST_USAGE } from './request-args'
import { REQUEST_POLL_MS, REQUEST_WAIT_MS, waitForAnswer } from './request-answer'

async function main(argv: string[]): Promise<number> {
  const parsed = parseOrExit(argv, {
    name: 'hecaton-request',
    usage: REQUEST_USAGE,
    parse: (args) => parseRequestArgs(args, readStandardInput)
  })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.log, { name: 'hecaton-request', flag: '--log', what: "log's" })) return 1

  // time, agent, role, type, the request and its step, or whom an answer is
  // for and its text, and the token last.
  const time = new Date().toISOString()
  const { token, ...rest } = parsed.line
  const line = `${JSON.stringify({ time, ...rest, token })}\n`
  // The answer comes after the request, so the log is read from where it
  // ended before the request was written.
  let from = 0
  let fd: number | undefined
  try {
    // One write in append mode, so lines written at the same moment land
    // whole. The file is created readable by you only.
    fd = openSync(parsed.log, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT, 0o600)
    from = statSync(parsed.log).size
    writeSync(fd, line)
  } catch (error) {
    process.stderr.write(`hecaton-request: could not write to ${parsed.log}: ${String(error)}\n`)
    return 1
  } finally {
    if (fd !== undefined) closeSync(fd)
  }

  const answer = await waitForAnswer(
    () => readFrom(parsed.log, from),
    requestSource({ agent: parsed.line.agent, time }),
    {
      waitMs: REQUEST_WAIT_MS,
      pollMs: REQUEST_POLL_MS,
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    }
  )
  if (!answer) {
    process.stdout.write(
      `No answer from the app in ${REQUEST_WAIT_MS / 1000} seconds. Your request is in the team's log, and the app answers it when it can.\n`
    )
    return 0
  }
  process.stdout.write(`${answer.text}\n`)
  return answer.done ? 0 : 1
}

/**
 * Standard input as text: an answer's, or a question for a librarian. Empty when it is a terminal, so the
 * command never waits for typing, or when it cannot be read.
 */
function readStandardInput(): string {
  if (process.stdin.isTTY) return ''
  try {
    return readFileSync(0, 'utf8')
  } catch {
    return ''
  }
}

/** The log from byte `from` to its end, as text. Empty when it cannot be read. */
function readFrom(path: string, from: number): string {
  let fd: number | undefined
  try {
    fd = openSync(path, 'r')
    const size = statSync(path).size
    if (size <= from) return ''
    const buffer = Buffer.alloc(size - from)
    const read = readSync(fd, buffer, 0, buffer.length, from)
    return buffer.subarray(0, read).toString('utf8')
  } catch {
    return ''
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

void main(process.argv.slice(2)).then((code) => {
  process.exitCode = code
})
