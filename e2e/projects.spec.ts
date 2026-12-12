import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

const GH_URL =
  'https://api.github.com/graphql?owner=fredsoe-io&name=finans-api&states=OPEN&first=100&after=Y3Vyc29yOnYyOpHOAAAAAA'

/** The issues pane on the right, which holds the project's folder, repos and Rescan (#111). */
function issuesPane(page: Page): Locator {
  return page.getByRole('region', { name: 'Issues', exact: true })
}

/** Whether layout.json keeps the project box open (#126), or null without a file. */
function storedBoxOpen(userDataDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'layout.json'), 'utf8')).projectBoxOpen
  } catch {
    return null
  }
}

interface Rect {
  left: number
  right: number
}

/** The little of the page's DOM the tests use, since they are typed without it. */
interface PageGlobals {
  document: {
    createRange(): {
      setStart(node: unknown, offset: number): void
      setEnd(node: unknown, offset: number): void
      getBoundingClientRect(): Rect
    }
  }
}

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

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
    // The hint sits on top of the issue list, where the repos will be (#111).
    await expect(
      issuesPane(first.page).getByText('Add a project folder with + to get started.')
    ).toBeVisible()

    // A cancelled picker adds nothing.
    await pickFolderWith(first.app, null)
    await first.page.getByRole('button', { name: 'Add project' }).click()
    await expect(tabs.getByRole('tab')).toHaveCount(0)

    await pickFolderWith(first.app, base.path)
    await first.page.getByRole('button', { name: 'Add project' }).click()
    await expect(tabs.getByRole('tab', { name, selected: true })).toBeVisible()
    const repos = issuesPane(first.page).getByRole('region', { name: 'Repos' })

    // On a first start the box is collapsed to the arrow, the folder and
    // Rescan, with a note for the folder that cannot be used (#126).
    const show = repos.getByRole('button', { name: 'Show repos' })
    const folder = repos.getByTitle(base.path, { exact: true })
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(show).toHaveAttribute('title', 'Show 2 repos')
    await expect(folder).toBeVisible()
    await expect(repos.getByRole('button', { name: 'Rescan' })).toBeVisible()
    await expect(repos).toContainText('1 folder cannot be used')
    await expect(repos.getByRole('listitem')).toHaveCount(0)
    await expect(repos).not.toContainText('fredsoe-io/finans-api')
    expect(storedBoxOpen(first.userDataDir)).toBeNull()

    // The arrow opens it, with the details instead of the note.
    await show.click()
    const hide = repos.getByRole('button', { name: 'Hide repos' })
    await expect(hide).toHaveAttribute('aria-expanded', 'true')
    await expect(hide).toHaveAttribute('title', 'Hide repos')
    await expect(repos).toContainText('fredsoe-io/finans-api main')
    await expect(repos).toContainText('fredsoe-io/finans-web develop')
    await expect(repos).toContainText('scratch: It has no origin remote')
    await expect(repos).not.toContainText('1 folder cannot be used')

    // A click on the folder closes it and opens it again.
    await folder.click()
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(repos.getByRole('listitem')).toHaveCount(0)
    await folder.click()
    await expect(hide).toHaveAttribute('aria-expanded', 'true')
    await expect(repos).toContainText('fredsoe-io/finans-api main')
    await expect.poll(() => storedBoxOpen(first.userDataDir)).toBe(true)
    await first.app.close()

    // A restart shows the same project, still selected, with the box still open.
    const second = await launchApp({ userDataDir: first.userDataDir })
    const tabsAgain = second.page.getByRole('tablist', { name: 'Projects' })
    await expect(tabsAgain.getByRole('tab', { name, selected: true })).toBeVisible()
    const reposAgain = second.page.getByRole('region', { name: 'Repos' })
    await expect(reposAgain).toContainText('fredsoe-io/finans-api main')
    await expect(reposAgain.getByRole('button', { name: 'Hide repos' })).toHaveAttribute(
      'aria-expanded',
      'true'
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

test('the folder, repos and Rescan sit on top of the issue list and follow its width (#111)', async () => {
  const base = tempFolder('hecaton-project-')
  // One repo's issues cannot be fetched, with a URL in the error, as a real
  // gh failure has: a long word with no spaces, shown in the issue list.
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/finans-api'],
        stderr: `HTTP 502: Bad Gateway (${GH_URL})`,
        exitCode: 1
      },
      { argsPrefix: ['issue', 'list'], stdout: '[]' },
      { argsPrefix: ['pr', 'list'], stdout: '[]' }
    ]
  })
  const { app, page } = await launchApp({ scenario })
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
    await pickFolderWith(app, base.path)
    await page.getByRole('button', { name: 'Add project' }).click()

    const pane = issuesPane(page)
    const repos = pane.getByRole('region', { name: 'Repos' })
    // The box starts collapsed (#126); this test looks at the repos.
    await repos.getByRole('button', { name: 'Show repos' }).click()
    await expect(repos).toContainText('fredsoe-io/finans-api main')
    await expect(pane.getByRole('alert')).toContainText(GH_URL)

    // Under the tabs, where the project bar was, is the agent bar (#113), and
    // the three panes start right under it.
    const tabBar = await boxOf(page.getByRole('navigation', { name: 'Projects' }))
    const agentBar = await boxOf(page.getByRole('region', { name: 'Agent bar' }))
    expect(Math.round(agentBar.y)).toBe(Math.round(tabBar.y + tabBar.height))
    const top = Math.round(agentBar.y + agentBar.height)
    const panes = {
      agents: page.locator('#pane-agents'),
      terminal: page.getByRole('region', { name: 'Terminal' }),
      issues: pane
    }
    for (const [name, locator] of Object.entries(panes)) {
      expect(Math.round((await boxOf(locator)).y), name).toBe(top)
    }
    // The box is above the Issues heading.
    const heading = pane.getByRole('heading', { name: 'Issues', exact: true })
    const reposBox = await boxOf(repos)
    expect(reposBox.y + reposBox.height).toBeLessThanOrEqual((await boxOf(heading)).y)

    // Rescan from the box finds a repo added since.
    createRepo(join(base.path, 'docs'), {
      origin: 'https://github.com/fredsoe-io/finans-docs.git',
      originHead: 'main'
    })
    await expect(repos).not.toContainText('finans-docs')
    await repos.getByRole('button', { name: 'Rescan' }).click()
    await expect(repos).toContainText('fredsoe-io/finans-docs main')

    // At the issue list's narrowest width ...
    const handle = page.getByRole('separator', { name: 'Resize the issue list' })
    await handle.focus()
    await page.keyboard.press('Home')
    await expect(handle).toHaveAttribute('aria-valuenow', '220')
    await expect.poll(async () => Math.round((await boxOf(pane)).width)).toBe(220)

    // ... the path is cut at the start, so its end stays in sight,
    const path = await repos.getByTitle(base.path, { exact: true }).evaluate((folder) => {
      const text = folder.querySelector('span')?.firstChild
      if (!text?.textContent) throw new Error('No path text')
      const length: number = text.textContent.length
      // Where one character of the path is drawn, whether or not it is cut off.
      const { document } = globalThis as unknown as PageGlobals
      const charAt = (index: number): Rect => {
        const range = document.createRange()
        range.setStart(text, index)
        range.setEnd(text, index + 1)
        return range.getBoundingClientRect()
      }
      const shown = folder.getBoundingClientRect()
      const first = charAt(0)
      const last = charAt(length - 1)
      return {
        cut: folder.scrollWidth > folder.clientWidth,
        startShown: first.left >= shown.left - 0.5,
        endShown: last.left >= shown.left - 0.5 && last.right <= shown.right + 0.5
      }
    })
    expect(path).toEqual({ cut: true, startShown: false, endShown: true })

    // ... the repo chips wrap onto more lines, inside the box,
    const chips = repos.getByRole('listitem')
    await expect(chips).toHaveCount(4)
    const chipBoxes = await Promise.all((await chips.all()).map((chip) => boxOf(chip)))
    const reposNarrow = await boxOf(repos)
    expect(new Set(chipBoxes.map((chip) => Math.round(chip.y))).size).toBeGreaterThan(1)
    for (const chip of chipBoxes) {
      expect(chip.x + chip.width).toBeLessThanOrEqual(reposNarrow.x + reposNarrow.width)
    }

    // ... and nothing scrolls sideways, not even the list with a long error in it.
    for (const locator of [pane, repos, pane.locator('.issues')]) {
      const sideways = await locator.evaluate(
        (element) => element.scrollWidth > element.clientWidth
      )
      expect(sideways).toBe(false)
    }

    // Collapsed at that width, the note fits too (#126).
    await repos.getByRole('button', { name: 'Hide repos' }).click()
    await expect(repos).toContainText('1 folder cannot be used')
    for (const locator of [pane, repos]) {
      const sideways = await locator.evaluate(
        (element) => element.scrollWidth > element.clientWidth
      )
      expect(sideways).toBe(false)
    }
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})

