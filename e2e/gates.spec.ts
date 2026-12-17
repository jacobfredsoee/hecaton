import { expect, test } from '@playwright/test'
import type { FakeRule } from '../test/helpers/fakes'
import { firstTeam, mergeableRules } from './fix-setup'
import { launchApp } from './launch'
import { addProject, gate, item, setup, teamBlock, teamStrip } from './pair-setup'

const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

test('shows the merge gates in the strip, and shows them change', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = teamBlock(page, 3)
    await pair.getByRole('button', { name: /^Worker/ }).click()

    const { record, report } = firstTeam(userDataDir)

    const rules = scenario.rules('gh')
    const withChecks = (bucket: 'pending' | 'pass'): FakeRule[] => [
      ...mergeableRules(record().branch, HEAD, [
        { name: 'Checks', bucket, state: bucket === 'pass' ? 'SUCCESS' : 'IN_PROGRESS' }
      ]),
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
    await expect(teamStrip(page)).toContainText('Checks running')
    await expect(teamStrip(page)).toContainText('No conflicts')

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
