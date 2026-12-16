import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { builtInSkills } from './pair-setup'

async function addProject(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

const issues = JSON.stringify([
  {
    number: 1,
    title: 'Do it now',
    body: '',
    labels: [],
    url: 'https://github.com/fredsoe-io/app/issues/1',
    updatedAt: '2026-12-11T10:00:00Z'
  },
  {
    number: 2,
    title: 'Do it later',
    body: '',
    labels: [{ id: 'L', name: 'later', description: '', color: 'fff' }],
    url: 'https://github.com/fredsoe-io/app/issues/2',
    updatedAt: '2026-12-11T09:00:00Z'
  }
])

test('changes settings, keeps them across a restart, and hides a label in the issue list', async () => {
  const base = tempFolder('hecaton-settings-')
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  const scenario = createFakeScenario({
    gh: [
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'], stdout: issues },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ]
  })
  try {
    createRepo(join(base.path, 'app'), {
      origin: 'https://github.com/fredsoe-io/app.git',
      originHead: 'main'
    })
    const first = await launchApp({ scenario, userDataDir: data.path })
    await addProject(first.app, first.page, base.path)
    const ready = first.page.getByRole('region', { name: 'Ready' })
    await expect(ready).toContainText('Do it later')

    await first.page.getByRole('button', { name: 'Settings', exact: true }).click()
    const dialog = first.page.getByRole('dialog', { name: 'Project settings' })
    await expect(dialog.getByLabel('Maximum review rounds')).toHaveValue('3')
    // No label is hidden by default (#77).
    await expect(dialog.getByLabel('Hidden labels (comma-separated)')).toHaveValue('')

    // A wrong value is refused next to its field, and nothing is saved.
    await dialog.getByLabel('Teams at once').fill('12')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog.getByRole('alert')).toHaveText(
      'Teams at once must be a whole number from 1 to 8.'
    )

    await dialog.getByLabel('Teams at once').fill('2')
    await dialog.getByLabel('Maximum review rounds').fill('5')
    await dialog.getByLabel('Merge method').selectOption('rebase')
    await dialog.getByLabel('Auto-merge by default').check()
    await dialog.getByLabel('Hidden labels (comma-separated)').fill('needs:jacob, later')
    // A model per role (#39): empty is the role file's model, or your default.
    await expect(dialog.getByLabel('Model for Worker')).toHaveAttribute('placeholder', 'Default')
    await dialog.getByLabel('Model for Reviewer').fill('Opus 5')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog.getByRole('alert')).toHaveText(
      '"Opus 5" is not a model. Use an alias such as opus, or a full model name such as claude-opus-5-5.'
    )
    await dialog.getByLabel('Model for Reviewer').fill('opus')
    // An effort per role (#103): Default is the role file's effort, or your default.
    await expect(dialog.getByLabel('Effort for Worker')).toHaveValue('')
    await dialog.getByLabel('Effort for Worker').selectOption('high')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)

    // The new hidden label takes effect in the issue list.
    await expect(ready).not.toContainText('Do it later')
    await expect(ready).toContainText('Do it now')
    await first.app.close()

    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    await second.page.getByRole('button', { name: 'Settings', exact: true }).click()
    const again = second.page.getByRole('dialog', { name: 'Project settings' })
    await expect(again.getByLabel('Teams at once')).toHaveValue('2')
    await expect(again.getByLabel('Maximum review rounds')).toHaveValue('5')
    await expect(again.getByLabel('Merge method')).toHaveValue('rebase')
    await expect(again.getByLabel('Auto-merge by default')).toBeChecked()
    await expect(again.getByLabel('Hidden labels (comma-separated)')).toHaveValue(
      'needs:jacob, later'
    )
    await expect(again.getByLabel('Model for Reviewer')).toHaveValue('opus')
    await expect(again.getByLabel('Model for Worker')).toHaveValue('')
    await expect(again.getByLabel('Effort for Worker')).toHaveValue('high')
    await expect(again.getByLabel('Effort for Reviewer')).toHaveValue('')
    await again.getByRole('button', { name: 'Close' }).click()
    await expect(second.page.getByRole('region', { name: 'Ready' })).not.toContainText(
      'Do it later'
    )
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

// A role of yours with no skills of its own, now that every built-in role has one.
const researcher = `---
name: researcher
title: Researcher
description: Looks something up and reports what it found
edits-files: false
approval-counts: false
---
Look something up for {{project}} and report what you found.
`

// #196: more skills for a role, per project, kept across a restart.
test('adds more skills to a role, refuses a name with a space next to its field, and keeps them across a restart', async () => {
  const base = tempFolder('hecaton-settings-')
  const scenario = createFakeScenario({
    gh: [
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ]
  })
  const data = tempFolder('hecaton-e2e-')
  const userDataDir = data.path
  mkdirSync(join(userDataDir, 'roles'))
  writeFileSync(join(userDataDir, 'roles', 'researcher.md'), researcher)
  const openSettings = async (page: Page) => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    return page.getByRole('dialog', { name: 'Project settings' })
  }
  // The worker's own skills, as its role file names them (#203).
  const workerOwn = builtInSkills('worker')
  const workerLine = `Skills of the role: ${workerOwn.length > 0 ? workerOwn.join(', ') : 'none'}`
  try {
    createRepo(join(base.path, 'app'), {
      origin: 'https://github.com/fredsoe-io/app.git',
      originHead: 'main'
    })
    const first = await launchApp({ scenario, userDataDir })
    await addProject(first.app, first.page, base.path)

    // Each row says which skills the role's file names, or none.
    const dialog = await openSettings(first.page)
    const worker = dialog.getByRole('group', { name: 'Worker', exact: true })
    await expect(worker).toContainText(workerLine)
    const field = worker.getByRole('textbox', { name: 'More skills for Worker', exact: true })
    await expect(field).toHaveValue('')
    await expect(field).toHaveAccessibleDescription(workerLine)
    const yours = dialog.getByRole('group', { name: 'Researcher', exact: true })
    await expect(yours).toContainText('Skills of the role: none')
    const yoursField = yours.getByRole('textbox', {
      name: 'More skills for Researcher',
      exact: true
    })
    await expect(yoursField).toHaveValue('')
    await expect(yoursField).toHaveAccessibleDescription('Skills of the role: none')
    await expect(
      dialog.getByRole('textbox', { name: 'More skills for Reviewer', exact: true })
    ).toHaveValue('')

    // A name with a space is refused next to the field, and nothing is saved.
    await field.fill('ui components')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(worker.getByRole('alert')).toHaveText('"ui components" is not a skill name.')
    await expect(dialog.getByRole('alert')).toHaveCount(1)
    await expect(field).toHaveAccessibleDescription(
      `${workerLine} "ui components" is not a skill name.`
    )
    await dialog.getByRole('button', { name: 'Close' }).click()
    const unsaved = await openSettings(first.page)
    await expect(unsaved.getByLabel('More skills for Worker')).toHaveValue('')

    // Trimmed, and a second copy, an empty name and a name the role lists itself are dropped.
    await unsaved
      .getByLabel('More skills for Worker')
      .fill([' ui-components-preference', ' ', ...workerOwn, 'ui-components-preference'].join(','))
    await unsaved.getByLabel('More skills for Researcher').fill('grill-me')
    await unsaved.getByRole('button', { name: 'Save' }).click()
    await expect(unsaved).toHaveCount(0)
    const saved = await openSettings(first.page)
    await expect(saved.getByLabel('More skills for Worker')).toHaveValue('ui-components-preference')
    await expect(saved.getByLabel('More skills for Researcher')).toHaveValue('grill-me')
    await expect(saved.getByLabel('More skills for Reviewer')).toHaveValue('')
    await saved.getByRole('button', { name: 'Close' }).click()
    await first.app.close()

    const second = await launchApp({ scenario, userDataDir })
    const again = await openSettings(second.page)
    await expect(again.getByLabel('More skills for Worker')).toHaveValue('ui-components-preference')
    await expect(again.getByLabel('More skills for Researcher')).toHaveValue('grill-me')
    await expect(again.getByLabel('More skills for Reviewer')).toHaveValue('')
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})
