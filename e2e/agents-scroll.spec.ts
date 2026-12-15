// The agents pane scrolls in its own areas (#150): Done fills the room left
// below what runs and scrolls on its own, newest first (#170), and nothing in
// the pane is ever drawn outside it.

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

/** The chats in view in an open Done, under its "Done (N)" line, and how far down the window each is. */
function rowsInView(done: Locator) {
  return done.evaluate((element) => {
    const area = element.getBoundingClientRect()
    const top = element.querySelector('summary')?.getBoundingClientRect().bottom ?? area.top
    return [...element.querySelectorAll('ul[aria-label="Done"] > li')].flatMap((row) => {
      const box = row.getBoundingClientRect()
      return box.bottom > top && box.top < area.bottom
        ? [{ label: row.querySelector('.agent-label')?.textContent, top: box.top }]
        : []
    })
  })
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

test('Done scrolls on its own, newest first, and keeps its place while the list updates', async () => {
  const base = tempFolder('hecaton-done-scroll-')
  const folder = join(base.path, PROJECT)
  mkdirSync(folder)
  const scenario = createFakeScenario()
  // 32 chats stopped while the app was closed: each is sorted by when it
  // started, chat 1 first. And two that run.
  seed(scenario, [
    ...Array.from({ length: 32 }, (_, i) => chat(i + 1, folder, 10_000 - i * 100, false)),
    chat(40, folder, 20_000, true),
    chat(41, folder, 20_100, true)
  ])
  const id = (n: number) => (0xc0000000 + n).toString(16).slice(-8)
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
    const labels = () =>
      rows.evaluateAll((buttons) =>
        buttons.map((b) => b.querySelector('.agent-label')?.textContent)
      )
    await expect(rows).toHaveCount(32)
    expect(await labels()).toEqual(Array.from({ length: 32 }, (_, i) => `Chat ${i + 1}`))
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
    scenario.updateSession(id(40), { status: 'busy', state: 'working' })
    await expect(pane.getByRole('button', { name: /^Chat 40/ })).toContainText('working')
    expect((await scrolling(done)).scrollTop).toBe(middle)

    // One that finishes while Done is scrolled down goes on top, and the
    // rows in view stay where they are. Done can show more rows than before,
    // above them: its row leaves what runs, so Done starts higher. Whether a
    // row comes into view there depends on the height macOS gave the window
    // on this screen (#280), so only the rows that were in view are checked.
    const inView = await rowsInView(done)
    expect(inView.length).toBeGreaterThan(2)
    expect(inView[0]?.label).not.toBe('Chat 1')
    scenario.updateSession(id(40), { status: undefined, state: 'done' })
    await expect(summary).toHaveText('Done (33)')
    expect((await labels())[0]).toBe('Chat 40')
    const after = await rowsInView(done)
    const stayed = inView.map(({ label }) => after.find((row) => row.label === label))
    expect(stayed.map((row) => row?.label)).toEqual(inView.map((row) => row.label))
    stayed.forEach((row, i) => expect(row?.top).toBeCloseTo(inView[i]!.top, 0))
    await expect(list.getByRole('button', { name: /^Chat 40/ })).not.toBeInViewport()

    // At the top of Done, one that finishes shows on top.
    await done.evaluate((element) => (element.scrollTop = 0))
    scenario.updateSession(id(41), { status: undefined, state: 'done' })
    await expect(summary).toHaveText('Done (34)')
    expect((await labels()).slice(0, 3)).toEqual(['Chat 41', 'Chat 40', 'Chat 1'])
    expect((await scrolling(done)).scrollTop).toBe(0)
    await expect(list.getByRole('button', { name: /^Chat 41/ })).toBeInViewport()
    await expectInsidePane(page)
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
