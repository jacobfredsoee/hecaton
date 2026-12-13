// The agents pane scrolls in its own areas (#150): Done fills the room left
// below what runs and scrolls on its own, oldest first, and nothing in the
// pane is ever drawn outside it.

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario, type FakeScenario, type FakeSession } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

/** The project's folder is named `shop`, so its id, and its chats' session names, are known. */
const PROJECT = 'shop'

async function addProject(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

/** A chat of the project as the fake `claude` keeps it; stopped when it has no status. */
function chat(n: number, folder: string, startedAt: number, running: boolean): FakeSession {
  const id = (0xc0000000 + n).toString(16).slice(-8)
  return {
    id,
    name: `hecaton-${PROJECT}-chat-${n}`,
    cwd: folder,
    kind: 'background',
    startedAt,
    sessionId: `${id}-0000-4000-8000-000000000000`,
    ...(running ? { status: 'idle', state: 'blocked' } : { state: 'done' })
  }
}

/** Sessions from an earlier run of the app, before it starts. */
function seed(scenario: FakeScenario, sessions: FakeSession[]): void {
  writeFileSync(
    join(scenario.dir, 'claude-sessions.json'),
    JSON.stringify({ next: sessions.length + 1, sessions })
  )
}

async function box(locator: Locator): Promise<{ top: number; bottom: number; height: number }> {
  const found = await locator.boundingBox()
  if (!found) throw new Error('Not on screen')
  return { top: found.y, bottom: found.y + found.height, height: found.height }
}

/** How far an element's content reaches past its box, and how far it is scrolled. */
function scrolling(locator: Locator) {
  return locator.evaluate((element) => ({
    overflow: element.scrollHeight - element.clientHeight,
    scrollTop: element.scrollTop
  }))
}

/**
 * The pane ends above the status bar, nothing in it is laid out past its
 * bottom, and it never grows past its own height.
 */
async function expectInsidePane(page: Page): Promise<void> {
  const pane = page.getByRole('region', { name: 'Agents' })
  const paneBox = await box(pane)
  expect(paneBox.bottom).toBeLessThanOrEqual((await box(page.locator('.status-bar'))).top + 0.5)
  expect((await scrolling(pane)).overflow).toBe(0)
  for (const part of [pane.locator('.agents-running'), pane.locator('details.agents-done')]) {
    expect((await box(part)).bottom).toBeLessThanOrEqual(paneBox.bottom + 0.5)
  }
}

test('Done scrolls on its own, oldest first, and keeps its place while the list updates', async () => {
  const base = tempFolder('hecaton-done-scroll-')
  const folder = join(base.path, PROJECT)
  mkdirSync(folder)
  const scenario = createFakeScenario()
  // 32 chats stopped while the app was closed: each is sorted by when it
  // started, chat 32 first. And one that runs.
  seed(scenario, [
    ...Array.from({ length: 32 }, (_, i) => chat(i + 1, folder, 10_000 - i * 100, false)),
    chat(40, folder, 20_000, true)
  ])
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, folder)
    const pane = page.getByRole('region', { name: 'Agents' })
    const done = pane.locator('details.agents-done')
    const summary = done.locator('summary')
    await expect(summary).toHaveText('Done (32)')
    await expect(pane.getByRole('button', { name: /^Chat 40/ })).toContainText('idle')

    // Closed, Done is one line under what runs.
    expect(Math.round((await box(done)).height)).toBe(Math.round((await box(summary)).height))
    await expectInsidePane(page)

    await summary.click()
    const list = pane.getByRole('list', { name: 'Done' })
    const rows = list.getByRole('button', { name: /^Chat \d+/ })
    await expect(rows).toHaveCount(32)
    expect(
      await rows.evaluateAll((buttons) =>
        buttons.map((b) => b.querySelector('.agent-label')?.textContent)
      )
    ).toEqual(Array.from({ length: 32 }, (_, i) => `Chat ${32 - i}`))
    await expectInsidePane(page)
    // What runs stays in view.
    await expect(pane.getByRole('button', { name: /^Chat 40/ })).toBeInViewport()

    // Done scrolls, and its "Done (N)" line stays at its top.
    const { overflow } = await scrolling(done)
    expect(overflow).toBeGreaterThan(0)
    await done.evaluate((element) => (element.scrollTop = element.scrollHeight))
    await expect(rows.last()).toBeInViewport()
    expect(Math.abs((await box(summary)).top - (await box(done)).top)).toBeLessThan(1)
    await expect(summary).toBeInViewport()

    // An update to the list keeps the place.
    const middle = Math.round(overflow / 2)
    await done.evaluate((element, top) => (element.scrollTop = top), middle)
    scenario.updateSession((0xc0000000 + 40).toString(16).slice(-8), {
      status: 'busy',
      state: 'working'
    })
    await expect(pane.getByRole('button', { name: /^Chat 40/ })).toContainText('working')
    expect((await scrolling(done)).scrollTop).toBe(middle)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('with many running agents and Done open, both areas scroll and nothing overlaps', async () => {
  const base = tempFolder('hecaton-done-scroll-')
  const folder = join(base.path, PROJECT)
  mkdirSync(folder)
  const scenario = createFakeScenario()
  seed(scenario, [
    ...Array.from({ length: 12 }, (_, i) => chat(i + 1, folder, 1_000 + i, true)),
    ...Array.from({ length: 10 }, (_, i) => chat(i + 21, folder, 100 + i, false))
  ])
  try {
    const { app, page } = await launchApp({ scenario })
    // A short window, so what runs needs more than the pane has.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1200, 560))
    await addProject(app, page, folder)
    const pane = page.getByRole('region', { name: 'Agents' })
    const running = pane.locator('.agents-running')
    const done = pane.locator('details.agents-done')
    await expect(running.getByRole('button', { name: /^Chat \d+/ })).toHaveCount(12)
    await expect(done.locator('summary')).toHaveText('Done (10)')
    await done.locator('summary').click()
    await expect(
      pane.getByRole('list', { name: 'Done' }).getByRole('button', { name: /^Chat/ })
    ).toHaveCount(10)

    await expectInsidePane(page)
    // Both scroll on their own.
    expect((await scrolling(running)).overflow).toBeGreaterThan(0)
    expect((await scrolling(done)).overflow).toBeGreaterThan(0)
    // Done is under what runs, never over it, and keeps room for its line and about three rows.
    const runningBox = await box(running)
    const doneBox = await box(done)
    expect(runningBox.bottom).toBeLessThanOrEqual(doneBox.top + 0.5)
    // A row: a stopped chat with its type line (#174) and its Restart.
    const row = await box(pane.getByRole('list', { name: 'Done' }).locator('li.agent-item').first())
    expect(doneBox.height).toBeGreaterThanOrEqual(
      (await box(done.locator('summary'))).height + 3 * row.height - 1
    )

    // The last running chat can be scrolled into view, and Done does not move.
    await running.evaluate((element) => (element.scrollTop = element.scrollHeight))
    await expect(running.getByRole('button', { name: /^Chat 12/ })).toBeInViewport()
    expect((await box(done)).top).toBeCloseTo(doneBox.top, 0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
