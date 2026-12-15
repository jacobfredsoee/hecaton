// #206: Clarify starts the planner on one issue. With the Planner on, an
// issue's row and view have Clarify; one click starts a team of one planner,
// with no checkout, that asks you in its terminal until the issue is clear,
// then updates it and is done. The issue is free again: Start puts a worker
// on it. The fake `claude` plays the planner and the fake `gh` is GitHub.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeScenario } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const SLOW = { timeout: 20_000 }
const TIP =
  'Starts the planner on this issue. It asks you until the issue is clear, then updates it.'

interface Step {
  role: string
  on: string
  reports: string[][]
}

function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}

function issueView(page: Page) {
  return page.getByRole('region', { name: 'Issue', exact: true })
}

async function selectIssue(page: Page, title: string): Promise<void> {
  await page
    .getByRole('region', { name: 'Issues' })
    .getByRole('listitem')
    .filter({ hasText: title })
    .getByRole('button', { name: title })
    .click()
  await expect(issueView(page).getByRole('heading', { name: new RegExp(title) })).toBeVisible()
}

async function switchPlannerOn(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Project settings' })
  await settings.getByRole('switch', { name: 'Planner' }).check()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(settings).toHaveCount(0)
}

/** Where an element starts and ends across the window, in pixels. */
async function span(locator: Locator): Promise<{ left: number; right: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return { left: box.x, right: box.x + box.width }
}

/** The selected project's id and its first team's record. */
function stored(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const pairs = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs
  return { projectId, pairs }
}

