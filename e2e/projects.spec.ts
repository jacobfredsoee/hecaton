import { expect, test, type ElectronApplication } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

/** Makes the system folder picker answer with `folder`, or be cancelled with null. */
async function pickFolderWith(app: ElectronApplication, folder: string | null): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () =>
      picked === null
        ? { canceled: true, filePaths: [] }
        : { canceled: false, filePaths: [picked] }) as typeof dialog.showOpenDialog
  }, folder)
}

test('adds a project, shows its repos, keeps it across a restart and removes it', async () => {
  const base = tempFolder('hecaton-project-')
  try {
    createRepo(join(base.path, 'api'), {
      origin: 'git@github.com:fredsoe-io/finans-api.git',
      originHead: 'main'
    })
    createRepo(join(base.path, 'web'), {
      origin: 'https://github.com/fredsoe-io/finans-web.git',
      originHead: 'develop'
    })
    createRepo(join(base.path, 'scratch'))
    const name = base.path.split('/').at(-1) ?? ''

    const first = await launchApp()
    const tabs = first.page.getByRole('tablist', { name: 'Projects' })
    await expect(first.page.getByText('Add a project folder with + to get started.')).toBeVisible()

    // A cancelled picker adds nothing.
    await pickFolderWith(first.app, null)
    await first.page.getByRole('button', { name: 'Add project' }).click()
    await expect(tabs.getByRole('tab')).toHaveCount(0)

    await pickFolderWith(first.app, base.path)
    await first.page.getByRole('button', { name: 'Add project' }).click()
    await expect(tabs.getByRole('tab', { name, selected: true })).toBeVisible()
    const repos = first.page.getByRole('region', { name: 'Repos' })
    await expect(repos).toContainText('fredsoe-io/finans-api main')
    await expect(repos).toContainText('fredsoe-io/finans-web develop')
    await expect(repos).toContainText('scratch: It has no origin remote')
    await first.app.close()

    // A restart shows the same project, still selected.
    const second = await launchApp({ userDataDir: first.userDataDir })
    const tabsAgain = second.page.getByRole('tablist', { name: 'Projects' })
    await expect(tabsAgain.getByRole('tab', { name, selected: true })).toBeVisible()
    await expect(second.page.getByRole('region', { name: 'Repos' })).toContainText(
      'fredsoe-io/finans-api main'
    )

    // Removing asks first, then only forgets the project.
    await second.page.getByRole('button', { name: `Remove ${name}` }).click()
    const confirm = second.page.getByRole('dialog', { name: 'Remove project' })
    await expect(confirm).toContainText('This only forgets the project.')
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await expect(tabsAgain.getByRole('tab', { name })).toBeVisible()

    await second.page.getByRole('button', { name: `Remove ${name}` }).click()
    await confirm.getByRole('button', { name: 'Remove' }).click()
    await expect(tabsAgain.getByRole('tab')).toHaveCount(0)
    expect(existsSync(join(base.path, 'api', '.git'))).toBe(true)
    await second.app.close()
  } finally {
    base.cleanup()
  }
})
