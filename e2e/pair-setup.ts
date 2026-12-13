// A project with one repo and four issues for pair tests: the repo names
// GitHub as its origin but fetches from a local bare repository, so the app
// runs real git with no network.

import type { ElectronApplication, Locator, Page } from '@playwright/test'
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
 * The keep-awake toggle at the agent bar's right end, on or off: its name is
 * "Keeping awake" while on and "Keep awake" while off (#172).
 */
export function keepAwakeToggle(page: Page) {
  return agentBar(page).getByRole('button', { name: /^(Keep awake|Keeping awake)$/ })
}

// The window's own objects, as types only: evaluate callbacks run inside the window.
interface MeasureWindow {
  getComputedStyle(element: unknown): {
    fontWeight: string
    fontSize: string
    fontFamily: string
    paddingLeft: string
    paddingRight: string
  }
  document: {
    createElement(tag: 'canvas'): {
      getContext(kind: '2d'): { font: string; measureText(text: string): { width: number } }
    }
  }
}

// The window's own objects, as types only, for `textEdges`.
interface RangeWindow {
  document: {
    createRange(): {
      selectNodeContents(node: unknown): void
      getBoundingClientRect(): { left: number; right: number }
    }
  }
}

/**
 * Where an element's text is drawn, from its first letter to its last: the
 * text's own width, not the width of the box it is in, which can be wider
 * (#165).
 */
export async function textEdges(locator: Locator): Promise<{ left: number; right: number }> {
  return locator.evaluate((element) => {
    const range = (globalThis as unknown as RangeWindow).document.createRange()
    range.selectNodeContents(element)
    const { left, right } = range.getBoundingClientRect()
    return { left, right }
  })
}

/**
 * How much wider an element's text is, on one line, than the room it has in
 * the element, in pixels: 0 or less when it fits without being cut (#154).
 */
export async function textOverflow(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const window = globalThis as unknown as MeasureWindow
    const style = window.getComputedStyle(element)
    const context = window.document.createElement('canvas').getContext('2d')
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const { clientWidth, textContent } = element as { clientWidth: number; textContent: string }
    const room = clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    return context.measureText(textContent).width - room
  })
}

/**
 * Starts a chat with one click on the agent bar's Generalist icon, on the model
 * and effort chosen under it: the way to start a chat (#113, #139).
 */
export async function newChat(page: Page): Promise<void> {
  await agentBar(page).getByRole('button', { name: 'Generalist' }).click()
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
