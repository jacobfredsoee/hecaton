import { expect, test, type Dialog, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch'
import { openFakeTerminal, shownTerminal, typeLine, writeToTerminal } from './pair-setup'

let app: ElectronApplication
let page: Page
const cspViolations: string[] = []

test.beforeAll(async () => {
  ;({ app, page } = await launchApp())
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) cspViolations.push(message.text())
  })
})

test.afterAll(async () => {
  await app?.close()
})

function terminal(index: number) {
  return page.locator('[data-terminal-id]').nth(index)
}

/** Every size the fake program in this terminal has reported, in order. */
async function reportedSizes(index: number, label: string): Promise<[number, number][]> {
  const text = (await terminal(index).locator('.xterm-rows').textContent()) ?? ''
  return [...text.matchAll(new RegExp(`${label}:size=(\\d+)x(\\d+)`, 'g'))].map((match) => [
    Number(match[1]),
    Number(match[2])
  ])
}

test('runs a program in a terminal, sends what you type, and reports resizes', async () => {
  await openFakeTerminal(page, 'A')
  const view = terminal(0)
  await expect(view).toBeVisible()
  await expect(view.locator('.xterm-rows')).toContainText('A:size=')

  // The terminal fits its pane, so the program sees the fitted size.
  // A slow CI run once took longer than the default 5 seconds to fit (#66).
  await expect
    .poll(async () => (await reportedSizes(0, 'A')).at(-1)?.[0], { timeout: 15_000 })
    .not.toBe(80)
  const before = (await reportedSizes(0, 'A')).at(-1)

  await typeLine(page, 'hello')
  await expect(view.locator('.xterm-rows')).toContainText('A:got=hello')

  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    const [width = 1400, height = 900] = window?.getSize() ?? []
    window?.setSize(width + 300, height + 150)
  })
  await expect
    .poll(
      async () => {
        const last = (await reportedSizes(0, 'A')).at(-1)
        return (
          last !== undefined && before !== undefined && last[0] > before[0] && last[1] > before[1]
        )
      },
      { timeout: 15_000 }
    )
    .toBe(true)

  expect(cspViolations).toEqual([])
})

test('keeps output that arrives while a terminal is hidden', async () => {
  await openFakeTerminal(page, 'B')
  const first = terminal(0)
  const second = terminal(1)
  await expect(second).toBeVisible()
  await expect(first).toBeHidden()
  await expect(second.locator('.xterm-rows')).toContainText('B:size=')

  // Send a line to the hidden terminal's program.
  await writeToTerminal(first, 'while-hidden\r')
  // Give the output time to arrive while the terminal is still hidden.
  await page.waitForTimeout(500)
  await expect(first).toBeHidden()

  await page.getByRole('tab', { name: 'node', exact: true }).first().click()
  await expect(first).toBeVisible()
  await expect(first.locator('.xterm-rows')).toContainText('A:got=while-hidden')
  await expect(second).toBeHidden()
})

test('shows that a program ended and closes its tab', async () => {
  await page.getByRole('button', { name: 'Close node' }).first().click()
  await expect(page.locator('[data-terminal-id]')).toHaveCount(1)
  await expect(terminal(0)).toBeVisible()
  await expect(terminal(0).locator('.xterm-rows')).toContainText('B:size=')
})

/**
 * What `claude attach` turns on: mouse reports, also for every move, as SGR
 * (#327). The fake program prints `\e` as ESC and `\a` as BEL.
 */
const MOUSE_REPORTS_ON = '\\e[?1000h\\e[?1002h\\e[?1003h\\e[?1006h'

/** A link as Claude Code prints it: the URL as its text, wrapped in OSC 8 with an id (#513). */
function oscLink(url: string, id: string): string {
  return `\\e]8;id=${id};${url}\\a${url}\\e]8;;\\a`
}

test('opens a link a program prints in the system browser, with mouse reports on', async () => {
  const pullRequest = 'https://github.com/octo/repo/pull/1'
  const file = 'file:///etc/hosts'
  await app.evaluate(({ shell }) => {
    const opened: string[] = []
    ;(globalThis as { opened?: string[] }).opened = opened
    shell.openExternal = (async (url: string) => {
      opened.push(url)
    }) as typeof shell.openExternal
  })
  const dialogs: string[] = []
  const recordDialog = (dialog: Dialog): void => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  }
  page.on('dialog', recordDialog)

  await openFakeTerminal(page, 'C')
  const view = shownTerminal(page)
  await expect(view.locator('.xterm-rows')).toContainText('C:size=')
  // The fake program prints what it reads after `C:got=`, so this turns its
  // mouse reports on and prints both links, as Claude Code would.
  await writeToTerminal(
    view,
    `${MOUSE_REPORTS_ON}${oscLink(file, 'f')} ${oscLink(pullRequest, 'p')}\r`
  )
  // The terminal also echoes the line as it was typed, so the printed one is the
  // row that starts with `C:got=`.
  const printed = view.locator('.xterm-rows > div', { hasText: 'C:got=' })
  await expect(printed).toContainText(pullRequest)

  // xterm's screen lies over the rows it draws and takes every click, so each
  // click goes to the screen where the text is drawn, as yours would.
  // A link that is not http or https is no link: a click on it opens nothing.
  await printed.getByText(file, { exact: true }).click({ force: true })
  await printed.getByText(pullRequest, { exact: true }).click({ force: true })
  await expect
    .poll(() => app.evaluate(() => (globalThis as { opened?: string[] }).opened))
    .toEqual([pullRequest])
  expect(dialogs).toEqual([])
  // The click reached the program too, as a mouse report: the terminal echoes
  // what the program is sent, and a press of the left button is `ESC [<0;`.
  await expect(view.locator('.xterm-rows')).toContainText('^[[<0;')
  page.off('dialog', recordDialog)
})
