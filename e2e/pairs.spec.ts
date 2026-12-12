import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { git } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

/** The pairs waiting their turn, in the agents pane (#100). */
function queuedPairs(page: Page) {
  return page
    .getByRole('region', { name: 'Agents', exact: true })
    .getByRole('region', { name: 'Queued', exact: true })
}

test('starts a pair, shows the worker under its issue, queues a second at the cap, and stopping the first starts it', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Mirror figure')).toContainText('Running')

    const pair = page.getByRole('region', { name: 'Pair on #3' })
    const worker = pair.getByRole('button', { name: /^Worker/ })
    await expect(worker).toContainText('working')
    await worker.click()
    // The project "work" has one repo, so the name leaves the repo out (#140).
    await expect(page.locator('[data-terminal-id]:visible .xterm-rows')).toContainText(
      'Attached to hecaton-work-3-worker'
    )

    // The worker was started in the base folder with its brief and the report command allowed.
    const start = scenario.calls().find((call) => call.args[0] === '--bg')
    expect(start?.cwd).toBe(work)
    expect(start?.args).toEqual(
      expect.arrayContaining([
        '--name',
        'hecaton-work-3-worker',
        '--append-system-prompt-file',
        'Start on issue fredsoe-io/app#3. Your brief has the steps.',
        '--allowed-tools'
      ])
    )
    expect(git(work, 'branch', '--list', 'hecaton/*')).toContain('hecaton/3-mirror-figure')

    // pairsAtOnce is 1: the second issue waits its turn (#100), with nothing started for it.
    await item(page, 'Ready', 'Check-in').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Queued', 'Check-in')).toContainText('1st in line')
    await expect(item(page, 'Ready', 'Check-in')).toHaveCount(0)
    const queued = queuedPairs(page)
    await expect(queued.getByRole('listitem')).toHaveText([/#6 Check-in\s*1st in line\s*Remove/])
    expect(scenario.sessions()).toHaveLength(1)
    expect(git(work, 'branch', '--list', 'hecaton/6-*')).toBe('')

    await pair.getByRole('button', { name: 'Stop', exact: true }).click()
    const confirm = pair.getByRole('dialog', { name: 'Stop the pair on #3' })
    await expect(confirm).toContainText(
      'The branch hecaton/3-mirror-figure and any pull request are kept.'
    )
    await confirm.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByRole('region', { name: 'Pair on #3' })).toHaveCount(0)
    await expect(item(page, 'Ready', 'Mirror figure')).toBeVisible()

    // The freed place goes to the queued issue: its worker is started by the fake claude.
    const next = page.getByRole('region', { name: 'Pair on #6' })
    await expect(next.getByRole('button', { name: /^Worker/ })).toContainText('working')
    await expect(item(page, 'Running', 'Check-in')).toContainText('Running')
    await expect(queued).toHaveCount(0)
    const starts = scenario.calls().filter((call) => call.args[0] === '--bg')
    expect(starts.map((call) => call.args)).toEqual([
      expect.arrayContaining(['Start on issue fredsoe-io/app#3. Your brief has the steps.']),
      expect.arrayContaining(['Start on issue fredsoe-io/app#6. Your brief has the steps.'])
    ])
    expect(git(work, 'branch', '--list', 'hecaton/*')).toContain('hecaton/6-check-in')
    const [first, second] = scenario.sessions()
    expect(first).toMatchObject({ name: 'hecaton-work-3-worker', state: 'done' })
    expect(first?.status).toBeUndefined()
    expect(second).toMatchObject({ name: 'hecaton-work-6-worker' })
    expect(second?.status).toBeDefined()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('removes a queued pair with no confirmation, and its issue is back under Ready (#100)', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Mirror figure')).toBeVisible()
    // Started from the issue view (#85), which says it was queued and where.
    await item(page, 'Ready', 'Check-in').getByRole('button', { name: 'Check-in' }).click()
    const view = page.getByRole('region', { name: 'Issue', exact: true })
    await view.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(view.getByRole('status')).toHaveText(
      'Queued, 1st in line. It starts when a pair is free.'
    )
    await expect(view).toContainText('Queued')
    await expect(item(page, 'Queued', 'Check-in')).toContainText('1st in line')

    const queued = queuedPairs(page)
    await queued
      .getByRole('listitem')
      .filter({ hasText: 'Check-in' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(queued).toHaveCount(0)
    await expect(item(page, 'Ready', 'Check-in')).toBeVisible()
    await expect(view.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect(view.getByRole('status')).toHaveCount(0)
    await expect(
      page.getByRole('region', { name: 'Issues' }).getByRole('region', { name: 'Queued' })
    ).toHaveCount(0)
    // Nothing was ever started for it, and the running pair goes on.
    expect(scenario.sessions()).toHaveLength(1)
    expect(git(work, 'branch', '--list', 'hecaton/6-*')).toBe('')
    await expect(page.getByRole('region', { name: 'Pair on #3' })).toBeVisible()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('starts a blocked issue with Start anyway, after naming its open blockers', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    const blocked = item(page, 'Blocked', 'Detailed map')
    await blocked.getByRole('button', { name: 'Start anyway' }).click()
    const confirm = blocked.getByRole('dialog', { name: 'Start #4 anyway' })
    await expect(confirm).toContainText('It is blocked by fredsoe-io/app#5, which is still open.')
    await confirm.getByRole('button', { name: 'Start anyway' }).click()
    await expect(item(page, 'Running', 'Detailed map')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Pair on #4' })).toBeVisible()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('refuses to use a main checkout with uncommitted changes, and says why', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const settings = page.getByRole('dialog', { name: 'Project settings' })
    await settings.getByLabel('Let the first pair use the main checkout').check()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    writeFileSync(join(work, 'README.md'), 'my unsaved work')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const reason = item(page, 'Ready', 'Mirror figure').getByRole('alert')
    await expect(reason).toContainText('has uncommitted changes, so the app will not switch it')
    await expect(reason).toContainText('README.md')
    expect(git(work, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
    expect(scenario.sessions()).toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
