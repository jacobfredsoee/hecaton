// A pair that nobody acts on is shown as stuck, and needs you (#88). The app
// is launched with a short wait, so "a few minutes" passes in a test.

import { expect, test } from '@playwright/test'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'
import { github, RUN_URL, script, SHA1 } from './fix-setup'

const SLOW = { timeout: 30_000 }
const SHORT_WAIT = { HECATON_E2E_STUCK_MS: '1500' }

test('a pair whose agents are idle while a gate stays closed is shown as stuck', async () => {
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pass', main: 'success' }))
    script(scenario, [
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
      },
      {
        role: 'reviewer',
        on: 'start',
        reports: [
          ['reviewing'],
          ['verdict', '--verdict', 'request-changes', '--sha', SHA1],
          ['waiting']
        ]
      },
      // The worker reads the verdict and does nothing about it.
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    const { app, page } = await launchApp({ scenario, env: SHORT_WAIT })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip.getByRole('alert').filter({ hasText: 'Stuck' })).toContainText(
      'Approved: The reviewer requested changes.',
      SLOW
    )
    await expect(pair).toContainText('stuck')
    // The worker was handed the verdict: it no longer waits for the reviewer.
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('idle')
    await expect(page.getByLabel('1 need you')).toHaveText('1')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('a failing default branch that holds an approved pair is said once, for the project, with its run', async () => {
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pass', main: 'failure' }))
    script(scenario, [
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
      },
      {
        role: 'reviewer',
        on: 'start',
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
      },
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    const { app, page } = await launchApp({ scenario, env: SHORT_WAIT })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const agents = page.getByRole('region', { name: 'Agents' })
    const notice = agents.getByRole('alert').filter({ hasText: 'fredsoe-io/app:' })
    await expect(notice).toHaveText(
      'fredsoe-io/app: The latest run on main failed. It holds back PR #12, and no agent in a pair can fix it. Open the run',
      SLOW
    )
    await expect(notice.getByRole('link', { name: 'Open the run' })).toHaveAttribute(
      'href',
      RUN_URL
    )
    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip.getByRole('alert').filter({ hasText: 'Stuck' })).toContainText(
      'Main healthy: The latest run on main failed. No agent in the pair can fix it.'
    )
    // One need, for the project: no agent is marked, and nothing is typed to the worker for it.
    await expect(page.getByLabel('1 need you')).toHaveText('1')
    await expect(pair.getByRole('img', { name: 'Needs you' })).toHaveCount(0)
    expect(scenario.typed().map(({ line }) => line)).toEqual([
      'The reviewer posted a verdict on PR #12. Read it and continue.'
    ])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
