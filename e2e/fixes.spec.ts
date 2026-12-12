// A pull request that cannot merge after its approval (#88): the app tells the
// worker its checks failed, the worker pushes a fix, and the reviewer is
// handed the new head.

import { expect, test } from '@playwright/test'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'
import { github, script, SHA1, SHA2 } from './fix-setup'

const SLOW = { timeout: 30_000 }

test('failed checks after an approval: the worker is told, fixes, and the reviewer gets the new head', async () => {
  // Four hand-offs, each when its session is next seen idle.
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'fail', main: 'success' }))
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
      // Approved: the worker stops, as its role says.
      { role: 'worker', on: 'posted a verdict', reports: [] },
      {
        role: 'worker',
        on: 'Checks failed',
        reports: [
          ['implementing'],
          ['checks'],
          ['pr-updated', '--pr', '12', '--sha', SHA2],
          ['waiting']
        ]
      },
      {
        role: 'reviewer',
        on: 'pushed new commits',
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA2], ['waiting']]
      },
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const lines = () => scenario.typed().map(({ name, line }) => [name.split('-').pop(), line])
    await expect
      .poll(lines, SLOW)
      .toContainEqual(['worker', 'Checks failed on PR #12. Read them and fix.'])
    // The fix is on GitHub now, and its checks pass.
    scenario.setRules('gh', github({ head: SHA2, checks: 'pass', main: 'success' }))

    await expect.poll(lines, SLOW).toEqual([
      ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.'],
      ['worker', 'Checks failed on PR #12. Read them and fix.'],
      ['reviewer', 'The worker pushed new commits to PR #12. Review the new head.'],
      ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.']
    ])
    const strip = page.getByRole('region', { name: 'Pair status' })
    // Not a review round.
    await expect(strip).toContainText('round 1 of 3')
    await expect(strip.getByRole('button', { name: 'Merge' })).toBeEnabled(SLOW)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
