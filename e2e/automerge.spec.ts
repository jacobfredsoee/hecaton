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

async function autoMergeByDefault(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Project settings' })
  await settings.getByLabel('Auto-merge by default').check()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(settings).toHaveCount(0)
}

/** GitHub as the pair's pull request needs it: open, green, and mergeable on HEAD. */
function githubRules(scenario: FakeScenario, branch: string): FakeRule[] {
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
    { argsPrefix: ['pr', 'merge', '12'], stdout: '' },
    ...(JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[])
  ]
}

function reporter(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const record = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
  const report = (agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
    const { role, token } = record().agents.find(
      (candidate: { id: string }) => candidate.id === agent
    )
    const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
    execFileSync(process.execPath, [
      REPORT,
      ...args,
      '--log',
      log,
      '--agent',
      agent,
      '--role',
      role,
      '--token',
      token
    ])
  }
  return { record, report }
}

const merges = (scenario: FakeScenario) =>
  scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')

test('merges an approved, green pull request with no click', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await autoMergeByDefault(page)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const { record, report } = reporter(userDataDir)
    scenario.setRules('gh', githubRules(scenario, record().branch))
    // The pair takes the project's default.
    await expect(page.getByRole('checkbox', { name: 'Auto-merge' })).toBeChecked(SLOW)

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)

    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip).toContainText('PR #12 is merged.', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    expect(record().status).not.toBe('running')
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

test('does not merge with an open blocker, and merges once the blocker closes', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await autoMergeByDefault(page)
    const blocked = item(page, 'Blocked', 'Detailed map')
    await blocked.getByRole('button', { name: 'Start anyway' }).click()
    await blocked
      .getByRole('dialog', { name: 'Start #4 anyway' })
      .getByRole('button', { name: 'Start anyway' })
      .click()
    const pair = page.getByRole('region', { name: 'Pair on #4' })
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const { record, report } = reporter(userDataDir)
    const rules = githubRules(scenario, record().branch)
    scenario.setRules('gh', rules)

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)
    await expect(gate(page, 'Approved').getByRole('img')).toHaveAccessibleName('Passes', SLOW)
    await expect(gate(page, 'Blockers')).toHaveText('Blockers: Blocked by fredsoe-io/app#5 (open).')
    await expect(gate(page, 'Blockers').getByRole('img')).toHaveAccessibleName('Stops the merge')
    await page.waitForTimeout(12_000)
    expect(merges(scenario)).toEqual([])

    // Issue #5 is closed on GitHub: it leaves the open issue list.
    scenario.setRules(
      'gh',
      rules.map((rule) =>
        rule.argsPrefix?.[0] === 'issue' && rule.stdout
          ? {
              ...rule,
              stdout: JSON.stringify(
                (JSON.parse(rule.stdout) as { number: number }[]).filter(
                  (issue) => issue.number !== 5
                )
              )
            }
          : rule
      )
    )
    await page
      .getByRole('region', { name: 'Issues' })
      .getByRole('button', { name: 'Refresh' })
      .click()
    await expect(page.getByRole('region', { name: 'Pair status' })).toContainText(
      'PR #12 is merged.',
      SLOW
    )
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
