// A project with its reviewer switched off (#198): an issue's team is the
// worker alone, from Start to a cleaned-up merge. With the Approved gate on,
// your click on Merge is the approval. The fake `claude` and `gh` only.

import { expect, test } from '@playwright/test'
import { firstTeam, mergeableRules, merges } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  item,
  openSettings,
  saveSettings,
  setup,
  teamBlock,
  teamStrip
} from './pair-setup'

const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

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
    await saveSettings(settings)

    // Now nobody in a new team gives approvals: auto-merge by default is not offered.
    const again = await openSettings(page)
    await expect(again.getByRole('switch', { name: 'Reviewer' })).not.toBeChecked()
    await expect(again.getByLabel('Auto-merge by default')).toBeDisabled()
    await expect(again).toContainText(
      'Not offered: no role in this project gives approvals, so your click on Merge is the approval.'
    )
    await again.getByRole('button', { name: 'Close' }).click()

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = teamBlock(page, 3)
    const agents = pair.getByRole('list', { name: 'Agents of #3' }).getByRole('listitem')
    await expect(agents).toHaveCount(1, SLOW)
    await pair.getByRole('button', { name: /^Worker/ }).click()
    const strip = teamStrip(page)
    await expect(strip).toContainText('#3: implementing')
    await expect(strip).not.toContainText(/round \d/)

    // The worker opens its pull request while its checks still run.
    const { record, report } = firstTeam(userDataDir)
    scenario.setRules('gh', [
      ...mergeableRules(record().branch, HEAD, [
        { name: 'Checks', bucket: 'pending', state: 'IN_PROGRESS' }
      ]),
      ...scenario.rules('gh')
    ])
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    report('worker-1', 'waiting')
    await expect(strip).toContainText('#3: waiting for checks', SLOW)
    await expect(strip).toContainText('No auto-merge: your click on Merge is the approval.')
    await expect(strip).toContainText(
      'Approved: Nobody in this team gives approvals. Your click on Merge is the approval.'
    )

    // The checks pass: it is ready to merge, and waits for your click.
    scenario.setRules('gh', [
      ...mergeableRules(record().branch, HEAD, [
        { name: 'Checks', bucket: 'pass', state: 'SUCCESS' }
      ]),
      ...scenario.rules('gh')
    ])
    report('worker-1', 'waiting')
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
