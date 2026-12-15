// A project with its reviewer switched off (#198): an issue's team is the
// worker alone, from Start to a cleaned-up merge. With the Approved gate on,
// your click on Merge is the approval. The fake `claude` and `gh` only.

import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule, FakeScenario } from '../test/helpers/fakes'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Project settings' })
}

/** GitHub as the worker's pull request needs it: open and mergeable on HEAD, with one check. */
function githubRules(
  scenario: FakeScenario,
  branch: string,
  bucket: 'pending' | 'pass'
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
  const state = bucket === 'pass' ? 'SUCCESS' : 'IN_PROGRESS'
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
      stdout: JSON.stringify([{ name: 'Checks', bucket, state, workflow: 'CI', link: '' }])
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

/** Reports as the worker, with the report command and the token from the pair's record. */
function reporter(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const record = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
  const report = (...args: string[]) => {
    const { id, role, token } = record().agents[0]
    const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
    execFileSync(process.execPath, [
      REPORT,
      ...args,
      ...['--log', log, '--agent', id, '--role', role, '--token', token]
    ])
  }
  return { record, report }
}

const merges = (scenario: FakeScenario) =>
  scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')

test('with the reviewer off, the worker alone goes from Start to a merge through the button', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    // The reviewer's switch can be turned off.
    const settings = await openSettings(page)
    const reviewerSwitch = settings
      .getByRole('group', { name: 'Roles' })
      .getByRole('switch', { name: 'Reviewer' })
    await expect(reviewerSwitch).toBeEnabled()
    await reviewerSwitch.uncheck()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    // Now nobody in a new team gives approvals: auto-merge by default is not offered.
    const again = await openSettings(page)
    await expect(again.getByRole('switch', { name: 'Reviewer' })).not.toBeChecked()
    await expect(again.getByLabel('Auto-merge by default')).toBeDisabled()
    await expect(again).toContainText(
      'Not offered: no role in this project gives approvals, so your click on Merge is the approval.'
    )
    await again.getByRole('button', { name: 'Close' }).click()

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    const agents = pair.getByRole('list', { name: 'Agents of #3' }).getByRole('listitem')
    await expect(agents).toHaveCount(1, SLOW)
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip).toContainText('#3: implementing')
    await expect(strip).not.toContainText(/round \d/)

    // The worker opens its pull request while its checks still run.
    const { record, report } = reporter(userDataDir)
    scenario.setRules('gh', githubRules(scenario, record().branch, 'pending'))
    report('pr-opened', '--pr', '12', '--sha', HEAD)
    report('waiting')
    await expect(strip).toContainText('#3: waiting for checks', SLOW)
    await expect(strip).toContainText('No auto-merge: your click on Merge is the approval.')
    await expect(strip).toContainText(
      'Approved: Nobody in this team gives approvals. Your click on Merge is the approval.'
    )

    // The checks pass: it is ready to merge, and waits for your click.
    scenario.setRules('gh', githubRules(scenario, record().branch, 'pass'))
    report('waiting')
    await expect(strip).toContainText('#3: ready to merge', SLOW)
    for (const words of ['in review', 'approved', 'waiting for reviewer', /round \d/]) {
      await expect(strip).not.toContainText(words)
    }
    // Nobody was started when the pull request was reported, and nothing merged by itself.
    await expect(agents).toHaveCount(1)
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      expect.stringMatching(/-worker$/)
    ])
    expect(merges(scenario)).toEqual([])

    await strip.getByRole('button', { name: 'Merge' }).click()
    await expect(strip).toContainText('PR #12 is merged.', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', {
      timeout: 30_000
    })
    expect(scenario.sessions().map((session) => session.status)).toEqual([undefined])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
