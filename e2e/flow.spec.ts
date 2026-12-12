// The whole pair flow, from adding a project to a cleaned-up merge (design
// sections 11, 15 and 19). The fake `claude` plays the agents: at scripted
// moments its sessions run the real report command from their briefs.

import { expect, test, type ElectronApplication } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario, type FakeRule, type FakeScenario } from '../test/helpers/fakes'
import { createRepoWithOrigin, git, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, gate, item } from './pair-setup'

const SHA1 = 'aaa1111111111111111111111111111111111111'
const SHA2 = 'bbb2222222222222222222222222222222222222'
const SLOW = { timeout: 30_000 }

interface Step {
  role: 'worker' | 'reviewer'
  on: string
  reports: string[][]
}

/** The agents of a pair that goes through one round of changes, then is approved. */
const ONE_ROUND: Step[] = [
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
  {
    role: 'worker',
    on: 'posted a verdict',
    reports: [['addressing-feedback'], ['pr-updated', '--pr', '12', '--sha', SHA2], ['waiting']]
  },
  {
    role: 'reviewer',
    on: 'pushed new commits',
    reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA2], ['waiting']]
  },
  { role: 'worker', on: 'posted a verdict', reports: [['waiting']] }
]

function issue(repo: string, number: number, title: string, body = '') {
  return {
    number,
    title,
    body,
    labels: [],
    url: `https://github.com/fredsoe-io/${repo}/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`
  }
}

/**
 * A project "shop" with two repos, app and lib, that name GitHub as their
 * origin but fetch from local bare repositories, and GitHub as the fake `gh`
 * shows it: app#3 to work on, lib#2, and app's pull request #12 once opened.
 */
function setup(appIssueBody = '') {
  const base = tempFolder('hecaton-flow-')
  const project = join(base.path, 'shop')
  mkdirSync(project)
  for (const name of ['app', 'lib']) {
    const source = join(base.path, `${name}-source`)
    mkdirSync(source)
    const { origin } = createRepoWithOrigin(source)
    const work = join(project, name)
    git(base.path, 'clone', '--quiet', origin, work)
    const url = `https://github.com/fredsoe-io/${name}.git`
    git(work, 'remote', 'set-url', 'origin', url)
    git(work, 'config', `url.${origin}.insteadOf`, url)
  }
  const pullRequest = {
    number: 12,
    state: 'OPEN',
    headRefName: 'hecaton/3-mirror-figure',
    headRefOid: SHA2,
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/fredsoe-io/app/pull/12'
  }
  const libIssues = (open: boolean) => ({
    argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/lib'],
    stdout: JSON.stringify(open ? [issue('lib', 2, 'Map data')] : [])
  })
  const rules = (libOpen: boolean): FakeRule[] => [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([issue('app', 3, 'Mirror figure', appIssueBody)])
    },
    libIssues(libOpen),
    {
      argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
      stdout: JSON.stringify([pullRequest])
    },
    { argsPrefix: ['pr', 'list'], stdout: '[]' },
    {
      argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(pullRequest)
    },
    {
      argsPrefix: ['pr', 'checks', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([
        { name: 'Checks', bucket: 'pass', state: 'SUCCESS', workflow: 'CI', link: '' }
      ])
    },
    {
      argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
      stdout: JSON.stringify([
        { status: 'completed', conclusion: 'success', headSha: 'f00', url: 'u' }
      ])
    },
    { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
  ]
  const scenario = createFakeScenario({ gh: rules(true) })
  return { base, project, scenario, closeLibIssue: () => scenario.setRules('gh', rules(false)) }
}

function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}

const merges = (scenario: FakeScenario) =>
  scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')

async function autoMergeByDefault(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Project settings' })
  await settings.getByLabel('Auto-merge by default').check()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(settings).toHaveCount(0)
}

/** Replaces the system notifications with a recorder, inside the app. */
async function recordNotifications(app: ElectronApplication): Promise<() => Promise<string[]>> {
  await app.evaluate(({ Notification }) => {
    const bodies: string[] = []
    Object.assign(globalThis, { bodies })
    Notification.isSupported = () => true
    Notification.prototype.show = function (this: Electron.Notification) {
      bodies.push(this.body)
    }
  })
  return () => app.evaluate(() => (globalThis as unknown as { bodies: string[] }).bodies)
}

test('the button path: two repos, a pair through one round of changes, merged and cleaned up', async () => {
  const { base, project, scenario } = setup()
  try {
    script(scenario, ONE_ROUND)
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, project)
    // Both repos' issues, each with its repo.
    await expect(item(page, 'Ready', 'Mirror figure')).toContainText('app')
    await expect(item(page, 'Ready', 'Map data')).toContainText('lib')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const strip = page.getByRole('region', { name: 'Pair status' })
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    // The approval is handed to the worker while the gates open, so wait for it.
    await expect
      .poll(() => scenario.typed().map(({ name, line }) => [name.split('-').pop(), line]), SLOW)
      .toEqual([
        ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.'],
        ['reviewer', 'The worker pushed new commits to PR #12. Review the new head.'],
        ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.']
      ])
    await expect(strip).toContainText('round 2 of 3')

    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    expect(scenario.sessions().map((session) => session.status)).toEqual([undefined, undefined])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('the auto path: nothing merges until a blocker in the other repo closes', async () => {
  const { base, project, scenario, closeLibIssue } = setup('Blocked by fredsoe-io/lib#2')
  try {
    script(scenario, ONE_ROUND)
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, project)
    await autoMergeByDefault(page)
    const blocked = item(page, 'Blocked', 'Mirror figure')
    await blocked.getByRole('button', { name: 'Start anyway' }).click()
    await blocked
      .getByRole('dialog', { name: 'Start #3 anyway' })
      .getByRole('button', { name: 'Start anyway' })
      .click()

    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    await expect(gate(page, 'Approved').getByRole('img')).toHaveAccessibleName('Passes', SLOW)
    await expect(gate(page, 'Blockers')).toHaveText('Blockers: Blocked by fredsoe-io/lib#2 (open).')
    await expect(gate(page, 'Blockers').getByRole('img')).toHaveAccessibleName('Stops the merge')
    expect(merges(scenario)).toEqual([])

    closeLibIssue()
    await page
      .getByRole('region', { name: 'Issues' })
      .getByRole('button', { name: 'Refresh' })
      .click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('needing you: the question shows in the strip, with one notification', async () => {
  const { base, project, scenario } = setup()
  try {
    script(scenario, [
      {
        role: 'worker',
        on: 'start',
        reports: [['needs-you', '--question', 'Include archived rows?']]
      }
    ])
    const { app, page } = await launchApp({ scenario })
    const notifications = await recordNotifications(app)
    await addProject(app, page, project)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip.getByRole('alert')).toHaveText('Worker asks: Include archived rows?', SLOW)
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('needs you')
    await expect.poll(notifications).toEqual(['Include archived rows?'])
    // Still one, after the next look at what needs you.
    await page.waitForTimeout(6_000)
    expect(await notifications()).toEqual(['Include archived rows?'])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
