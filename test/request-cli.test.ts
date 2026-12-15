// Runs the built request command (#208): it appends a request line that the
// app reads, waits for the app's answer and prints it. Here the test answers
// as the app would. An answer (#209) comes on standard input, as a brief
// passes it: in a heredoc.

import { execFile } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { requestCommandLine } from '../src/main/events/command'
import { parseEventLog } from '../src/main/events/log'
import { requestSource } from '../src/shared/events'
import { tempFolder } from './helpers/git'

const exec = promisify(execFile)
const root = resolve(__dirname, '..')
let out: { path: string; cleanup(): void }
let logs: { path: string; cleanup(): void }

beforeAll(async () => {
  out = tempFolder('hecaton-cli-')
  logs = tempFolder('hecaton-cli-logs-')
  await build({
    configFile: join(root, 'vite.cli.config.mts'),
    root,
    logLevel: 'silent',
    build: { outDir: out.path }
  })
}, 60_000)

afterAll(() => {
  out?.cleanup()
  logs?.cleanup()
})

const TOKEN = '0123456789abcdef0123456789abcdef'
const agents = { 'taskmaster-1': { role: 'taskmaster', token: TOKEN, step: 'lead' as const } }

/** Runs the command as a brief gives it, through a shell. */
function request(log: string, ...args: string[]) {
  const command = requestCommandLine(
    { kind: 'node', script: join(out.path, 'report.cjs') },
    { log, agent: 'taskmaster-1', role: 'taskmaster', token: TOKEN }
  )
  return exec('/bin/sh', ['-c', `${command} ${args.join(' ')}`], {
    env: { ...process.env, PATH: `${resolve(process.execPath, '..')}:/usr/bin:/bin` }
  })
}

/** Answers the request in the log once it is there, as the app does. */
async function answer(log: string, fields: Record<string, unknown>): Promise<void> {
  for (let tries = 0; tries < 200; tries++) {
    const lines = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []
    const asked = lines
      .map((line) => JSON.parse(line) as { type: string; agent: string; time: string })
      .find((line) => line.type === 'request')
    if (asked) {
      const time = new Date().toISOString()
      appendFileSync(
        log,
        `${JSON.stringify({ time, by: 'app', request: requestSource(asked), ...fields })}\n`
      )
      return
    }
    await new Promise((done) => setTimeout(done, 25))
  }
  throw new Error('No request was written')
}

