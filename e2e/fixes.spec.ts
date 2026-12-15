// A pull request that cannot merge after its approval (#88): the app tells the
// worker its checks failed, the worker pushes a fix, and the reviewer is
// handed the new head. And once the librarian has pushed, a conflict in the
// docs alone goes to the librarian (#218).

import { expect, test } from '@playwright/test'
import { launchApp } from './launch'
import { addProject, item, setup, switchLibrarianOn, teamBlock, teamStrip } from './pair-setup'
import { github, script, SHA1, SHA2, wikiConflict } from './fix-setup'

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
    const pair = teamBlock(page, 3)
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
    const strip = teamStrip(page)
    // Not a review round.
    await expect(strip).toContainText('round 1 of 3')
    await expect(strip.getByRole('button', { name: 'Merge' })).toBeEnabled(SLOW)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test("a conflict in a wiki page after the librarian's push: the docs line goes to the librarian", async () => {
  test.setTimeout(90_000)
  const { base, work, origin, scenario } = setup()
  try {
    // The librarian's push, a real commit, conflicts with main in docs/wiki/index.md only.
    const head = wikiConflict(base.path, origin)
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
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
      },
      { role: 'worker', on: 'posted a verdict', reports: [['signed-off', '--pr', '12']] },
      {
        role: 'librarian',
        on: 'start',
        reports: [['filing'], ['pr-updated', '--pr', '12', '--sha', head], ['waiting']]
      },
      {
        role: 'reviewer',
        on: 'pushed new commits',
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', head], ['waiting']]
      },
      { role: 'librarian', on: 'posted a verdict', reports: [['waiting']] },
      { role: 'librarian', on: 'in the docs', reports: [['filing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchLibrarianOn(page)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // Once the librarian is started, GitHub shows its push, which conflicts with main.
    const pair = teamBlock(page, 3)
    await expect(pair.getByRole('button', { name: /^Librarian/ })).toBeVisible(SLOW)
    scenario.setRules('gh', github({ head, checks: 'pass', main: 'success', conflicting: true }))

    const lines = () => scenario.typed().map(({ name, line }) => [name.split('-').pop(), line])
    await expect.poll(lines, SLOW).toEqual([
      ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.'],
      ['reviewer', 'The librarian pushed new commits to PR #12. Review the new head.'],
      ['librarian', 'The reviewer posted a verdict on PR #12. Read it and continue.'],
      ['librarian', 'PR #12 conflicts with main in the docs. Update the branch and push.']
    ])
    // The worker gets no line for it.
    expect(lines().filter(([role]) => role === 'worker')).toHaveLength(1)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
