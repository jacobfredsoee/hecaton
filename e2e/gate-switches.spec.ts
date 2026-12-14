// A switch for each merge gate in a project's settings (#197): a gate that is
// off is left out, for the Merge button and for auto-merge alike.

import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule, FakeScenario } from '../test/helpers/fakes'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, gate, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Project settings' })
}

/** GitHub as the pair's pull request needs it: open and mergeable on HEAD, with these checks. */
function githubRules(
  scenario: FakeScenario,
  branch: string,
  checks: { name: string; bucket: string; state: string }[]
): FakeRule[] {
  const pullRequest = {
    number: 12,
    state: 'OPEN',
    headRefName: branch,
    headRefOid: HEAD,
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/fredsoe-io/app/pull/12'
  }
  return [
    {
      argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
      stdout: JSON.stringify([pullRequest])
    },
    {
      argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(pullRequest)
    },
    {
      argsPrefix: ['pr', 'checks', '12'],
      stdout: JSON.stringify(checks.map((check) => ({ ...check, workflow: 'CI', link: '' })))
    },
    {
      argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
      stdout: JSON.stringify([
        { status: 'completed', conclusion: 'success', headSha: 'f00', url: 'u' }
      ])
    },
    { argsPrefix: ['pr', 'merge', '12'], stdout: '' },
    ...(JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[])
  ]
}

function reporter(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const record = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
  const log = () => join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
  const report = (agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
    const { role, token } = record().agents.find(
      (candidate: { id: string }) => candidate.id === agent
    )
    execFileSync(process.execPath, [
      REPORT,
      ...args,
      '--log',
      log(),
      '--agent',
      agent,
      '--role',
      role,
      '--token',
      token
    ])
  }
  const lines = () =>
    readFileSync(log(), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { type: string; via?: string })
  return { record, report, lines }
}

const merges = (scenario: FakeScenario) =>
  scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')

const gateList = (page: Page) => page.getByRole('list', { name: 'Merge gates' })

test('has a switch per gate, all on, and with Checks off merges a pull request whose check failed', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    const settings = await openSettings(page)
    const gates = settings.getByRole('group', { name: 'Merge gates' })
    const switches = gates.getByRole('switch')
    await expect(switches).toHaveCount(4)
    for (const name of ['Approved', 'Checks', 'Blockers', 'Main healthy']) {
      await expect(gates.getByRole('switch', { name })).toBeChecked()
    }
    await expect(gates.getByRole('switch', { name: 'Checks' })).toHaveAccessibleDescription(
      'Off: checks are not waited for. A conflict still stops the merge.'
    )
    await expect(gates).toContainText(
      'Gate switches apply at once, also to pairs that are running.'
    )
    await gates.getByRole('switch', { name: 'Checks' }).uncheck()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const { record, report } = reporter(userDataDir)
    scenario.setRules(
      'gh',
      githubRules(scenario, record().branch, [{ name: 'e2e', bucket: 'fail', state: 'FAILURE' }])
    )

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)

    const strip = page.getByRole('region', { name: 'Pair status' })
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    // Conflicts stands in for Checks, and the failed check is not shown.
    await expect(gate(page, 'Conflicts')).toHaveText('Conflicts: No conflicts with main.')
    await expect(gateList(page).getByRole('listitem')).toHaveCount(4)
    await expect(gate(page, 'Checks')).toHaveCount(0)
    await expect(strip).not.toContainText('Checks failed')
    await merge.click()

    await expect(strip).toContainText('PR #12 is merged.', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', {
      timeout: 30_000
    })
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('with Approved off and auto-merge on, merges a pull request with no verdict', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    const settings = await openSettings(page)
    await settings.getByLabel('Auto-merge by default').check()
    await settings
      .getByRole('group', { name: 'Merge gates' })
      .getByRole('switch', { name: 'Approved' })
      .uncheck()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const { record, report, lines } = reporter(userDataDir)
    // The checks still run, so the merge waits for them and the strip can be read.
    scenario.setRules(
      'gh',
      githubRules(scenario, record().branch, [
        { name: 'Checks', bucket: 'pending', state: 'IN_PROGRESS' }
      ])
    )
    await expect(page.getByRole('checkbox', { name: 'Auto-merge' })).toBeChecked(SLOW)

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(gate(page, 'Checks')).toContainText('Still running: Checks.', SLOW)
    await expect(gate(page, 'Approved')).toHaveCount(0)
    await expect(strip).toContainText('Not ready: Checks')

    // The checks pass. A report from the team reads the gates again at once.
    scenario.setRules(
      'gh',
      githubRules(scenario, record().branch, [{ name: 'Checks', bucket: 'pass', state: 'SUCCESS' }])
    )
    report('worker-1', 'waiting')
    await expect(strip).toContainText('PR #12 is merged.', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    expect(lines().filter((line) => line.type === 'verdict')).toEqual([])
    expect(lines().filter((line) => line.type === 'merged')).toMatchObject([{ via: 'auto' }])
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', {
      timeout: 30_000
    })
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