describe('hecaton-request, built', () => {
  it('appends one request line that the app reads, and prints its answer', async () => {
    const log = join(logs.path, 'done.jsonl')
    const [run] = await Promise.all([
      request(log, 'start-step', '--step', 'before'),
      answer(log, {
        type: 'request-done',
        step: 'before',
        outcome: 'started',
        agent: 'planner-1',
        text: 'started the before step.'
      })
    ])
    expect(run.stdout).toBe('Done: started the before step.\n')

    const [first] = readFileSync(log, 'utf8').split('\n')
    expect(Object.keys(JSON.parse(first ?? '{}'))).toEqual([
      'time',
      'agent',
      'role',
      'type',
      'request',
      'step',
      'token'
    ])
    const { events, badLines } = parseEventLog(readFileSync(log, 'utf8'), agents)
    expect(badLines).toBe(0)
    expect(events[0]).toMatchObject({
      kind: 'agent',
      line: { type: 'request', request: 'start-step', step: 'before' },
      rejected: null
    })
    expect(statSync(log).mode & 0o777).toBe(0o600)
  })

  it('prints a refusal and exits non-zero', async () => {
    const log = join(logs.path, 'refused.jsonl')
    const [failure] = await Promise.all([
      request(log, 'skip-step', '--step', 'build').catch(
        (error: { code: number; stdout: string }) => error
      ),
      answer(log, { type: 'request-refused', reason: 'The build step cannot be skipped.' })
    ])
    expect(failure).toMatchObject({
      code: 1,
      stdout: 'Refused: The build step cannot be skipped.\n'
    })
  })

  it('sends an answer from standard input, unchanged, and prints the file the app saved', async () => {
    const log = join(logs.path, 'answer.jsonl')
    const text =
      'The helper is `formatDate` in "src/shared/dates.ts".\nIt takes a \'Date\'; $HOME and \\n stay as written.\n\n  Indented, too.\n'
    const saved = 'saved 001-taskmaster-1-to-worker-1.md for worker-1.'
    const [run] = await Promise.all([
      request(log, 'answer', '--to', 'worker-1', `<<'EOF'\n${text}EOF`),
      answer(log, {
        type: 'request-done',
        outcome: 'answered',
        agent: 'worker-1',
        fromRole: 'taskmaster',
        message: '001-taskmaster-1-to-worker-1.md',
        text: saved
      })
    ])
    expect(run.stdout).toBe(`Done: ${saved}\n`)

    const [first] = readFileSync(log, 'utf8').split('\n')
    expect(Object.keys(JSON.parse(first ?? '{}'))).toEqual([
      'time',
      'agent',
      'role',
      'type',
      'request',
      'to',
      'text',
      'token'
    ])
    const { events, badLines } = parseEventLog(readFileSync(log, 'utf8'), agents)
    expect(badLines).toBe(0)
    expect(events[0]).toMatchObject({
      kind: 'agent',
      line: { type: 'request', request: 'answer', to: 'worker-1', text },
      rejected: null
    })
  })

  it("prints the app's refusal of an answer, and exits non-zero", async () => {
    const log = join(logs.path, 'answer-refused.jsonl')
    const [failure] = await Promise.all([
      request(log, 'answer', '--to', 'worker-1', `<<'EOF'\nYes.\nEOF`).catch(
        (error: { code: number; stdout: string }) => error
      ),
      answer(log, { type: 'request-refused', reason: 'worker-1 has no open question.' })
    ])
    expect(failure).toMatchObject({ code: 1, stdout: 'Refused: worker-1 has no open question.\n' })
  })

  it('refuses an empty answer and one that is too long itself, and writes nothing', async () => {
    const log = join(logs.path, 'answer-mistakes.jsonl')
    for (const [input, message] of [
      [`<<'EOF'\n\nEOF`, 'The answer is empty.'],
      ['< /dev/null', 'The answer is empty.'],
      [
        `<<'EOF'\n${'x'.repeat(8001)}\nEOF`,
        'The answer must be at most 8,000 characters, not 8,002.'
      ]
    ] as const) {
      const failure = await request(log, 'answer', '--to', 'worker-1', input).catch(
        (error: { code: number; stderr: string }) => error
      )
      expect(failure).toMatchObject({ code: 2 })
      expect((failure as { stderr: string }).stderr).toContain(message)
    }
    expect(existsSync(log)).toBe(false)
  })

  it('says what to fix for each mistake of shape, and writes nothing', async () => {
    const log = join(logs.path, 'mistakes.jsonl')
    for (const [args, message] of [
      [['merge'], 'The app merges. A merge is never a request.'],
      [['restart-step', '--step', 'before'], 'Unknown request "restart-step".'],
      [['start-step'], '--step is required: before, build, review or after.'],
      [
        ['start-step', '--step', 'lead'],
        '--step must be before, build, review or after, not "lead".'
      ]
    ] as const) {
      const failure = await request(log, ...args).catch(
        (error: { code: number; stderr: string }) => error
      )
      expect(failure).toMatchObject({ code: 2 })
      expect((failure as { stderr: string }).stderr).toContain(message)
    }
    // A bad token: the brief's line with another token.
    const failure = await exec(process.execPath, [
      join(out.path, 'request.cjs'),
      'start-step',
      '--step',
      'before',
      ...['--log', log, '--agent', 'taskmaster-1', '--role', 'taskmaster', '--token', 'bad!']
    ]).catch((error: { code: number; stderr: string }) => error)
    expect(failure).toMatchObject({ code: 2 })
    expect((failure as { stderr: string }).stderr).toContain(
      '--token is not a valid token. Copy it exactly from your brief.'
    )
    expect(existsSync(log)).toBe(false)
  })
})
