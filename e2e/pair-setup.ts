// What the pair tests and the window tests share: `setup`, a project with
// one repo whose origin is a local bare repository, so the app runs real git
// with no network, the dialog steps, the finders of the window's parts, the
// measuring helpers and `builtInSkills`.

import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { HecatonApi } from '../src/shared/ipc'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { createRepoWithOrigin, tempFolder, useGitHubOrigin } from '../test/helpers/git'
import { roleFile } from '../test/helpers/roles'
import { ghIssue } from './fix-setup'
import { PROJECT_ROOT } from './launch'

const GITHUB = 'https://github.com/fredsoe-io/app.git'

/**
 * A project whose repo names GitHub as its origin but fetches from a local
 * bare repository, so the app runs real git with no network. `titles` gives an
 * issue another title, by its number. `origin` is that bare repository.
 * `cleanup` removes everything this made: `base` and `scenario`.
 */
export function setup(titles: Partial<Record<number, string>> = {}): {
  base: { path: string; cleanup(): void }
  work: string
  origin: string
  scenario: FakeScenario
  cleanup(): void
} {
  const base = tempFolder('hecaton-pair-')
  const origin = createRepoWithOrigin(base.path)
  useGitHubOrigin(origin.work, origin.origin, GITHUB)
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify([
          ghIssue(3, titles[3] ?? 'Mirror figure'),
          ghIssue(4, titles[4] ?? 'Detailed map', { body: 'Blocked by #5' }),
          ghIssue(5, titles[5] ?? 'Map data'),
          ghIssue(6, titles[6] ?? 'Check-in')
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ]
  })
  const cleanup = (): void => {
    base.cleanup()
    scenario.cleanup()
  }
  return { base, work: origin.work, origin: origin.origin, scenario, cleanup }
}

/** Makes the system file picker answer with these paths, or as cancelled for `null`. */
export async function answerFilePicker(
  app: ElectronApplication,
  filePaths: string[] | null
): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: picked === null,
      filePaths: picked ?? []
    })) as typeof dialog.showOpenDialog
  }, filePaths)
}

/**
 * Adds a base folder as a project through Add project. Its team is the worker
 * and the reviewer, as a new project's was before #326: once it is the
 * selected tab, the other built-in roles are switched off in its settings, so
 * a spec switches on only the roles it tests. With `fullSuite` it keeps the
 * switches a new project starts with: every built-in role on.
 */
export async function addProject(
  app: ElectronApplication,
  page: Page,
  folder: string,
  { fullSuite = false }: { fullSuite?: boolean } = {}
): Promise<void> {
  await answerFilePicker(app, [folder])
  await page.getByRole('button', { name: 'Add project' }).click()
  if (fullSuite) return
  // A tab's title is its project's base folder, as the app keeps it: the real path.
  await expect(
    page.getByRole('tablist', { name: 'Projects' }).getByRole('tab', { selected: true })
  ).toHaveAttribute('title', realpathSync(folder))
  await switchRolesOff(page, 'Taskmaster', 'Planner', 'Librarian')
}

/** Opens the selected project's settings, and returns the Project settings dialog (#344). */
export async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Project settings' })
}

/** Clicks Save in the Project settings dialog, and waits for it to close (#352). */
export async function saveSettings(dialog: Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
}

/**
 * Switches each role named, by its title, on in the selected project's
 * settings, and saves (#323).
 */
export async function switchRolesOn(page: Page, ...roles: string[]): Promise<void> {
  const settings = await openSettings(page)
  const group = settings.getByRole('group', { name: 'Roles', exact: true })
  for (const role of roles) await group.getByRole('switch', { name: role, exact: true }).check()
  await saveSettings(settings)
}

/**
 * Switches each role named, by its title, off in the selected project's
 * settings, and saves (#326).
 */
export async function switchRolesOff(page: Page, ...roles: string[]): Promise<void> {
  const settings = await openSettings(page)
  const group = settings.getByRole('group', { name: 'Roles', exact: true })
  for (const role of roles) await group.getByRole('switch', { name: role, exact: true }).uncheck()
  await saveSettings(settings)
}

/**
 * Checks "Auto-merge by default" in the selected project's settings, and
 * saves, so a pair merges by itself (#344).
 */
export async function autoMergeByDefault(page: Page): Promise<void> {
  const settings = await openSettings(page)
  await settings.getByLabel('Auto-merge by default').check()
  await saveSettings(settings)
}

