import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { createRepoWithOrigin, git, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

const GITHUB = 'https://github.com/fredsoe-io/app.git'

function issue(number: number, title: string, body = '') {
  return {
    number,
    title,
    body,
    labels: [],
    url: `https://github.com/fredsoe-io/app/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`
  }
}

/**
 * A project whose repo names GitHub as its origin but fetches from a local
 * bare repository, so the app runs real git with no network.
 */
function setup(): {
  base: { path: string; cleanup(): void }
  work: string
  scenario: FakeScenario
} {
  const base = tempFolder('hecaton-pair-')
  const origin = createRepoWithOrigin(base.path)
  git(origin.work, 'remote', 'set-url', 'origin', GITHUB)
  git(origin.work, 'config', `url.${origin.origin}.insteadOf`, GITHUB)
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify([
          issue(3, 'Mirror figure'),
          issue(4, 'Detailed map', 'Blocked by #5'),
          issue(5, 'Map data'),
          issue(6, 'Check-in')
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ]
  })
  return { base, work: origin.work, scenario }
}

async function addProject(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

function item(page: Page, group: string, title: string) {
  return page
    .getByRole('region', { name: 'Issues' })
    .getByRole('region', { name: group })
    .getByRole('listitem')
    .filter({ hasText: title })
}

test('starts a pair, shows the worker under its issue, refuses a second at the cap, and stops it', async () => {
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
    await expect(page.locator('[data-terminal-id]:visible .xterm-rows')).toContainText(
      /Attached to hecaton-.*-app-3-worker/
    )

    // The worker was started in the base folder with its brief and the report command allowed.
    const start = scenario.calls().find((call) => call.args[0] === '--bg')
    expect(start?.cwd).toBe(work)
    expect(start?.args).toEqual(
      expect.arrayContaining([
        '--append-system-prompt-file',
        'Start on issue fredsoe-io/app#3. Your brief has the steps.',
        '--allowed-tools'
      ])
    )
    expect(git(work, 'branch', '--list', 'hecaton/*')).toContain('hecaton/3-mirror-figure')

    // pairsAtOnce is 1.
    await item(page, 'Ready', 'Check-in').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Ready', 'Check-in').getByRole('alert')).toHaveText(
      'All 1 pair is busy. Stop one, or raise "Pairs at once" in Settings.'
    )

    await pair.getByRole('button', { name: 'Stop', exact: true }).click()
    const confirm = pair.getByRole('dialog', { name: 'Stop the pair on #3' })
    await expect(confirm).toContainText(
      'The branch hecaton/3-mirror-figure and any pull request are left as they are.'
    )
    await confirm.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByRole('region', { name: 'Pair on #3' })).toHaveCount(0)
    await expect(item(page, 'Ready', 'Mirror figure')).toBeVisible()
    expect(scenario.sessions()).toMatchObject([{ state: 'done' }])
    expect(scenario.sessions()[0]?.status).toBeUndefined()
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
