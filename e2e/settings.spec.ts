import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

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
    const first = await launchApp({ scenario })
    await addProject(first.app, first.page, base.path)
    const ready = first.page.getByRole('region', { name: 'Ready' })
    await expect(ready).toContainText('Do it later')

    await first.page.getByRole('button', { name: 'Settings', exact: true }).click()
    const dialog = first.page.getByRole('dialog', { name: 'Project settings' })
    await expect(dialog.getByLabel('Maximum review rounds')).toHaveValue('3')
    // No label is hidden by default (#77).
    await expect(dialog.getByLabel('Hidden labels (comma-separated)')).toHaveValue('')

    // A wrong value is refused next to its field, and nothing is saved.
    await dialog.getByLabel('Pairs at once').fill('12')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog.getByRole('alert')).toHaveText(
      'Pairs at once must be a whole number from 1 to 8.'
    )

    await dialog.getByLabel('Pairs at once').fill('2')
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
    await expect(again.getByLabel('Pairs at once')).toHaveValue('2')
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
  }
})
