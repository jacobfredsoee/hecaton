import { expect, test, type Page } from '@playwright/test'
import { createFakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject } from './pair-setup'

// The window's page loads this long after the window is made. The chat's
// terminal is attached at start and prints well before that (#97).
const LOAD_DELAY_MS = 8_000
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

test('a terminal attached at start shows what it printed before the window loaded', async () => {
  // Two launches, the second with its page held back on purpose.
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-early-')
  const scenario = createFakeScenario()
  // The fake `claude attach` asks the terminal for its device attributes, and
  // waits for the answer, as Claude Code does when it starts (#127).
  scenario.attachPrints(DA1)
  try {
    const first = await launchApp({ scenario })
    await addProject(first.app, first.page, base.path)
    const pane = first.page.getByRole('region', { name: 'Agents' })
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(visibleTerminal(first.page)).toContainText('Attached to hecaton-')
    await first.app.close()

    // Quitting stopped nothing, so the next start attaches to the chat again.
    const [session] = scenario.sessions()
    if (!session) throw new Error('The chat has no session.')
    const attaches = (): number =>
      scenario
        .calls()
        .filter(
          (call) =>
            call.program === 'claude' && call.args[0] === 'attach' && call.args[1] === session.id
        ).length
    expect(attaches()).toBe(1)

    const { app, page } = await launchApp({
      scenario,
      userDataDir: first.userDataDir,
      env: { HECATON_E2E_LOAD_DELAY_MS: String(LOAD_DELAY_MS) },
      // The fake `claude attach` prints its line once, as soon as it starts,
      // and never again: not on a resize either. It has started, and the
      // window has not loaded its page yet, so nothing in the window listens.
      beforeWindow: async (started) => {
        await expect.poll(attaches, { timeout: LOAD_DELAY_MS }).toBe(2)
        const url = await started.evaluate(
          ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.getURL() ?? ''
        )
        expect(url).not.toContain('index.html')
      }
    })

    await page
      .getByRole('region', { name: 'Agents' })
      .getByRole('button', { name: /^Chat 1/ })
      .click(SLOW)
    await expect(visibleTerminal(page)).toContainText(`Attached to ${session.name}`, SLOW)
    // No later attach printed it again: this is the line from before the page loaded.
    expect(attaches()).toBe(2)

    // No xterm had the query yet, so the first one answers it, once. The fake
    // reads whole lines: the answer comes at the start of the next line typed.
    await typeLine(page, 'after the load')
    await expect
      .poll(() => scenario.typed().map(({ line }) => line))
      .toEqual([`${DA1_ANSWER}after the load`])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
