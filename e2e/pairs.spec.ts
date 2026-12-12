import { expect, test, type Locator, type Page } from '@playwright/test'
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

// `window.getComputedStyle`, as a type only: evaluate callbacks run inside the window.
interface StyleWindow {
  getComputedStyle(element: unknown): { getPropertyValue(name: string): string }
}

/** Some of an element's computed style, by property name. */
function styleOf(locator: Locator, properties: string[]): Promise<Record<string, string>> {
  return locator.evaluate((node, names) => {
    const style = (globalThis as unknown as StyleWindow).getComputedStyle(node)
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]))
  }, properties)
}

const LINE = ['border-bottom-width', 'border-bottom-style', 'border-bottom-color']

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

test('draws each pair as a block with the line of an issue row under it, and its title as bright as an issue title (#146)', async () => {
  const long = 'Check-in with a title long enough to run past the edge of the agents pane'
  const { base, work, scenario } = setup({ 6: long })
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const settings = page.getByRole('dialog', { name: 'Project settings' })
    await settings.getByLabel('Pairs at once').fill('2')
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    // Two pairs running and a third queued.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Mirror figure')).toBeVisible()
    await item(page, 'Ready', 'Check-in').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Check-in')).toBeVisible()
    await item(page, 'Ready', 'Map data').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Queued', 'Map data')).toContainText('1st in line')
    const first = page.getByRole('region', { name: 'Pair on #3' })
    const second = page.getByRole('region', { name: 'Pair on #6' })
    await expect(first.getByRole('button', { name: /^Worker/ })).toContainText('working')
    await expect(second.getByRole('button', { name: /^Worker/ })).toContainText('working')

    // An issue in the list, with nothing selected: what a pair is drawn like.
    const issue = item(page, 'Blocked', 'Detailed map')
    const issueLine = await styleOf(issue, LINE)
    const issueTitle = await styleOf(issue.locator('.issue-title'), ['color', 'font-size'])
    const issueNumber = await styleOf(issue.locator('.issue-number'), ['color'])
    expect(issueLine['border-bottom-style']).toBe('solid')
    expect(issueTitle['color']).not.toBe(issueNumber['color'])

    const queued = queuedPairs(page).getByRole('listitem')
    for (const pair of [first, second, queued]) {
      // It ends with the same line as an issue row.
      expect(await styleOf(pair, LINE)).toEqual(issueLine)
      // Its title is in an issue title's colour and size, its number as muted as an issue's.
      expect(await styleOf(pair.locator('.pair-title'), ['color', 'font-size'])).toEqual(issueTitle)
      expect(await styleOf(pair.locator('.pair-number'), ['color'])).toEqual(issueNumber)
    }
    // The title is brighter than the agent under it, which is not selected.
    const worker = await styleOf(first.getByRole('button', { name: /^Worker/ }), ['color'])
    expect(worker['color']).not.toBe(issueTitle['color'])

    // The line is under the pair's agents, so they read as one block.
    const block = await first.boundingBox()
    const agents = await first.getByRole('list').boundingBox()
    expect(block && agents && agents.y + agents.height <= block.y + block.height).toBe(true)

    // A long title stays on one line and ends in "...", so Stop stays in view.
    const title = second.locator('.pair-title')
    await expect(title).toHaveText(`#6 ${long}`)
    expect(await styleOf(title, ['white-space', 'text-overflow'])).toEqual({
      'white-space': 'nowrap',
      'text-overflow': 'ellipsis'
    })
    expect(await title.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
    const pane = await page.getByRole('region', { name: 'Agents', exact: true }).boundingBox()
    const stop = await second.getByRole('button', { name: 'Stop', exact: true }).boundingBox()
    expect(pane && stop && stop.x + stop.width <= pane.x + pane.width).toBe(true)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
