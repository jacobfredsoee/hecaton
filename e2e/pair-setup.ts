// A project with one repo and four issues for pair tests: the repo names
// GitHub as its origin but fetches from a local bare repository, so the app
// runs real git with no network.

import type { ElectronApplication, Page } from '@playwright/test'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { createRepoWithOrigin, git, tempFolder } from '../test/helpers/git'

const GITHUB = 'https://github.com/fredsoe-io/app.git'

function issue(number: number, title: string, body = '') {
  return {
    number,
    title,
    body,
    labels: [],
    url: `https://github.com/fredsoe-io/app/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`
  }
}

/**
 * A project whose repo names GitHub as its origin but fetches from a local
 * bare repository, so the app runs real git with no network. `titles` gives an
 * issue another title, by its number.
 */
export function setup(titles: Partial<Record<number, string>> = {}): {
  base: { path: string; cleanup(): void }
  work: string
  scenario: FakeScenario
} {
  const base = tempFolder('hecaton-pair-')
  const origin = createRepoWithOrigin(base.path)
  git(origin.work, 'remote', 'set-url', 'origin', GITHUB)
  git(origin.work, 'config', `url.${origin.origin}.insteadOf`, GITHUB)
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify([
          issue(3, titles[3] ?? 'Mirror figure'),
          issue(4, titles[4] ?? 'Detailed map', 'Blocked by #5'),
          issue(5, titles[5] ?? 'Map data'),
          issue(6, titles[6] ?? 'Check-in')
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ]
  })
  return { base, work: origin.work, scenario }
}

export async function addProject(
  app: ElectronApplication,
  page: Page,
  folder: string
): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

/** The agent bar under the project tabs (#113). */
export function agentBar(page: Page) {
  return page.getByRole('region', { name: 'Agent bar' })
}

/**
 * Starts a chat with one click on the agent bar's New chat icon, on the model
 * and effort chosen under it: the way to start a chat (#113, #139).
 */
export async function newChat(page: Page): Promise<void> {
  await agentBar(page).getByRole('button', { name: 'New chat' }).click()
}

export function item(page: Page, group: string, title: string) {
  return page
    .getByRole('region', { name: 'Issues' })
    .getByRole('region', { name: group })
    .getByRole('listitem')
    .filter({ hasText: title })
}

/** One merge gate in the pair strip, by its label, such as "Approved". */
export function gate(page: Page, label: string) {
  return page
    .getByRole('list', { name: 'Merge gates' })
    .getByRole('listitem')
    .filter({ hasText: `${label}:` })
}
