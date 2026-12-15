// Runs the built report command and reads back what it wrote.

import { execFile } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reportCommandLine } from '../src/main/events/command'
import { parseEventLog } from '../src/main/events/log'
import { tempFolder } from './helpers/git'

const exec = promisify(execFile)
const root = resolve(__dirname, '..')
let out: { path: string; cleanup(): void }
let script: string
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
  script = join(out.path, 'report.cjs')
}, 60_000)

afterAll(() => {
  out?.cleanup()
  logs?.cleanup()
})

const TOKEN = '0123456789abcdef0123456789abcdef'
const agents = { 'worker-1': { role: 'worker', token: TOKEN, step: 'build' as const } }

function report(log: string, ...args: string[]) {
  return exec(process.execPath, [
    script,
    ...args,
    '--log',
    log,
    '--agent',
    'worker-1',
    '--role',
    'worker',
    '--token',
    TOKEN
  ])
}

describe('hecaton-report, built', () => {
  it('appends one line per report that the app reads back', async () => {
    const log = join(logs.path, 'pair-1.jsonl')
    await report(log, 'implementing')
    await report(log, 'pr-opened', '--pr', '12', '--sha', 'abc1234')
    await report(log, 'needs-you', '--question', 'Include archived rows?')

    const text = readFileSync(log, 'utf8')
    expect(text.split('\n').filter(Boolean)).toHaveLength(3)
    const first = JSON.parse(text.split('\n')[0] ?? '{}')
    expect(Object.keys(first)).toEqual(['time', 'agent', 'role', 'type', 'token'])
    const { events, badLines } = parseEventLog(text, agents)
    expect(badLines).toBe(0)
    expect(
      events.map((event) => event.kind === 'agent' && [event.line.type, event.rejected])
    ).toEqual([
      ['implementing', null],
      ['pr-opened', null],
      ['needs-you', null]
    ])
    expect(statSync(log).mode & 0o777).toBe(0o600)
  })

  it('exits non-zero with what to fix, and writes nothing', async () => {
    const log = join(logs.path, 'mistake.jsonl')
    const failure = await report(log, 'pr-opened', '--pr', '12').catch(
      (error: { code: number; stderr: string }) => error
    )
    expect(failure).toMatchObject({ code: 2 })
    expect((failure as { stderr: string }).stderr).toContain('pr-opened needs --sha.')
    expect(existsSync(log)).toBe(false)
  })

  it('refuses a log whose folder does not exist, and creates no folder', async () => {
    const log = join(logs.path, 'missing', 'pair.jsonl')
    const failure = await report(log, 'checks').catch(
      (error: { code: number; stderr: string }) => error
    )
    expect(failure).toMatchObject({ code: 1 })
    expect((failure as { stderr: string }).stderr).toContain("the log's folder does not exist")
    expect(existsSync(join(logs.path, 'missing'))).toBe(false)
  })

  it('keeps every line whole when many reports are written at the same moment', async () => {
    const log = join(logs.path, 'busy.jsonl')
    const question = (n: number) => `${String(n).padStart(3, '0')} ${'x'.repeat(280)}`
    await Promise.all(
      Array.from({ length: 30 }, (_, n) => report(log, 'needs-you', '--question', question(n)))
    )
    const { events, badLines } = parseEventLog(readFileSync(log, 'utf8'), agents)
    expect(badLines).toBe(0)
    expect(events).toHaveLength(30)
    const questions = events.map((event) => (event.kind === 'agent' ? event.line.question : ''))
    expect(new Set(questions)).toEqual(new Set(Array.from({ length: 30 }, (_, n) => question(n))))
  })

  it('works as the command line a brief gives, through a shell', async () => {
    const log = join(logs.path, 'folder with space', 'team.jsonl')
    await exec('mkdir', ['-p', join(logs.path, 'folder with space')])
    const command = reportCommandLine(
      { kind: 'node', script },
      { log, agent: 'worker-1', role: 'worker', token: TOKEN }
    )
    await exec('/bin/sh', ['-c', `${command} checks`], {
      env: { ...process.env, PATH: `${resolve(process.execPath, '..')}:/usr/bin:/bin` }
    })
    expect(parseEventLog(readFileSync(log, 'utf8'), agents).events).toMatchObject([
      { kind: 'agent', line: { type: 'checks' }, rejected: null }
    ])
  })
})