/** The left pane, the agents' (#373). */
export function agentsPane(page: Page): Locator {
  return page.getByRole('region', { name: 'Agents', exact: true })
}

/** The pane of the project's issues, the one with Ready and Blocked in it (#373). */
export function issuesPane(page: Page): Locator {
  return page.getByRole('region', { name: 'Issues', exact: true })
}

/** The selected issue in the middle of the window, not the pane of all of them (#373). */
export function issueView(page: Page): Locator {
  return page.getByRole('region', { name: 'Issue', exact: true })
}

/** The agent bar under the project tabs (#113). */
export function agentBar(page: Page) {
  return page.getByRole('region', { name: 'Agent bar' })
}

/**
 * One icon's column in the agent bar, with its Model and Effort fields,
 * named by the icon: Generalist's, or a role's such as "Worker" (#201).
 */
export function barColumn(page: Page, name: string) {
  return agentBar(page).getByRole('group', { name, exact: true })
}

/** The names of the agent bar's columns, from the left (#373). */
export function columnNames(page: Page): Promise<string[]> {
  return agentBar(page)
    .getByRole('group')
    .evaluateAll((groups) => groups.map((group) => group.getAttribute('aria-label') ?? ''))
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

/** A box drawn in the window. */
export type Box = { x: number; y: number; width: number; height: number }

/**
 * Where an element is drawn in the window, as Playwright's box, or throws
 * when it is not on screen.
 */
export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

/**
 * Whether a box lies wholly inside another from left to right, give or take
 * half a pixel for sub-pixel layout.
 */
export function within(box: Box, room: Box): boolean {
  return box.x >= room.x - 0.5 && box.x + box.width <= room.x + room.width + 0.5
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

// The window's own objects, as types only, for `fieldShape`.
interface StyleWindow {
  getComputedStyle(element: unknown): {
    color: string
    appearance: string
    paddingLeft: string
    paddingRight: string
    borderLeftWidth: string
  }
}

/** The Model field's arrow, which opens its list (#164). */
export function modelArrow(field: Locator): Locator {
  return field.locator('..').getByRole('button', { name: 'Show all aliases' })
}

/** The Effort field's arrow, which is only drawn (#179). */
export function effortArrow(field: Locator): Locator {
  return field.locator('..').locator('.effort-select-arrow')
}

/**
 * Where a Model or Effort field puts its text and its arrow (#179): its inset,
 * the room it keeps on the right, its border, and its arrow's drawn size, its
 * distance from the field's right edge, how far its middle is from the
 * field's, and its colour. Two fields that draw their text and arrow alike
 * give the same shape.
 */
export async function fieldShape(
  field: Locator,
  arrow: Locator
): Promise<{
  paddingLeft: string
  paddingRight: string
  borderLeftWidth: string
  arrow: { width: number; height: number; right: number; middle: number; colour: string }
}> {
  const [box, drawn] = await Promise.all([boxOf(field), boxOf(arrow.locator('svg'))])
  const { paddingLeft, paddingRight, borderLeftWidth } = await field.evaluate((element) =>
    (globalThis as unknown as StyleWindow).getComputedStyle(element)
  )
  const colour = await arrow.evaluate(
    (element) => (globalThis as unknown as StyleWindow).getComputedStyle(element).color
  )
  const round = (value: number): number => Math.round(value * 10) / 10
  return {
    paddingLeft,
    paddingRight,
    borderLeftWidth,
    arrow: {
      width: round(drawn.width),
      height: round(drawn.height),
      right: round(box.x + box.width - (drawn.x + drawn.width)),
      middle: round(drawn.y + drawn.height / 2 - (box.y + box.height / 2)),
      colour
    }
  }
}

/** The colours an Effort field's choices are drawn in, in its open list (#179). */
export async function optionColours(field: Locator): Promise<string[]> {
  return field
    .locator('option')
    .evaluateAll((options) =>
      options.map((option) => (globalThis as unknown as StyleWindow).getComputedStyle(option).color)
    )
}

/**
 * A brief up to the naming part the app adds at its end (#532), for a spec
 * that reads how the rest of it ends, such as with its skills.
 */
export function beforeNaming(brief: string): string {
  const at = brief.indexOf('\n\n## Your name\n')
  return at < 0 ? brief : brief.slice(0, at)
}

/**
 * Starts a chat with one click on the agent bar's Generalist icon, on the model
 * and effort chosen under it: the way to start a chat (#113, #139).
 */
export async function newChat(page: Page): Promise<void> {
  await agentBar(page).getByRole('button', { name: 'Generalist' }).click()
}

/**
 * Stops an agent from the agents pane, as you do: Stop on its row in the top
 * list, then Stop in the dialog that names it, after checking its words, the
 * same for every agent from the agent bar (#501).
 */
export async function stopAgent(page: Page, label: string): Promise<void> {
  const pane = agentsPane(page)
  await pane
    .getByRole('list', { name: 'Agents', exact: true })
    .getByRole('button', { name: 'Stop', exact: true })
    .click()
  const dialog = pane.getByRole('dialog', { name: `Stop ${label}` })
  await expect(dialog).toContainText(
    `Stop ${label}? Its conversation is kept, and you can restart it from Done.`
  )
  await dialog.getByRole('button', { name: 'Stop' }).click()
}

export function item(page: Page, group: string, title: string) {
  return issuesPane(page)
    .getByRole('region', { name: group })
    .getByRole('listitem')
    .filter({ hasText: title })
}

/** A team's block in the left pane, by its issue number, as a screen reader names it. */
export function teamBlock(scope: Page | Locator, issueNumber: number): Locator {
  return scope.getByRole('region', { name: `Team on #${issueNumber}` })
}

/** The strip under the terminal of the team that is open. */
export function teamStrip(page: Page): Locator {
  return page.getByRole('region', { name: 'Team status' })
}

/** The terminal shown in the middle of the window: hidden terminals are left out (#363). */
export function shownTerminal(page: Page): Locator {
  return page.locator('[data-terminal-id]:visible')
}

/** What the terminal shown in the middle prints: its rows as xterm draws them (#363). */
export function terminalText(page: Page): Locator {
  return shownTerminal(page).locator('.xterm-rows')
}

/**
 * Types a line into the terminal shown: a click gives it the keyboard, then
 * the line and Enter (#363).
 */
export async function typeLine(page: Page, line: string): Promise<void> {
  await shownTerminal(page).click()
  await page.keyboard.type(line)
  await page.keyboard.press('Enter')
}

/**
 * Writes `data` to a terminal's program with the app's `terminal.write`
 * request, as the keyboard would, also while the terminal is hidden (#363).
 */
export async function writeToTerminal(terminal: Locator, data: string): Promise<void> {
  const id = await terminal.getAttribute('data-terminal-id')
  if (!id) throw new Error('Not a terminal: it has no data-terminal-id')
  // Only a type: the callback runs inside the window, where the preload put `hecaton`.
  await terminal
    .page()
    .evaluate(
      (arg) =>
        (globalThis as unknown as { hecaton: HecatonApi }).hecaton.request('terminal.write', arg),
      { id, data }
    )
}

/** A device attributes query (DA1), as Claude Code sends when it starts. */
export const DA1 = '\x1b[c'

/**
 * A line typed after the one answer to `DA1`, as the fake `claude attach`
 * reads it. On macOS and Linux the window's xterm answers. On Windows the
 * console answers it itself, in a way of its own, and the query never reaches
 * the window (#582).
 */
export function afterDa1Answer(line: string): unknown {
  return process.platform === 'win32'
    ? expect.stringMatching(new RegExp(`^\\x1b\\[\\?[\\d;]+c${line}$`))
    : `\x1b[?1;2c${line}`
}

/** A program for terminal tests that prints `<label>:size=` and `<label>:got=<line>`. */
const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

/**
 * Opens a terminal on the fake program with the development opener: its
 * Command field and Open (#363).
 */
export async function openFakeTerminal(page: Page, label: string): Promise<void> {
  // By its name on Windows, where Node's own path often has a space, which the field splits at.
  const node = process.platform === 'win32' ? 'node' : process.execPath
  await page.getByLabel('Command').fill(`${node} ${FAKE_TTY} ${label}`)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
}

/** One merge gate in the pair strip, by its label, such as "Approved". */
export function gate(page: Page, label: string) {
  return page
    .getByRole('list', { name: 'Merge gates' })
    .getByRole('listitem')
    .filter({ hasText: `${label}:` })
}

/**
 * The skills a built-in role's own file names (#196), read from
 * `resources/roles/`, so a test of a project's more skills follows the role
 * files as later issues change them.
 */
export function builtInSkills(role: string): string[] {
  const file = `${role}.md`
  const text = readFileSync(resolve(__dirname, '..', 'resources', 'roles', file), 'utf8')
  return roleFile(text, file).skills
}
