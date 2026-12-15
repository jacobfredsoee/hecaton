// #207: at the round limit, the issue goes back to a planning round. With the
// Planner on and a limit of one round, a change request brings the planner
// into the team; it asks you in its terminal, updates the issue and reports
// planned; the worker is told to read the issue again, pushes, the reviewer
// approves and the pull request merges. With the Planner off the team stops
// at "round limit", as before. The fake `claude` plays all three roles and the
// fake `gh` is GitHub.

import { expect, test, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { github, script, SHA1, SHA2, type Step } from './fix-setup'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'
import type { FakeScenario } from '../test/helpers/fakes'

const SLOW = { timeout: 30_000 }
const QUESTION = 'Round or square corners?'

/** The project's settings: a limit of one round, and the Planner on or off. */
async function settings(page: Page, planner: boolean): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Project settings' })
  await dialog.getByLabel('Maximum review rounds').fill('1')
  if (planner) await dialog.getByRole('switch', { name: 'Planner' }).check()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
}

/** The lines the app typed into the team's sessions, by role: not what you typed. */
function appLines(scenario: FakeScenario): string[][] {
  return scenario
    .typed()
    .map(({ name, line }) => [name.split('-').pop() ?? '', line])
    .filter(([role]) => role !== 'planner')
}

/** The worker opens the pull request, and the reviewer asks for changes once: the limit. */
const TO_THE_LIMIT: Step[] = [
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
  }
]

test('at the round limit the planner settles it with you, and the worker goes on to a merge', async () => {
  test.setTimeout(150_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA2, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    script(scenario, [
      ...TO_THE_LIMIT,
      {
        role: 'planner',
        on: 'start',
        reports: [['planning'], ['needs-you', '--question', QUESTION]]
      },
      { role: 'planner', on: 'Square', reports: [['planning'], ['planned']] },
      {
        role: 'worker',
        on: 'updated issue',
        reports: [['addressing-feedback'], ['pr-updated', '--pr', '12', '--sha', SHA2], ['waiting']]
      },
      {
        role: 'reviewer',
        on: 'pushed new commits',
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA2], ['waiting']]
      },
      { role: 'worker', on: 'posted a verdict', reports: [] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await settings(page, true)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await team.getByRole('button', { name: /^Worker/ }).click()

    // The change request reached the limit: the planner joins the team and asks you.
    const planner = team.getByRole('button', { name: /^Planner/ })
    await expect(planner).toBeVisible(SLOW)
    const strip = teamStrip(page)
    await expect(strip.getByRole('alert')).toHaveText(`Planner asks: ${QUESTION}`, SLOW)
    await expect(strip).not.toContainText('round limit')
    await expect(team.getByRole('button', { name: /^Worker/ })).toContainText('waiting for planner')
    // Its question is what needs you, not the round limit.
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    // Nothing was handed to the worker or the reviewer: not the verdict, not anything.
    expect(appLines(scenario)).toEqual([])
    expect(scenario.sessions().map((session) => session.name.split('-').pop())).toEqual([
      'worker',
      'reviewer',
      'planner'
    ])

    // You answer in its terminal. It updates the issue and reports planned.
    await planner.click()
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('Square')
    await page.keyboard.press('Enter')

    // The worker is told, once; its push reaches the reviewer, who approves.
    await expect
      .poll(() => appLines(scenario), SLOW)
      .toEqual([
        [
          'worker',
          'The planner updated issue fredsoe-io/app#3. Read it again, then the latest review on PR #12, and continue.'
        ],
        ['reviewer', 'The worker pushed new commits to PR #12. Review the new head.'],
        ['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.']
      ])
    await team.getByRole('button', { name: /^Worker/ }).click()
    await expect(strip).toContainText('round 1 of 1')
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(
      scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')
    ).toHaveLength(1)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('with the Planner off, the team stops at the round limit, as before', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pass', main: 'success' }))
    script(scenario, TO_THE_LIMIT)
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await settings(page, false)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await team.getByRole('button', { name: /^Worker/ }).click()

    const strip = teamStrip(page)
    await expect(strip).toContainText('#3: round limit', SLOW)
    await expect(strip.getByRole('alert')).toContainText(
      'the most this project allows. No more hand-offs are delivered.'
    )
    await expect(team.getByRole('button', { name: /^Planner/ })).toHaveCount(0)
    expect(appLines(scenario)).toEqual([])
    expect(scenario.sessions()).toHaveLength(2)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