test('Rescan works while the box is collapsed, and the collapsed line says what is wrong (#126)', async () => {
  const base = tempFolder('hecaton-project-')
  const { app, page } = await launchApp()
  try {
    await pickFolderWith(app, base.path)
    await page.getByRole('button', { name: 'Add project' }).click()
    const repos = issuesPane(page).getByRole('region', { name: 'Repos' })
    const show = repos.getByRole('button', { name: 'Show repos' })
    const rescan = repos.getByRole('button', { name: 'Rescan' })

    // A folder with no repositories says so on the collapsed line.
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(repos).toContainText('No git repositories found')
    await expect(show).toHaveAttribute('title', 'Show 0 repos')

    // Rescan finds a repo added since, and leaves the box collapsed.
    createRepo(join(base.path, 'api'), {
      origin: 'git@github.com:fredsoe-io/finans-api.git',
      originHead: 'main'
    })
    await rescan.click()
    await expect(show).toHaveAttribute('title', 'Show 1 repo')
    await expect(repos).not.toContainText('No git repositories found')
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(repos.getByRole('listitem')).toHaveCount(0)

    // Folders that cannot be used are counted on the collapsed line.
    createRepo(join(base.path, 'notes'))
    createRepo(join(base.path, 'scratch'))
    await rescan.click()
    await expect(repos).toContainText('2 folders cannot be used')
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(repos.getByRole('listitem')).toHaveCount(0)

    // Opening the box shows the details as before.
    await show.click()
    await expect(repos.getByRole('listitem')).toHaveCount(3)
    await expect(repos).toContainText('fredsoe-io/finans-api main')
    await expect(repos).toContainText('scratch: It has no origin remote')
    await expect(repos).not.toContainText('2 folders cannot be used')
  } finally {
    await app.close()
    base.cleanup()
  }
})
