// `hecaton <folder>` (#303): a start given a folder selects the project that
// holds it, or adds it as one, at start and in the app already open.

import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp, startAgain } from './launch'
import { addProject } from './pair-setup'

function projectTabs(page: Page) {
  return page.getByRole('tablist', { name: 'Projects' }).getByRole('tab')
}

/** Expects the selected tab to be the project with this base folder, its title. */
async function expectSelected(page: Page, baseFolder: string): Promise<void> {
  await expect(
    page.getByRole('tablist', { name: 'Projects' }).getByRole('tab', { selected: true })
  ).toHaveAttribute('title', baseFolder)
}

/** A repo with an origin on GitHub, as a project's repo needs. */
function repo(path: string, name: string): string {
  return createRepo(path, {
    origin: `https://github.com/fredsoe-io/${name}.git`,
    originHead: 'main'
  })
}

test('selects the project that holds the folder, at start and in the open app', async () => {
  // Two launches on the same data and three second starts.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-open-')
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    // A folder of repos, and a project inside it, as a repo of its own.
    const work = join(base.path, 'work')
    repo(join(work, 'api'), 'api')
    mkdirSync(join(work, 'api', 'src'))
    const shop = repo(join(work, 'shop'), 'shop')
    const memini = repo(join(base.path, 'memini'), 'memini')

    const first = await launchApp({ userDataDir: data.path })
    for (const folder of [work, shop, memini]) {
      await addProject(first.app, first.page, folder, { fullSuite: true })
      await expectSelected(first.page, folder)
    }
    await first.app.close()

    // In a subfolder of a repo of the folder of repos.
    const second = await launchApp({ userDataDir: data.path, args: [join(work, 'api', 'src')] })
    try {
      await expectSelected(second.page, work)
      await expect(projectTabs(second.page)).toHaveCount(3)

      // With Hecaton open: the nearest of the two projects that hold the folder.
      expect(await startAgain(second, [join(shop, '.')])).toBe(0)
      await expectSelected(second.page, shop)

      // The base folder itself.
      expect(await startAgain(second, [memini])).toBe(0)
      await expectSelected(second.page, memini)

      // A plain start changes nothing.
      expect(await startAgain(second)).toBe(0)
      await expectSelected(second.page, memini)
      await expect(projectTabs(second.page)).toHaveCount(3)
    } finally {
      await second.app.close()
    }
  } finally {
    data.cleanup()
    base.cleanup()
  }
})

test('adds a folder that is no project yet, the top folder of its git repository', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-open-')
  try {
    const memini = repo(join(base.path, 'memini'), 'memini')
    mkdirSync(join(memini, 'app', 'src'), { recursive: true })
    const notes = join(base.path, 'notes')
    mkdirSync(notes)

    const launched = await launchApp({ args: [join(memini, 'app', 'src')] })
    try {
      await expectSelected(launched.page, memini)
      await expect(projectTabs(launched.page)).toHaveCount(1)

      // With Hecaton open: a folder in no git repository is added as it is.
      expect(await startAgain(launched, [notes])).toBe(0)
      await expectSelected(launched.page, notes)
      await expect(projectTabs(launched.page)).toHaveCount(2)
    } finally {
      await launched.app.close()
    }
  } finally {
    base.cleanup()
  }
})

test('says a folder does not exist and adds nothing', async () => {
  const base = tempFolder('hecaton-open-')
  try {
    const missing = join(base.path, 'nope')
    const launched = await launchApp({ args: [missing] })
    try {
      // Sent before the window has loaded, and still shown.
      await expect(launched.page.getByRole('alert')).toHaveText(
        `Cannot open ${missing}: the folder does not exist.`
      )
      await expect(projectTabs(launched.page)).toHaveCount(0)

      // With Hecaton open.
      const gone = join(base.path, 'gone')
      expect(await startAgain(launched, [gone])).toBe(0)
      await expect(launched.page.getByRole('alert')).toHaveText(
        `Cannot open ${gone}: the folder does not exist.`
      )
      await expect(projectTabs(launched.page)).toHaveCount(0)
    } finally {
      await launched.app.close()
    }
  } finally {
    base.cleanup()
  }
})
