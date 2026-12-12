import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule } from '../test/helpers/fakes'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, gate, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

function checks(bucket: 'pending' | 'pass'): FakeRule {
  return {
    argsPrefix: ['pr', 'checks', '12', '-R', 'fredsoe-io/app'],
    stdout: JSON.stringify([
      {
        name: 'Checks',
        bucket,
        state: bucket === 'pass' ? 'SUCCESS' : 'IN_PROGRESS',
        workflow: 'CI',
        link: ''
      }
    ]),
    // gh exits 8 while checks are pending.
    exitCode: bucket === 'pass' ? 0 : 8
  }
}

test('shows the merge gates in the strip, and shows them change', async () => {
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
    const record = () => JSON.parse(readFileSync(pairsFile, 'utf8')).pairs[0]
    const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
    const report = (agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
      const { role, token } = record().agents.find(
        (candidate: { id: string }) => candidate.id === agent
      )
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

    const pullRequest = {
      number: 12,
      state: 'OPEN',
      headRefName: record().branch,
      headRefOid: HEAD,
      isDraft: false,
      mergeable: 'MERGEABLE',
      url: 'https://github.com/fredsoe-io/app/pull/12'
    }
    const rules = JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[]
    const withChecks = (bucket: 'pending' | 'pass'): FakeRule[] => [
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
        stdout: JSON.stringify([pullRequest])
      },
      {
        argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify(pullRequest)
      },
      checks(bucket),
      {
        argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
        stdout: JSON.stringify([
          { status: 'completed', conclusion: 'success', headSha: 'f00', url: 'u' }
        ])
      },
      ...rules
    ]
    scenario.setRules('gh', withChecks('pending'))

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    const gates = page.getByRole('list', { name: 'Merge gates' })
    await expect(gates).toBeVisible(SLOW)
    await expect(gates.getByRole('listitem')).toHaveText([
      'Approved: No verdict from the reviewer yet.',
      'Checks: Still running: Checks.',
      'Blockers: Not blocked by any issue.',
      'Main healthy: The latest run on main passed.'
    ])
    // A check mark or a stop sign in front of each gate, named for screen readers (#130).
    await expect(gate(page, 'Approved').getByRole('img')).toHaveAccessibleName('Stops the merge')
    await expect(gate(page, 'Checks').getByRole('img')).toHaveAccessibleName('Stops the merge')
    await expect(gate(page, 'Blockers').getByRole('img')).toHaveAccessibleName('Passes')
    await expect(gate(page, 'Main healthy').getByRole('img')).toHaveAccessibleName('Passes')
    await expect(page.getByRole('region', { name: 'Pair status' })).toContainText('Checks running')
    await expect(page.getByRole('region', { name: 'Pair status' })).toContainText('No conflicts')

    // CI passes and the reviewer approves the head commit.
    scenario.setRules('gh', withChecks('pass'))
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', 'abc1234')
    await expect(gates.getByRole('listitem')).toHaveText(
      [
        'Approved: Approved by the reviewer on the head commit.',
        'Checks: The one required check passed, and there are no conflicts.',
        'Blockers: Not blocked by any issue.',
        'Main healthy: The latest run on main passed.'
      ],
      SLOW
    )
    await expect(gates.getByRole('img', { name: 'Passes' })).toHaveCount(4)
    await expect(gate(page, 'Approved').getByRole('img')).toHaveAccessibleName('Passes')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
