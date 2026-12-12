import { expect, test, type Page } from '@playwright/test'
import { createFakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject } from './pair-setup'

const SLOW = { timeout: 20_000 }
/** A device attributes query (DA1), as Claude Code sends when it starts. */
const DA1 = '\x1b[c'
/** xterm's answer to it. */
const DA1_ANSWER = '\x1b[?1;2c'

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible .xterm-rows')
}

/** Types a line into the visible terminal. */
async function typeLine(page: Page, line: string): Promise<void> {
  await page.locator('[data-terminal-id]:visible').click()
  await page.keyboard.type(line)
  await page.keyboard.press('Enter')
}

/** How often `text` is on the visible terminal's screen. */
async function timesShown(page: Page, text: string): Promise<number> {
  const screen = (await visibleTerminal(page).textContent()) ?? ''
  return screen.split(text).length - 1
}

test('a reload of the window shows what a terminal printed, once (#118)', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-reload-')
  const scenario = createFakeScenario()
  const { app, page } = await launchApp({ scenario })
  try {
    await addProject(app, page, base.path)
    const pane = page.getByRole('region', { name: 'Agents' })
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-', SLOW)
    const [session] = scenario.sessions()
    if (!session) throw new Error('The chat has no session.')
    const attached = `Attached to ${session.name}`
    const attaches = (): number =>
      scenario
        .calls()
        .filter(
          (call) =>
            call.program === 'claude' && call.args[0] === 'attach' && call.args[1] === session.id
        ).length

    // The fake `claude attach` prints its line once and never draws again,
    // not on a resize either. It answers each line typed into it, once.
    await expect(visibleTerminal(page)).toContainText(attached)
    await typeLine(page, 'before the reload')
    await expect(visibleTerminal(page)).toContainText('heard: before the reload')

    // The answer to this line is on its way while the page reloads: it is in
    // the replay, and may also come as held output after it.
    await typeLine(page, 'around the reload')
    await Promise.all([
      page.waitForEvent('load'),
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.reload())
    ])

    await page
      .getByRole('region', { name: 'Agents' })
      .getByRole('button', { name: /^Chat 1/ })
      .click(SLOW)
    await expect(visibleTerminal(page)).toContainText('heard: around the reload', SLOW)
    expect(await timesShown(page, attached)).toBe(1)
    expect(await timesShown(page, 'heard: before the reload')).toBe(1)
    expect(await timesShown(page, 'heard: around the reload')).toBe(1)
    // The terminal was not attached again: this is what it printed before the reload.
    expect(attaches()).toBe(1)

    // The terminal still takes what you type.
    await typeLine(page, 'after the reload')
    await expect(visibleTerminal(page)).toContainText('heard: after the reload')
    expect(await timesShown(page, 'heard: around the reload')).toBe(1)
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})

test("a reload's new xterm does not answer the queries the old one answered (#127)", async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-reload-')
  const scenario = createFakeScenario()
  scenario.attachPrints(DA1)
  const { app, page } = await launchApp({ scenario })
  try {
    await addProject(app, page, base.path)
    const pane = page.getByRole('region', { name: 'Agents' })
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-', SLOW)
    const typed = (): string[] => scenario.typed().map(({ line }) => line)

    // The fake `claude attach` reads whole lines, so the xterm's answer to
    // its query reaches it at the start of the next line typed.
    await typeLine(page, 'before the reload')
    await expect.poll(typed).toEqual([`${DA1_ANSWER}before the reload`])
    await expect(visibleTerminal(page)).toContainText('heard: before the reload')

    await Promise.all([
      page.waitForEvent('load'),
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.reload())
    ])
    await page
      .getByRole('region', { name: 'Agents' })
      .getByRole('button', { name: /^Chat 1/ })
      .click(SLOW)
    // The replay, query and all, is written into the new xterm.
    await expect(visibleTerminal(page)).toContainText('heard: before the reload', SLOW)

    // The old xterm answered the query: the new one does not answer it again.
    await typeLine(page, 'after the reload')
    await expect.poll(typed).toEqual([`${DA1_ANSWER}before the reload`, 'after the reload'])
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})
