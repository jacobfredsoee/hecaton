// Runs the built status command (#210) on a team's status file, as a brief
// gives it: it prints the file as plain text and changes nothing, whether or
// not the app is running.

import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { teamStatusCommandLine } from '../src/main/events/command'
import type { TeamStatus } from '../src/shared/team-status'
import { tempFolder } from './helpers/git'

const exec = promisify(execFile)
const root = resolve(__dirname, '..')
let out: { path: string; cleanup(): void }
let data: { path: string; cleanup(): void }

beforeAll(async () => {
  out = tempFolder('hecaton-cli-')
  data = tempFolder('hecaton-cli-data-')
  await build({
    configFile: join(root, 'vite.cli.config.mts'),
    root,
    logLevel: 'silent',
    build: { outDir: out.path }
  })
}, 60_000)

afterAll(() => {
  out?.cleanup()
  data?.cleanup()
})

/** A team's folder in the data folder, as the app makes it. */
function teamFolder(pairId: string): string {
  const folder = join(data.path, 'teams', 'app', pairId)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  return folder
}

function status(writtenAt: number): TeamStatus {
  return {
    version: 1,
    writtenAt,
    issue: { key: 'fredsoe-io/app#12', title: 'Mirror figure' },
    team: { id: 'pair-7', status: 'running', standing: 'in review', round: { current: 1, max: 3 } },
    agents: [
      { id: 'worker-1', role: 'worker', step: 'build', state: 'waiting for reviewer' },
      { id: 'reviewer-1', role: 'reviewer', step: 'review', state: 'working' }
    ],
    question: null,
    attention: null,
    stuck: null,
    pullRequest: {
      number: 571,
      url: 'https://github.com/fredsoe-io/app/pull/571',
      checks: 'running',
      conflicts: 'none'
    },
    gates: [{ name: 'approved', label: 'Approved', open: false, reason: 'Not reviewed yet.' }],
    hold: null,
    events: [{ time: new Date(writtenAt).toISOString(), agent: 'worker-1', text: 'opened PR #571' }]
  }
}

/** Runs the command as a brief gives it, through a shell. */
function run(file: string, ...args: string[]) {
  const command = teamStatusCommandLine(
    { kind: 'node', script: join(out.path, 'report.cjs') },
    file
  )
  return exec('/bin/sh', ['-c', [command, ...args].join(' ')], {
    env: { PATH: `${resolve(process.execPath, '..')}:/usr/bin:/bin` }
  }).catch((error: { code: number; stdout: string; stderr: string }) => error)
}

/** Every file under a folder, with its content, mode and time. */
function snapshot(folder: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((name) => {
      const path = join(folder, name)
      const stat = statSync(path)
      return [
        name,
        `${stat.mode} ${stat.mtimeMs} ${stat.isFile() ? readFileSync(path, 'utf8') : ''}`
      ]
    })
  )
}

describe('hecaton-status, built', () => {
  it('prints the team, and changes nothing in the file or its folder', async () => {
    const folder = teamFolder('pair-7')
    const file = join(folder, 'status.json')
    writeFileSync(file, JSON.stringify(status(Date.now())), { mode: 0o600 })
    const before = snapshot(data.path)

    const printed = await run(file)
    expect(printed).toMatchObject({ stderr: '' })
    expect(printed.stdout).toMatch(/^Issue fredsoe-io\/app#12: Mirror figure\n/)
    expect(printed.stdout).toContain('\nTeam pair-7: running. In review, round 1 of 3.\n')
    expect(printed.stdout).toMatch(
      /\nAs of \d{4}-\d\d-\d\d \d\d:\d\d:\d\d, (just now|\d+ seconds? ago)\.\n\n/
    )
    expect(printed.stdout).toContain('\n  worker-1    worker    build   waiting for reviewer\n')
    expect(printed.stdout).toContain('\n  closed  Approved: Not reviewed yet.\n')
    expect(printed.stdout).not.toContain('This is old.')
    expect(await run(file, '--all')).toMatchObject({ stderr: '' })
    expect(snapshot(data.path)).toEqual(before)
  })

  it('says the picture is old once a running team was written more than two minutes ago', async () => {
    const file = join(teamFolder('pair-8'), 'status.json')
    writeFileSync(file, JSON.stringify(status(Date.now() - 3 * 60_000)))
    const printed = await run(file)
    expect(printed.stdout).toMatch(
      /, 3 minutes ago\.\nThis is old\. The app may not be running\.\n\n/
    )
  })

  it('says there is no status yet in a team folder with no file, and exits non-zero', async () => {
    const file = join(teamFolder('pair-9'), 'status.json')
    const before = snapshot(data.path)
    expect(await run(file)).toMatchObject({
      code: 1,
      stdout: 'No status yet. The app writes it within a few seconds. Try again.\n'
    })
    expect(snapshot(data.path)).toEqual(before)
  })

  it('says what to fix for a wrong --file, a missing folder and a file it cannot read', async () => {
    const wrong = await run(join(data.path, 'projects.json'))
    expect(wrong).toMatchObject({ code: 2 })
    expect(wrong.stderr).toContain('--file must be the status file your brief names')

    const missing = await run(join(data.path, 'teams', 'app', 'pair-404', 'status.json'))
    expect(missing).toMatchObject({ code: 1 })
    expect(missing.stderr).toContain("the team's folder does not exist")
    expect(missing.stderr).toContain('Check --file against your brief.')

    const notStatus = join(teamFolder('pair-10'), 'status.json')
    writeFileSync(notStatus, '{"name":"not a status"}')
    const broken = await run(notStatus)
    expect(broken).toMatchObject({ code: 1 })
    expect(broken.stderr).toContain('is not a status file this command can read')

    const locked = join(teamFolder('pair-11'), 'status.json')
    writeFileSync(locked, JSON.stringify(status(Date.now())))
    chmodSync(locked, 0o000)
    const unreadable = await run(locked)
    chmodSync(locked, 0o600)
    expect(unreadable).toMatchObject({ code: 1 })
    expect(unreadable.stderr).toContain(`could not read ${locked}`)
  })
})
