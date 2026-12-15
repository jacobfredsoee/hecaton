// #210: an agent reads where its issue stands with the status command. The
// app writes the team's status file from what the window shows; the test runs
// the built command on it, as an agent would, while the team is in review and
// again after the verdict. The fake `claude` plays the agents, and the fake
// `gh` is GitHub.

import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { github, script, SHA1 } from './fix-setup'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const STATUS = join(PROJECT_ROOT, 'out', 'cli', 'status.cjs')
const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const SLOW = { timeout: 30_000 }

test("the status command prints the team's agents, pull request, gates and events, and follows the verdict", async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
      },
      { role: 'reviewer', on: 'start', reports: [['reviewing']] },
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await teamBlock(page, 3)
      .getByRole('button', { name: /^Worker/ })
      .click()
    await expect(teamStrip(page).locator('.pair-phase')).toHaveText('#3: in review', SLOW)

    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const record = JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8'))
      .pairs[0]
    const file = join(userDataDir, 'teams', projectId, record.id, 'status.json')
    /** What the command prints, as an agent runs it; what it says when it fails. */
    const status = (): string => {
      try {
        return execFileSync(process.execPath, [STATUS, '--file', file], { encoding: 'utf8' })
      } catch (error) {
        return String((error as { stdout?: unknown }).stdout ?? error)
      }
    }

    const gates = (text: string) => text.match(/^ {2}(open|closed) +[A-Z][a-z ]+:/gm)

    // In review: both agents with their states, the pull request, the four gates, the events.
    // The file follows the window within a run of the reconciler, so the whole picture is
    // checked again until it holds: a session can go idle before its report is read.
    await expect(() => {
      const inReview = status()
      expect(inReview).toMatch(/^Issue fredsoe-io\/app#3: Mirror figure\n/)
      expect(inReview).toContain(`\nTeam ${record.id}: running. In review, round 1 of 3.\n`)
      expect(inReview).toMatch(/\nAs of [-\d]+ [:\d]+, (just now|\d+ seconds? ago)\.\n\n/)
      expect(inReview).toMatch(/\n {2}worker-1 +worker +build +waiting for reviewer\n/)
      expect(inReview).toContain('\nOpen questions: none\nNeeds you: nothing\n')
      expect(inReview).toContain(
        '\nPull request\n  #12 https://github.com/fredsoe-io/app/pull/12\n  Checks: running. Conflicts: none.\n'
      )
      expect(inReview).toMatch(/\n {2}reviewer-1 +reviewer +review +working\n/)
      expect(gates(inReview)).toEqual([
        '  closed  Approved:',
        '  closed  Checks:',
        '  open    Blockers:',
        '  open    Main healthy:'
      ])
      expect(inReview).toMatch(/\n {2}[:\d]+ {2}worker-1 +opened PR #12\n/)
      expect(inReview).toMatch(/\n {2}[:\d]+ {2}reviewer-1 +started reviewing\n/)
    }).toPass(SLOW)

    // The reviewer approves: the command prints the new state.
    const reviewer = record.agents.find((agent: { id: string }) => agent.id === 'reviewer-1')
    execFileSync(process.execPath, [
      REPORT,
      'verdict',
      '--verdict',
      'approve',
      '--sha',
      SHA1,
      ...['--log', join(userDataDir, 'events', projectId, `${record.id}.jsonl`)],
      ...['--agent', 'reviewer-1', '--role', 'reviewer', '--token', reviewer.token]
    ])
    await expect(() => {
      const approved = status()
      expect(approved).toContain(
        `\nTeam ${record.id}: running. Approved, waiting for checks, round 1 of 3.\n`
      )
      expect(approved).toMatch(/\n {2}worker-1 +worker +build +approved, waiting for checks\n/)
      expect(approved).toMatch(/\n {2}reviewer-1 +reviewer +review +approved, waiting for checks\n/)
      expect(gates(approved)).toEqual([
        '  open    Approved:',
        '  closed  Checks:',
        '  open    Blockers:',
        '  open    Main healthy:'
      ])
      expect(approved).toMatch(/\n {2}[:\d]+ {2}reviewer-1 +approved\n/)
    }).toPass(SLOW)
    // The window says the same.
    await expect(teamStrip(page).locator('.pair-phase')).toHaveText(
      '#3: approved, waiting for checks'
    )
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
