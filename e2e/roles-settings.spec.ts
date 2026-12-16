// The Roles part of a project's settings (#195): a row per role in the
// library, with a switch that is kept per project across a restart. A new
// project has every built-in role on (#326).

import { expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject } from './pair-setup'

const researcher = `---
name: researcher
title: Researcher
description: Looks something up and reports what it found
edits-files: false
approval-counts: false
---
Look something up for {{project}} and report what you found.
`

// The fact "name" is missing.
const broken = `---
title: Planner
description: Splits a feature into issues
edits-files: false
approval-counts: false
---
Plan it.
`

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Project settings' })
}

test('shows a row per role, all five built-in roles on in a new project, keeps a role of yours switched on per project, and lists a file that is not a role', async () => {
  // Two projects and a restart.
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-roles-settings-')
  const scenario = createFakeScenario({
    gh: [
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' },
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' }
    ]
  })
  // Your roles folder, in the test's own data folder.
  const data = tempFolder('hecaton-e2e-')
  const userDataDir = data.path
  const rolesDir = join(userDataDir, 'roles')
  mkdirSync(rolesDir)
  writeFileSync(join(rolesDir, 'researcher.md'), researcher)
  writeFileSync(join(rolesDir, 'planner.md'), broken)
  try {
    for (const name of ['app', 'shop']) {
      createRepo(join(base.path, name), {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
    }
    const first = await launchApp({ scenario, userDataDir })
    const tabs = first.page.getByRole('tablist', { name: 'Projects' })
    await addProject(first.app, first.page, join(base.path, 'shop'), { fullSuite: true })
    await expect(tabs.getByRole('tab', { name: 'shop', selected: true })).toBeVisible()
    await addProject(first.app, first.page, join(base.path, 'app'), { fullSuite: true })
    await expect(tabs.getByRole('tab', { name: 'app', selected: true })).toBeVisible()

    const dialog = await openSettings(first.page)
    const roles = dialog.getByRole('group', { name: 'Roles' })
    await expect(roles).toBeVisible()
    await expect(dialog).not.toContainText('Models and effort')

    // The roles of the path first, in the order they run, then yours.
    const switches = roles.getByRole('switch')
    await expect(switches).toHaveCount(6)
    expect(await switches.evaluateAll((inputs) => inputs.map((input) => input.id))).toEqual([
      'setting-on-taskmaster',
      'setting-on-planner',
      'setting-on-worker',
      'setting-on-reviewer',
      'setting-on-librarian',
      'setting-on-researcher'
    ])

    const worker = roles.getByRole('group', { name: 'Worker', exact: true })
    await expect(worker).toContainText('Implements the issue and opens its pull request')
    await expect(worker).toContainText('Built-in')
    await expect(worker.getByRole('switch', { name: 'Worker' })).toBeChecked()
    await expect(worker.getByRole('switch', { name: 'Worker' })).toBeDisabled()
    await expect(worker.getByRole('switch', { name: 'Worker' })).toHaveAccessibleDescription(
      'Implements the issue and opens its pull request Always on. Every issue needs a worker.'
    )
    await expect(worker.getByLabel('Model for Worker')).toBeVisible()
    await expect(worker.getByLabel('Effort for Worker')).toBeVisible()

    // On by default, and it can be switched off: an issue's path follows it (#198).
    const reviewer = roles.getByRole('group', { name: 'Reviewer', exact: true })
    await expect(reviewer).toContainText('Built-in')
    await expect(reviewer.getByRole('switch', { name: 'Reviewer' })).toBeChecked()
    await expect(reviewer.getByRole('switch', { name: 'Reviewer' })).toBeEnabled()
    await expect(reviewer).not.toContainText('Cannot be switched off yet.')

    // Built in, and on in a new project until you switch it off, as every
    // built-in role is (#211, #326).
    const taskmaster = roles.getByRole('group', { name: 'Taskmaster', exact: true })
    await expect(taskmaster).toContainText('Leads the issue and decides which steps run')
    await expect(taskmaster).toContainText('Built-in')
    await expect(taskmaster.getByRole('switch', { name: 'Taskmaster' })).toBeChecked()
    await expect(taskmaster.getByRole('switch', { name: 'Taskmaster' })).toBeEnabled()

    // Built in, and on in a new project (#205, #326).
    const planner = roles.getByRole('group', { name: 'Planner', exact: true })
    await expect(planner).toContainText('Built-in')
    await expect(planner.getByRole('switch', { name: 'Planner' })).toBeChecked()
    await expect(planner.getByRole('switch', { name: 'Planner' })).toBeEnabled()

    // Built in, and on in a new project (#214, #326).
    const librarian = roles.getByRole('group', { name: 'Librarian', exact: true })
    await expect(librarian).toContainText('Built-in')
    await expect(librarian.getByRole('switch', { name: 'Librarian' })).toBeChecked()
    await expect(librarian.getByRole('switch', { name: 'Librarian' })).toBeEnabled()

    const yours = roles.getByRole('group', { name: 'Researcher', exact: true })
    await expect(yours).toContainText('Yours')
    await expect(yours).toContainText('Looks something up and reports what it found')
    await expect(yours.getByRole('switch', { name: 'Researcher' })).not.toBeChecked()
    await expect(yours.getByRole('switch', { name: 'Researcher' })).toBeEnabled()
    await expect(yours.getByLabel('Model for Researcher')).toBeVisible()

    // A file that is not a valid role, with the reason, and the way to the folder.
    await expect(
      roles.getByRole('list', { name: 'These files in your roles folder are not roles:' })
    ).toHaveText('planner.md: The fact "name" is missing.')
    await roles.getByRole('button', { name: 'Open roles folder' }).click()
    // In a test run nothing opens on screen; the example is put in the folder.
    await expect.poll(() => existsSync(join(rolesDir, 'example.md.txt'))).toBe(true)
    await expect(dialog.getByRole('alert')).toHaveCount(0)

    await yours.getByRole('switch', { name: 'Researcher' }).check()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)
    await first.app.close()

    const second = await launchApp({ scenario, userDataDir })
    const again = await openSettings(second.page)
    await expect(again.getByRole('switch', { name: 'Researcher' })).toBeChecked()
    await expect(again.getByRole('switch', { name: 'Worker' })).toBeChecked()
    await again.getByRole('button', { name: 'Close' }).click()

    // Still off in the other project, which keeps the full suite across the restart.
    await second.page
      .getByRole('tablist', { name: 'Projects' })
      .getByRole('tab', { name: 'shop' })
      .click()
    const other = await openSettings(second.page)
    await expect(other.getByRole('switch', { name: 'Researcher' })).not.toBeChecked()
    await expect(other.getByRole('switch', { name: 'Reviewer' })).toBeChecked()
    await expect(other.getByRole('switch', { name: 'Taskmaster' })).toBeChecked()
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})
