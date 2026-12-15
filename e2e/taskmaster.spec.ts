// #211: the taskmaster leads an issue's team. With it on, Start starts only
// the taskmaster, and the strip says "deciding" until it settles the before
// step: a skip starts the worker, a start brings in the planner, and the
// worker starts once the planner has planned. The team's block lists the
// taskmaster first, then the others in the order of the path. The fake
// `claude` plays every role, and runs the real request command from the
// taskmaster's brief; the fake `gh` is GitHub.

import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeScenario } from '../test/helpers/fakes'
import { github, SHA1 } from './fix-setup'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const SLOW = { timeout: 30_000 }
const QUESTION = 'Round or square corners?'

interface Step {
  role: string
  on: string
  reports: string[][]
  requests?: string[][]
}

function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}

/** What each request the fake agents ran printed, and its exit code. */
function requests(scenario: FakeScenario): { args: string[]; status: number; stdout: string }[] {
  const file = join(scenario.dir, 'claude-requests.jsonl')
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const { args, status, stdout } = JSON.parse(line)
      return { args, status, stdout }
    })
}

/** The project's settings: the Taskmaster on, and the Planner on or off. */
async function settings(page: Page, planner: boolean): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Project settings' })
  await dialog.getByRole('switch', { name: 'Taskmaster' }).check()
  if (planner) await dialog.getByRole('switch', { name: 'Planner' }).check()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
}

/** The roles of the team's block, from the top. */
function shown(page: Page): Promise<string[]> {
  return teamBlock(page, 3)
    .getByRole('button', { name: /^(Taskmaster|Planner|Worker|Reviewer)/ })
    .evaluateAll((buttons) =>
      buttons.map((button) => button.querySelector('.agent-label')?.textContent ?? '')
    )
}

/** The worker opens the pull request, and the reviewer approves it. */
const TO_APPROVAL: Step[] = [
  {
    role: 'worker',
    on: 'start',
    reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
  },
  {
    role: 'reviewer',
    on: 'start',
    reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
  },
  { role: 'worker', on: 'posted a verdict', reports: [] }
]

test('the taskmaster skips planning: the strip says deciding until it does, then the worker builds and it merges', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA1, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    // The taskmaster reads the issue on its own; you tell it in its terminal to go on.
    script(scenario, [
      { role: 'taskmaster', on: 'start', reports: [] },
      {
        role: 'taskmaster',
        on: 'Go ahead',
        reports: [],
        requests: [['skip-step', '--step', 'before']]
      },
      ...TO_APPROVAL
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await settings(page, false)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // Only the taskmaster starts, and the team is deciding.
    const team = teamBlock(page, 3)
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await expect(taskmaster).toBeVisible(SLOW)
    await taskmaster.click()
    const strip = teamStrip(page)
    await expect(strip.locator('.pair-phase')).toHaveText('#3: deciding', SLOW)
    await expect(taskmaster).not.toContainText('waiting for')
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      'hecaton-work-3-taskmaster'
    ])
    await expect(team.getByRole('button', { name: /^Worker/ })).toHaveCount(0)

    // It skips the before step: the app says so, and starts the worker.
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('Go ahead')
    await page.keyboard.press('Enter')
    await expect
      .poll(() => requests(scenario), SLOW)
      .toEqual([
        {
          args: ['skip-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: skipped the before step.\n'
        }
      ])
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to skip the before step', SLOW)
    await expect(timeline).toContainText('Done: skipped the before step.')
    await expect(timeline).toContainText('Build step started', SLOW)
    await expect(team.getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)

    // The worker builds, the reviewer approves: the taskmaster first, the others in path order.
    await expect(team.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    await expect.poll(() => shown(page), SLOW).toEqual(['Taskmaster', 'Worker', 'Reviewer'])
    await expect(taskmaster).not.toContainText('waiting for')
    await team.getByRole('button', { name: /^Worker/ }).click()
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(
      scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')
    ).toHaveLength(1)
    // Clean-up stopped the taskmaster with the others.
    await expect
      .poll(() => scenario.sessions().filter((session) => session.status !== undefined), SLOW)
      .toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('the taskmaster plans first: the planner settles it with you, then the worker starts', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [['start-step', '--step', 'before']]
      },
      {
        role: 'planner',
        on: 'start',
        reports: [['planning'], ['needs-you', '--question', QUESTION]]
      },
      { role: 'planner', on: 'Square', reports: [['planning'], ['planned']] },
      { role: 'worker', on: 'start', reports: [['implementing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await settings(page, true)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The taskmaster asks for the before step: the planner joins the team and asks you.
    const team = teamBlock(page, 3)
    const planner = team.getByRole('button', { name: /^Planner/ })
    await expect(planner).toBeVisible(SLOW)
    await planner.click()
    const strip = teamStrip(page)
    await expect(strip.getByRole('alert')).toHaveText(`Planner asks: ${QUESTION}`, SLOW)
    await expect
      .poll(() => requests(scenario), SLOW)
      .toEqual([
        {
          args: ['start-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: started the before step.\n'
        }
      ])
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to start the before step')
    await expect(timeline).toContainText('Done: started the before step.')
    // No worker while the planner plans.
    await expect(team.getByRole('button', { name: /^Worker/ })).toHaveCount(0)
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      'hecaton-work-3-taskmaster',
      'hecaton-work-3-planner'
    ])

    // You answer in its terminal; it plans, and the worker starts.
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('Square')
    await page.keyboard.press('Enter')
    const worker = team.getByRole('button', { name: /^Worker/ })
    await expect(worker).toBeVisible(SLOW)
    await expect(timeline).toContainText('Build step started', SLOW)
    await worker.click()
    await expect(strip.locator('.pair-phase')).toHaveText('#3: implementing', SLOW)
    // The taskmaster first, then the planner and the worker, as the path runs.
    await expect.poll(() => shown(page), SLOW).toEqual(['Taskmaster', 'Planner', 'Worker'])
    await expect(team.getByRole('button', { name: /^Taskmaster/ })).not.toContainText('waiting for')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