test('Clarify starts a planner alone on the issue, which asks you, updates the issue, and leaves it to Start', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
  script(scenario, [
    {
      role: 'planner',
      on: 'start',
      reports: [['planning'], ['needs-you', '--question', 'Archive or delete?']]
    },
    { role: 'planner', on: 'Archive them', reports: [['planning'], ['planned']] }
  ])
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    const row = () => item(page, 'Ready', 'Mirror figure')

    // Off, as in a new project: no Clarify, and the view has Talk about it.
    await expect(row().getByRole('button', { name: 'Start' })).toBeVisible()
    await expect(row().getByRole('button', { name: 'Clarify' })).toHaveCount(0)
    await selectIssue(page, 'Check-in')
    await expect(issueView(page).getByRole('button', { name: 'Talk about it' })).toBeVisible()

    // On: Clarify on the rows under Ready and Blocked, and in place of Talk about it.
    await switchPlannerOn(page)
    await expect(issueView(page).getByRole('button', { name: 'Clarify' })).toBeVisible(SLOW)
    await expect(issueView(page).getByRole('button', { name: 'Talk about it' })).toHaveCount(0)
    await expect(row().getByRole('button', { name: 'Clarify' })).toHaveAttribute('title', TIP)
    await expect(
      item(page, 'Blocked', 'Detailed map').getByRole('button', { name: 'Clarify' })
    ).toBeVisible()

    await row().getByRole('button', { name: 'Clarify' }).click()

    // A team of one, its planner selected, its issue under Running as "Clarifying".
    const team = teamBlock(page, 3)
    const planner = team.getByRole('button', { name: /^Planner/ })
    await expect(planner).toHaveAttribute('data-selected', 'true', SLOW)
    await expect(team.getByRole('button', { name: /^(Worker|Reviewer)/ })).toHaveCount(0)
    const running = item(page, 'Running', 'Mirror figure')
    await expect(running).toContainText('Clarifying')
    await expect(running.getByRole('button', { name: 'Clarify' })).toHaveCount(0)

    // Its record: one role, no checkout, slot or branch. Its session, in the base folder.
    const { projectId, pairs } = stored(userDataDir)
    expect(pairs()[0]).toMatchObject({
      issueKey: 'fredsoe-io/app#3',
      assignment: { roles: [{ role: 'planner' }], checkout: 'none' },
      slot: null,
      branch: null,
      autoMerge: false,
      agents: [{ id: 'planner-1', sessionName: `hecaton-${projectId}-3-planner` }]
    })
    expect(scenario.sessions()).toMatchObject([
      { name: `hecaton-${projectId}-3-planner`, cwd: work }
    ])
    const brief = scenario.briefs()[`hecaton-${projectId}-3-planner`] ?? ''
    // Its brief for an issue (#205), not the one for the agent bar.
    expect(brief).toContain('# You are the planner')
    expect(brief).toContain('- Issue: fredsoe-io/app#3')
    expect(brief).toContain(`- The repo's folder: \`${work}\``)

    // It asks: the question, a count on the tab, and the app types nothing.
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveText('1', SLOW)
    const strip = teamStrip(page)
    await expect(strip).toContainText('Planner asks: Archive or delete?')
    await expect(strip).not.toContainText('uto-merge')
    await expect(strip).not.toContainText('round')
    expect(scenario.typed()).toEqual([])

    // You answer in its terminal. It updates the issue, as GitHub then shows it.
    scenario.setRules('gh', [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify([
          {
            number: 3,
            title: 'Mirror figure, clarified',
            body: 'Archive them.',
            labels: [],
            url: 'https://github.com/fredsoe-io/app/issues/3',
            updatedAt: '2026-12-15T10:00:00Z'
          },
          {
            number: 6,
            title: 'Check-in',
            body: '',
            labels: [],
            url: 'https://github.com/fredsoe-io/app/issues/6',
            updatedAt: '2026-12-11T16:00:00Z'
          }
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ])
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('Archive them')
    await page.keyboard.press('Enter')

    // Done: under Done, its session stopped and kept, and the issue back with Start and Clarify.
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    await expect(teamBlock(page, 3)).toHaveCount(0)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    expect(scenario.sessions()).toMatchObject([{ name: `hecaton-${projectId}-3-planner` }])
    const clarified = item(page, 'Ready', 'Mirror figure, clarified')
    await expect(clarified.getByRole('button', { name: 'Start' })).toBeVisible(SLOW)
    await expect(clarified.getByRole('button', { name: 'Clarify' })).toBeVisible()
    await expect(clarified).not.toContainText('still open')

    // Start puts a worker on it, as on any issue.
    await clarified.getByRole('button', { name: 'Start' }).click()
    await expect(teamBlock(page, 3).getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)
    expect(pairs().map((pair: { status: string }) => pair.status)).toEqual(['done', 'running'])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('Clarify in the issue view is disabled, with why, while a team works on the issue', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchPlannerOn(page)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(teamBlock(page, 3).getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)

    await selectIssue(page, 'Mirror figure')
    const clarify = issueView(page).getByRole('button', { name: 'Clarify' })
    await expect(clarify).toBeDisabled()
    await expect(issueView(page)).toContainText('Clarify: A team is working on this issue.')
    await expect(
      item(page, 'Running', 'Mirror figure').getByRole('button', { name: 'Clarify' })
    ).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('Start and Clarify sit together at the right of a row with a short title', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchPlannerOn(page)

    const row = item(page, 'Ready', 'Check-in')
    const clarify = row.getByRole('button', { name: 'Clarify' })
    await expect(clarify).toBeVisible(SLOW)
    const line = row.locator('.issue-line')
    const [number, title, start, after, whole] = await Promise.all([
      span(line.locator('.issue-number')),
      span(row.getByRole('button', { name: 'Check-in', exact: true })),
      span(row.getByRole('button', { name: 'Start', exact: true })),
      span(clarify),
      span(line)
    ])
    // The row's gap, as between its number and its title.
    const gap = title.left - number.right
    expect(gap).toBeGreaterThan(0)
    // The title is short: the free space of the line is between it and Start.
    expect(start.left - title.right).toBeGreaterThan(gap)
    // Start and Clarify are one gap apart, at the right end of the line.
    expect(after.left - start.right).toBeCloseTo(gap, 0)
    expect(after.right).toBeCloseTo(whole.right, 0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
