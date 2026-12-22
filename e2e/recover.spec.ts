import { expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import type { FakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { firstTeam, github, pullRequest, script, SHA1, shownRules, typedByRole } from './fix-setup'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip, terminalText, typeLine } from './pair-setup'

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

  const { pairsFile, record, report } = firstTeam(userDataDir)
  const agent = (id: string): Agent =>
    record().agents.find((candidate: Agent) => candidate.id === id)

  const shown = pullRequest(record().branch, HEAD)
  scenario.setRules('gh', [...shownRules(shown), ...scenario.rules('gh')])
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
  const { work, scenario, cleanup } = setup()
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
    await expect(terminalText(page)).toContainText('Attached to hecaton-work-3-worker')
    // Long enough for several reconciler runs.
    await page.waitForTimeout(12_000)
    expect(scenario.typed().map((typed) => typed.line)).toEqual([VERDICT_LINE])
    await app.close()
  } finally {
    cleanup()
    data.cleanup()
  }
})

test('shows a gone session and a stopped one, and Restart brings each back', async () => {
  const { work, scenario, cleanup } = setup()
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
      .starts()
      .filter((args) => args.includes(worker.sessionName))
      .at(-1)
    expect(restart).toContain(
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
    cleanup()
    appData.cleanup()
  }
})

test('needs you when a hand-off waits on a session still busy after it said it was waiting, and types nothing into it (#517)', async () => {
  const { work, scenario, cleanup } = setup()
  try {
    // The ten minutes are shortened, as the stuck wait is.
    const { app, page, userDataDir } = await launchApp({
      scenario,
      env: { HECATON_E2E_STUCK_MS: '1500' }
    })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = teamBlock(page, 3)
    const worker = pair.getByRole('button', { name: /^Worker/ })
    await expect(worker).toBeVisible()

    const { record, report } = firstTeam(userDataDir)
    const shown = pullRequest(record().branch, HEAD)
    scenario.setRules('gh', [...shownRules(shown), ...scenario.rules('gh')])
    // The worker says it waits, but its session stays busy, as with a
    // background task it left running: the fake never ends its turn.
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    report('worker-1', 'waiting')
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    report('reviewer-1', 'verdict', '--verdict', 'request-changes', '--sha', HEAD)

    await worker.click()
    const message =
      'A hand-off to the worker has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.'
    await expect(teamStrip(page)).toContainText(message, SLOW)
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    // Nothing is typed into a busy session.
    expect(scenario.typed()).toEqual([])

    // Its session idle at last: the hand-off is delivered, and it needs you no more.
    const workerSession = record().agents.find(
      (candidate: Agent) => candidate.id === 'worker-1'
    ).sessionId
    scenario.updateSession(workerSession, { status: 'idle', state: 'done' })
    await expect
      .poll(() => scenario.typed().map((typed) => typed.line), SLOW)
      .toEqual([VERDICT_LINE])
    await expect(teamStrip(page)).not.toContainText(message, SLOW)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    await app.close()
  } finally {
    cleanup()
  }
})

const CONTINUE_LINE =
  'Your turn ended before you reported. Continue where you left off. Your brief has the steps.'

test('a reviewer whose turn breaks off after it reported reviewing is told to continue once, and needs you when it stops again (#518)', async () => {
  test.setTimeout(90_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pass', main: 'success' }))
    script(scenario, [
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
      },
      // Its turn breaks off right after it reported reviewing, and again after the line.
      { role: 'reviewer', on: 'start', reports: [['reviewing']] },
      { role: 'reviewer', on: 'Your turn ended before you reported', reports: [] },
      // You ask it in its terminal, and it posts its verdict.
      {
        role: 'reviewer',
        on: 'Go on',
        reports: [['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
      },
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    // The wait is shortened for the test.
    const { app, page } = await launchApp({ scenario, env: { HECATON_E2E_STUCK_MS: '1500' } })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // Idle after its report of work, it is interrupted, and is told to continue.
    const team = teamBlock(page, 3)
    const reviewer = team.getByRole('button', { name: /^Reviewer/ })
    await expect(reviewer).toContainText('interrupted', SLOW)
    await expect.poll(() => typedByRole(scenario), SLOW).toEqual([['reviewer', CONTINUE_LINE]])
    await reviewer.click()
    const strip = teamStrip(page)
    await expect(strip.getByRole('list', { name: 'Timeline' })).toContainText(
      'Told reviewer-1 to continue'
    )

    // It stops again with no report: nothing more is typed, and the team needs you.
    await expect(strip.getByRole('alert')).toHaveText(
      'The reviewer stopped before it reported, and did not go on after the app told it to continue. Look in its terminal.',
      SLOW
    )
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveText('1')

    // You ask it in its terminal; it reports, and the team no longer needs you.
    await typeLine(page, 'Go on')
    await expect(strip.getByRole('alert')).toHaveCount(0, SLOW)
    await expect
      .poll(() => typedByRole(scenario).at(-1), SLOW)
      .toEqual(['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.'])
    // The worker stops on the approval, as it should: it is not told to continue.
    await page.waitForTimeout(4000)
    expect(typedByRole(scenario).filter(([, line]) => line === CONTINUE_LINE)).toHaveLength(1)
    expect(typedByRole(scenario).at(-1)?.[0]).toBe('worker')
    await app.close()
  } finally {
    cleanup()
  }
})
