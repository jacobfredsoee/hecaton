// #214: the librarian, the wiki folder and the Wiki paragraph in every brief.
// The librarian is off in a new project; switched on it is in the agent bar
// and starts read-only from there, and an issue's team has it (#217). The
// Wiki folder field refuses a folder outside the repo. A worker on an issue
// in a repo with a wiki is pointed at its index in the team's checkout. The
// fake `claude` and `gh` only.

import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { EMBLEMS } from '../src/shared/emblems'
import { git } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, agentBar, barColumn, item, setup, teamBlock } from './pair-setup'

const SLOW = { timeout: 20_000 }
const READ_ONLY = 'You are here to answer questions. Change no files, and do not commit or push.'
const FOLDER_MESSAGE = 'Enter a folder inside the repo, such as docs/wiki.'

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

/** The selected project's id, and its first team's record. */
function stored(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const record = () =>
    JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
  return { projectId, record }
}

test('lists the Librarian off, puts it in the bar when on, starts it read-only, and puts it in the team at Start', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])

    // Under Roles, after the roles of the path that run before it, and off.
    const settings = await openSettings(page)
    const roles = settings.getByRole('group', { name: 'Roles' })
    await expect(roles.getByRole('switch')).toHaveCount(5)
    expect(
      await roles.getByRole('switch').evaluateAll((inputs) => inputs.map((input) => input.id))
    ).toEqual([
      'setting-on-taskmaster',
      'setting-on-planner',
      'setting-on-worker',
      'setting-on-reviewer',
      'setting-on-librarian'
    ])
    const librarian = roles.getByRole('group', { name: 'Librarian', exact: true })
    await expect(librarian).toContainText('Keeps the wiki. Files what the issue taught.')
    await expect(librarian).toContainText('Built-in')
    await expect(librarian).toContainText('Skills of the role: hecaton:wiki')
    const toggle = librarian.getByRole('switch', { name: 'Librarian' })
    await expect(toggle).not.toBeChecked()
    await expect(toggle).toBeEnabled()

    // Switched on: its emblem is in the agent bar.
    await toggle.check()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Librarian'])
    const icon = barColumn(page, 'Librarian').getByRole('button', {
      name: 'Librarian',
      exact: true
    })
    await expect(icon.locator('svg path')).toHaveCount(EMBLEMS.librarian.large.charge.length)

    // One click: an agent whose brief says it changes no files and names the wiki skill.
    await icon.click()
    const pane = page.getByRole('region', { name: 'Agents' })
    await expect(pane.getByRole('button', { name: /^Librarian/ })).toHaveAttribute(
      'data-selected',
      'true'
    )
    const { projectId, record } = stored(userDataDir)
    const brief = scenario.briefs()[`hecaton-${projectId}-librarian-1`] ?? ''
    expect(brief).toContain('# You are the Librarian')
    expect(brief).toContain(`## Changing files\n\n${READ_ONLY}`)
    expect(brief).not.toContain('You may change files')
    expect(brief).toContain(
      'This role uses these Claude Code skills: `hecaton:wiki`.\nLoad each of them with the Skill tool before you start'
    )

    // Start starts the worker. The librarian is in the team (#217), and is
    // started only once the pull request is approved and signed off.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await expect(team.getByRole('button', { name: /^Worker/ })).toContainText('working', SLOW)
    expect(record().assignment.roles.map((role: { role: string }) => role.role)).toEqual([
      'worker',
      'reviewer',
      'librarian'
    ])
    expect(record().agents.map((agent: { role: string }) => agent.role)).toEqual([
      'worker',
      'reviewer',
      'librarian'
    ])
    await expect(team.getByRole('button', { name: /^Librarian/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('has a Wiki folder field with its default, refuses a folder outside the repo, and saves an empty one as the default', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    const dialog = await openSettings(page)
    const field = dialog.getByLabel('Wiki folder')
    await expect(field).toHaveValue('docs/wiki')
    await expect(field).toHaveAccessibleDescription(
      'Where each repo keeps its wiki. The librarian writes here, and every agent reads it.'
    )

    for (const folder of ['../x', '/abs', '~/x', 'my wiki']) {
      await field.fill(folder)
      await dialog.getByRole('button', { name: 'Save' }).click()
      await expect(dialog.getByRole('alert')).toHaveText(FOLDER_MESSAGE)
      await expect(field).toHaveAttribute('aria-invalid', 'true')
    }
    await dialog.getByRole('button', { name: 'Close' }).click()
    // Nothing was saved.
    const unsaved = await openSettings(page)
    await expect(unsaved.getByLabel('Wiki folder')).toHaveValue('docs/wiki')

    await unsaved.getByLabel('Wiki folder').fill('notes/kb')
    await unsaved.getByRole('button', { name: 'Save' }).click()
    await expect(unsaved).toHaveCount(0)
    const saved = await openSettings(page)
    await expect(saved.getByLabel('Wiki folder')).toHaveValue('notes/kb')

    // Empty is the default.
    await saved.getByLabel('Wiki folder').fill('')
    await saved.getByRole('button', { name: 'Save' }).click()
    await expect(saved).toHaveCount(0)
    const again = await openSettings(page)
    await expect(again.getByLabel('Wiki folder')).toHaveValue('docs/wiki')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

for (const wiki of [true, false]) {
  test(`gives a worker on an issue ${wiki ? 'the wiki index in its checkout, in a repo with a wiki' : 'no word of a wiki, in a repo with none'}`, async () => {
    const { base, work, scenario } = setup()
    try {
      if (wiki) {
        // The repo's default branch has a wiki, so the team's checkout has it too.
        mkdirSync(join(work, 'docs', 'wiki'), { recursive: true })
        writeFileSync(join(work, 'docs', 'wiki', 'index.md'), '# Wiki\n')
        git(work, 'add', 'docs')
        git(work, 'commit', '--quiet', '-m', 'Start the wiki')
        git(work, 'push', '--quiet', 'origin', 'main')
      }
      const { app, page, userDataDir } = await launchApp({ scenario })
      await addProject(app, page, work)

      await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
      const team = teamBlock(page, 3)
      await expect(team.getByRole('button', { name: /^Worker/ })).toContainText('working', SLOW)
      const { projectId, record } = stored(userDataDir)
      const brief = scenario.briefs()[`hecaton-${projectId}-3-worker`] ?? ''
      expect(brief).toContain('# You are the worker')
      if (wiki) {
        const checkout = record().slot.path as string
        expect(checkout).not.toBe(work)
        const index = join(checkout, 'docs', 'wiki', 'index.md')
        expect(readFileSync(index, 'utf8')).toBe('# Wiki\n')
        expect(brief).toContain(
          [
            '## Wiki',
            '',
            'This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.',
            '',
            `- fredsoe-io/app: \`${index}\``
          ].join('\n')
        )
      } else {
        expect(brief).not.toMatch(/wiki/i)
      }
      await app.close()
    } finally {
      base.cleanup()
      scenario.cleanup()
    }
  })
}
