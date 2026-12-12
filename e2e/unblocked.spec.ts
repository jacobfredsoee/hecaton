// "Start when unblocked" (#117): a chain of three issues, each blocked by the
// one before, is lined up in one go with one place, and moves on as its
// blockers close or lose their pair.

import { expect, test, type Page } from '@playwright/test'
import type { FakeRule } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

/** A: #3. B: #4, blocked by #3. C: #5, blocked by #4. Closing A leaves #3 out of the list. */
function chain(open: number[]): FakeRule[] {
  const issues = [
    { number: 3, title: 'Mirror figure', body: '' },
    { number: 4, title: 'Detailed map', body: 'Blocked by #3' },
    { number: 5, title: 'Map data', body: 'Blocked by #4' }
  ]
  return [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(
        issues
          .filter((issue) => open.includes(issue.number))
          .map((issue) => ({
            ...issue,
            labels: [],
            url: `https://github.com/fredsoe-io/app/issues/${issue.number}`,
            updatedAt: `2026-12-11T1${issue.number}:00:00Z`
          }))
      )
    },
    { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
  ]
}

/** The pairs listed under Queued in the agents pane. */
function queuedPairs(page: Page) {
  return page
    .getByRole('region', { name: 'Agents', exact: true })
    .getByRole('region', { name: 'Queued', exact: true })
}

async function stopPair(page: Page, number: number): Promise<void> {
  const pair = page.getByRole('region', { name: `Pair on #${number}` })
  await pair.getByRole('button', { name: 'Stop', exact: true }).click()
  await pair
    .getByRole('dialog', { name: `Stop the pair on #${number}` })
    .getByRole('button', { name: 'Stop' })
    .click()
  await expect(pair).toHaveCount(0)
}

test('queues a chain of three with one place: B starts once A is closed, and C leaves when B is stopped', async () => {
  const { base, work, scenario } = setup()
  scenario.setRules('gh', chain([3, 4, 5]))
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    // A runs, and takes the one place.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Mirror figure')).toBeVisible()

    // C cannot wait for B yet: no pair works on B, and it says so.
    const c = item(page, 'Blocked', 'Map data')
    const cWhen = c.getByRole('button', { name: 'Start when unblocked' })
    await expect(cWhen).toBeDisabled()
    await expect(c).toContainText('Start when unblocked: #4 is not running or queued.')
    await expect(c.getByRole('button', { name: 'Start anyway' })).toBeEnabled()

    // B waits for A, with no place in line and nothing started.
    await item(page, 'Blocked', 'Detailed map')
      .getByRole('button', { name: 'Start when unblocked' })
      .click()
    await expect(item(page, 'Queued', 'Detailed map')).toContainText('waits for #3')

    // Now C can wait for B. From the issue view, which says what happens.
    await expect(cWhen).toBeEnabled()
    await c.getByRole('button', { name: 'Map data' }).click()
    const view = page.getByRole('region', { name: 'Issue', exact: true })
    await view.getByRole('button', { name: 'Start when unblocked' }).click()
    await expect(view.getByRole('status')).toHaveText('#5 starts after #4 is closed.')
    await expect(item(page, 'Queued', 'Map data')).toContainText('waits for #4')

    const queued = queuedPairs(page)
    await expect(queued.getByRole('listitem')).toHaveText([
      /#4 Detailed map\s*waits for #3\s*Remove/,
      /#5 Map data\s*waits for #4\s*Remove/
    ])
    expect(scenario.sessions()).toHaveLength(1)

    // A's issue closes on GitHub. B moves on into the line, behind A's place.
    scenario.setRules('gh', chain([4, 5]))
    await page
      .getByRole('region', { name: 'Issues' })
      .getByRole('button', { name: 'Refresh' })
      .click()
    await expect(item(page, 'Queued', 'Detailed map')).toContainText('1st in line')
    await expect(queued.getByRole('listitem')).toHaveText([
      /#4 Detailed map\s*1st in line\s*Remove/,
      /#5 Map data\s*waits for #4\s*Remove/
    ])

    // A's place frees, and B starts in it. C keeps waiting, for a running B.
    await stopPair(page, 3)
    const b = page.getByRole('region', { name: 'Pair on #4' })
    await expect(b.getByRole('button', { name: /^Worker/ })).toContainText('working')
    await expect(item(page, 'Running', 'Detailed map')).toBeVisible()
    await expect(queued.getByRole('listitem')).toHaveText([/#5 Map data\s*waits for #4\s*Remove/])

    // B is stopped while its issue is open: C leaves the queue, and says why.
    await stopPair(page, 4)
    const left = queued.getByRole('listitem').filter({ hasText: 'Map data' })
    await expect(left).toContainText('not started')
    await expect(left.getByRole('alert')).toHaveText(
      'Could not start from the queue: #4 is still open, but no pair works on it.'
    )
    await expect(item(page, 'Blocked', 'Map data').getByRole('alert')).toContainText(
      '#4 is still open, but no pair works on it.'
    )
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      expect.stringMatching(/-app-3-worker$/),
      expect.stringMatching(/-app-4-worker$/)
    ])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
