// #205: the planner. It is off in a new project, so the agent bar has no
// Planner. Switched on, it is in the bar, and one click starts it with no
// issue: its brief names both its skills, and its start loads the app's
// skills. Start on an issue starts no planner, on or off. The fake `claude`
// and `gh` only.

import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { EMBLEMS } from '../src/shared/emblems'
import type { FakeCall } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, agentBar, barColumn, item, setup, teamBlock } from './pair-setup'

const SLOW = { timeout: 20_000 }
/** The app's skills folder in a run from the source folder (docs/wiki/stack-and-tooling.md). */
const SKILLS = resolve(__dirname, '..', 'resources', 'skills')

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Project settings' })
}

/** The names of the agent bar's columns, from the left. */
function columnNames(page: Page): Promise<string[]> {
  return agentBar(page)
    .getByRole('group')
    .evaluateAll((groups) => groups.map((group) => group.getAttribute('aria-label') ?? ''))
}

/** The folder a `claude --bg` call loads with --plugin-dir, or null when it has none. */
function pluginDir(call: FakeCall | undefined): string | null {
  const at = call?.args.indexOf('--plugin-dir') ?? -1
  return at === -1 ? null : (call?.args[at + 1] ?? null)
}

/** The selected project's id, and the roles of its first team's record. */
function stored(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const record = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
  const roles = () => ({
    assigned: record().assignment.roles.map((role: { role: string }) => role.role),
    agents: record().agents.map((agent: { role: string }) => agent.role)
  })
  return { projectId, roles }
}

test('has no Planner in the agent bar while it is off, and Start starts no planner', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    await expect(agentBar(page).getByRole('button', { name: 'Planner' })).toHaveCount(0)

    // Listed under Roles, first of the path's steps, after the taskmaster that leads it (#211), and off.
    const settings = await openSettings(page)
    const roles = settings.getByRole('group', { name: 'Roles' })
    const planner = roles.getByRole('group', { name: 'Planner', exact: true })
    await expect(planner).toContainText(
      'Asks you until an issue is clear, or turns an idea into issues'
    )
    await expect(planner).toContainText('Built-in')
    await expect(planner).toContainText(
      'Skills of the role: hecaton:interviewing, hecaton:writing-issues'
    )
    await expect(planner.getByRole('switch', { name: 'Planner' })).not.toBeChecked()
    await expect(planner.getByRole('switch', { name: 'Planner' })).toBeEnabled()
    await settings.getByRole('button', { name: 'Close' }).click()

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await expect(team.getByRole('button', { name: /^Worker/ })).toContainText('working', SLOW)
    expect(stored(userDataDir).roles()).toEqual({
      assigned: ['worker', 'reviewer'],
      agents: ['worker', 'reviewer']
    })
    await expect(team.getByRole('button', { name: /^Planner/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('puts the Planner in the bar when it is on, starts it in one click with both its skills, and Start still starts no planner', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])

    const settings = await openSettings(page)
    await settings.getByRole('switch', { name: 'Planner' }).check()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    // In the order of the settings: its step runs before the worker's.
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Planner', 'Worker', 'Reviewer'])
    const icon = barColumn(page, 'Planner').getByRole('button', { name: 'Planner', exact: true })
    await expect(icon.locator('svg path')).toHaveCount(EMBLEMS.planner.large.charge.length)

    // One click: listed and selected like any role started from the bar.
    await icon.click()
    const pane = page.getByRole('region', { name: 'Agents' })
    await expect(pane.getByRole('button', { name: /^Planner/ })).toHaveAttribute(
      'data-selected',
      'true'
    )
    const { projectId, roles } = stored(userDataDir)
    const name = `hecaton-${projectId}-planner-1`
    const brief = scenario.briefs()[name] ?? ''
    expect(brief).toContain('# You are the Planner')
    expect(brief).toContain('You were started from the agent bar, with no issue.')
    expect(brief).toContain('You may not change files.')
    expect(brief.trimEnd()).toMatch(
      /\n## Skills\n\nThis role uses these Claude Code skills: `hecaton:interviewing`, `hecaton:writing-issues`\.\nLoad each of them with the Skill tool before you start, and follow them where they apply\.$/
    )
    const [start] = scenario
      .calls()
      .filter(
        (call) => call.args[0] === '--bg' && call.args[call.args.indexOf('--name') + 1] === name
      )
    expect(pluginDir(start)).toBe(SKILLS)

    // Start runs as before: the worker, and the reviewer on a pull request.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await expect(team.getByRole('button', { name: /^Worker/ })).toContainText('working', SLOW)
    expect(roles()).toEqual({ assigned: ['worker', 'reviewer'], agents: ['worker', 'reviewer'] })
    await expect(team.getByRole('button', { name: /^Planner/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
