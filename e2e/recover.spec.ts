import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule, FakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }
const VERDICT_LINE = 'The reviewer posted a verdict on PR #12. Read it and continue.'

interface Agent {
  id: string
  role: string
  token: string
  sessionId: string
  sessionName: string
  startedAt: number
}

/** Starts a pair on #3 and gets it into review: pull request opened, changes requested, the worker told. */
async function pairInReview(page: Page, scenario: FakeScenario, userDataDir: string) {
  await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
  const pair = teamBlock(page, 3)
  await expect(pair.getByRole('button', { name: /^Worker/ })).toBeVisible()

  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const pairsFile = join(userDataDir, 'pairs', `${projectId}.json`)
  const record = () => JSON.parse(readFileSync(pairsFile, 'utf8')).pairs[0]
  const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
  const agent = (id: string): Agent =>
    record().agents.find((candidate: Agent) => candidate.id === id)
  const report = (id: string, ...args: string[]) =>
    execFileSync(process.execPath, [
      REPORT,
      ...args,
      '--log',
      log,
      '--agent',
      id,
      '--role',
      agent(id).role,
      '--token',
      agent(id).token
    ])

  const pullRequest = {
    number: 12,
    state: 'OPEN',
    headRefName: record().branch,
    headRefOid: HEAD,
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/fredsoe-io/app/pull/12'
  }
  scenario.setRules('gh', [
    {
      argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
      stdout: JSON.stringify([pullRequest])
    },
    {
      argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(pullRequest)
    },
    ...(JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[])
  ])
  report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
  await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
  report('reviewer-1', 'verdict', '--verdict', 'request-changes', '--sha', HEAD)
  scenario.updateSession(agent('worker-1').sessionId, { status: 'idle', state: 'done' })
  await expect.poll(() => scenario.typed().map((typed) => typed.line), SLOW).toEqual([VERDICT_LINE])
  return { pair, pairsFile, record, agent }
}

test('after a relaunch on the same data, the pair is where it was, with no second hand-off', async () => {
  // Two launches, a quit and a pair taken into review, then a 12 second wait on
  // purpose: 21 to 27 seconds on CI, and one quit that took 9 seconds went past
  // the default 30 (#92).
  test.setTimeout(60_000)
  const { base, work, scenario } = setup()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    await addProject(first.app, first.page, work)
    const { agent } = await pairInReview(first.page, scenario, first.userDataDir)
    await first.app.close()

    // Quitting stopped nothing.
    expect(scenario.sessions().map((session) => session.status)).toEqual(['busy', 'busy'])
    // The worker is idle again: a second delivery would be typed now.
    scenario.updateSession(agent('worker-1').sessionId, { status: 'idle', state: 'done' })

    const { app, page } = await launchApp({ scenario, userDataDir: first.userDataDir })
    const pair = teamBlock(page, 3)
    await pair.getByRole('button', { name: /^Worker/ }).click()
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible()
    const strip = teamStrip(page)
    await expect(strip).toContainText('#3: changes requested', SLOW)
    await expect(strip).toContainText('round 2 of 3')
    await expect(page.locator('[data-terminal-id]:visible .xterm-rows')).toContainText(
      'Attached to hecaton-work-3-worker'
    )
    // Long enough for several reconciler runs.
    await page.waitForTimeout(12_000)
    expect(scenario.typed().map((typed) => typed.line)).toEqual([VERDICT_LINE])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

test('shows a gone session and a stopped one, and Restart brings each back', async () => {
  const { base, work, scenario } = setup()
  // The restart reuses the data folder, so it is the test's own (#333).
  const appData = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: appData.path })
    await addProject(first.app, first.page, work)
    const { pairsFile, agent } = await pairInReview(first.page, scenario, first.userDataDir)
    await first.app.close()

    // While the app is closed, the worker's session is removed and the reviewer's
    // stopped, both long after they were started.
    const data = JSON.parse(readFileSync(pairsFile, 'utf8'))
    for (const each of data.pairs[0].agents) each.startedAt = Date.now() - 10 * 60_000
    writeFileSync(pairsFile, JSON.stringify(data))
    const worker = agent('worker-1')
    const reviewer = agent('reviewer-1')
    scenario.removeSession(worker.sessionId)
    scenario.updateSession(reviewer.sessionId, { status: undefined, state: 'done' })

    const { app, page } = await launchApp({ scenario, userDataDir: first.userDataDir })
    const pair = teamBlock(page, 3)
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('session gone', SLOW)
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toContainText('stopped', SLOW)

    // Gone: a fresh session with the same name, told to read where things stand.
    await pair.getByRole('button', { name: 'Restart Worker' }).click()
    await expect(pair.getByRole('button', { name: 'Restart Worker' })).toHaveCount(0, SLOW)
    const restart = scenario
      .calls()
      .filter((call) => call.args[0] === '--bg' && call.args.includes(worker.sessionName))
      .at(-1)
    expect(restart?.args).toContain(
      'You were started again. Re-read issue fredsoe-io/app#3 and pull request #12, and continue from what is there. Your brief has the steps.'
    )
    expect(agent('worker-1').sessionId).not.toBe(worker.sessionId)

    // Stopped: attaching resumes it, with its conversation.
    await pair.getByRole('button', { name: 'Restart Reviewer' }).click()
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).not.toContainText('stopped', SLOW)
    expect(scenario.sessions().find((session) => session.id === reviewer.sessionId)?.status).toBe(
      'idle'
    )
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    appData.cleanup()
  }
})
