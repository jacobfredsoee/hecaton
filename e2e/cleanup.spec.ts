import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule } from '../test/helpers/fakes'
import { git } from '../test/helpers/git'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, gate, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const SLOW = { timeout: 20_000 }

function run(conclusion: 'success' | 'failure'): FakeRule {
  return {
    argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
    stdout: JSON.stringify([{ status: 'completed', conclusion, headSha: 'f00', url: 'u' }])
  }
}

test('cleans up after a merge, lists the pair as done, and marks a failing main red', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const pairsFile = join(userDataDir, 'pairs', `${projectId}.json`)
    const records = () => JSON.parse(readFileSync(pairsFile, 'utf8')).pairs
    const report = (pairIndex: number, agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
      const record = records()[pairIndex]
      const { role, token } = record.agents.find(
        (candidate: { id: string }) => candidate.id === agent
      )
      const log = join(userDataDir, 'events', projectId, `${record.id}.jsonl`)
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

    // The pull request's head is the branch's own commit, so it counts as merged locally.
    const branch = records()[0].branch as string
    const head = git(work, 'rev-parse', branch)
    const pullRequest = (number: number, headRefName: string, headRefOid: string) => ({
      number,
      state: 'OPEN',
      headRefName,
      headRefOid,
      isDraft: false,
      mergeable: 'MERGEABLE',
      url: `https://github.com/fredsoe-io/app/pull/${number}`
    })
    const baseRules = JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[]
    const rules = (pipeline: FakeRule): FakeRule[] => [
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head', branch],
        stdout: JSON.stringify([pullRequest(12, branch, head)])
      },
      {
        argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify(pullRequest(12, branch, head))
      },
      {
        argsPrefix: ['pr', 'view', '13', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify(pullRequest(13, 'other', 'abc1234'))
      },
      {
        argsPrefix: ['pr', 'checks'],
        stdout: JSON.stringify([
          { name: 'Checks', bucket: 'pass', state: 'SUCCESS', workflow: 'CI', link: '' }
        ])
      },
      pipeline,
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' },
      ...baseRules
    ]
    scenario.setRules('gh', rules(run('success')))

    report(0, 'worker-1', 'pr-opened', '--pr', '12', '--sha', head)
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    report(0, 'reviewer-1', 'verdict', '--verdict', 'approve', '--sha', head)
    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip.getByRole('button', { name: 'Merge' })).toBeEnabled(SLOW)
    await strip.getByRole('button', { name: 'Merge' }).click()
    await expect(strip).toContainText('PR #12 is merged.', SLOW)

    // Cleaned up: sessions stopped and kept, the slot free, the branch gone, the pair under Done.
    const done = page.locator('details.agents-done')
    await expect(done.locator('summary')).toHaveText('Done (1)', SLOW)
    expect(scenario.sessions().map((session) => session.status)).toEqual([undefined, undefined])
    expect(records()[0].status).toBe('done')
    expect(git(work, 'branch', '--list', branch)).toBe('')

    // The default branch fails after the merge: the repo is marked red on its issues.
    scenario.setRules('gh', rules(run('failure')))
    const issues = page.getByRole('region', { name: 'Issues' })
    await expect(
      issues.getByRole('alert').filter({ hasText: 'the default branch failed after a merge' })
    ).toBeVisible({
      timeout: 60_000
    })
    await expect(item(page, 'Ready', 'Check-in')).toContainText('main failed')

    // Another pair in the same repo: its Main healthy gate is closed.
    await item(page, 'Ready', 'Check-in').getByRole('button', { name: 'Start' }).click()
    const second = page.getByRole('region', { name: 'Pair on #6' })
    await second.getByRole('button', { name: /^Worker/ }).click()
    report(1, 'worker-1', 'pr-opened', '--pr', '13', '--sha', 'abc1234')
    await expect(gate(page, 'Main healthy')).toHaveText(
      'Main healthy: The latest run on main failed.',
      SLOW
    )
    await expect(gate(page, 'Main healthy').getByRole('img')).toHaveAccessibleName(
      'Stops the merge'
    )
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
