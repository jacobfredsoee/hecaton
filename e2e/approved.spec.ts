// Once the reviewer approves the head, the badges say where the pair stands on
// its way to a merge, not that each agent waits for the other (#89).

import { expect, test, type Page } from '@playwright/test'
import type { FakeRule } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'
import { github, script, SHA1, type GitHub } from './fix-setup'

const SLOW = { timeout: 30_000 }

/** GitHub as the fakes show it, with a merge that takes a few seconds. */
function rules(state: GitHub): FakeRule[] {
  return [{ argsPrefix: ['pr', 'merge', '12'], stdout: '', delayMs: 6000 }, ...github(state)]
}

/** The worker opens PR #12, the reviewer approves it, and the worker stops. */
const APPROVED = [
  {
    role: 'worker' as const,
    on: 'start',
    reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
  },
  {
    role: 'reviewer' as const,
    on: 'start',
    reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
  },
  { role: 'worker' as const, on: 'posted a verdict', reports: [] }
]

/** Both badges and the strip under the terminal say the same words. */
async function expectWords(page: Page, words: string): Promise<void> {
  const pair = page.getByRole('region', { name: 'Pair on #3' })
  await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText(words, SLOW)
  await expect(pair.getByRole('button', { name: /^Reviewer/ })).toContainText(words, SLOW)
  await expect(page.getByRole('region', { name: 'Pair status' }).locator('.pair-phase')).toHaveText(
    `#3: ${words}`,
    SLOW
  )
}

test('an approved pair waits for its checks, then is ready to merge and needs you', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', rules({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, APPROVED)
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    const worker = pair.getByRole('button', { name: /^Worker/ })
    await worker.click()

    await expectWords(page, 'approved, waiting for checks')
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)

    // The checks pass: every gate is open, and auto-merge is off.
    scenario.setRules('gh', rules({ head: SHA1, checks: 'pass', main: 'success' }))
    await expectWords(page, 'ready to merge')
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    await expect(worker.getByRole('img', { name: 'Needs you' })).toBeVisible()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('an approved pair with auto-merge on says merging once its gates open', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', rules({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, APPROVED)
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await page
      .getByRole('region', { name: 'Pair on #3' })
      .getByRole('button', { name: /^Worker/ })
      .click()
    // The switch follows the main process, so it is checked once the pair says so.
    const autoMerge = page.getByRole('checkbox', { name: 'Auto-merge' })
    await autoMerge.click()
    await expect(autoMerge).toBeChecked()

    await expectWords(page, 'approved, waiting for checks')

    scenario.setRules('gh', rules({ head: SHA1, checks: 'pass', main: 'success' }))
    await expectWords(page, 'merging')
    // Merging needs nothing from you.
    await expect(page.getByRole('tab', { selected: true }).getByLabel(/need you/)).toHaveCount(0)

    await expect(page.getByRole('region', { name: 'Pair status' })).toContainText(
      'PR #12 is merged.',
      SLOW
    )
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
