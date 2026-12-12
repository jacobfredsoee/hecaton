import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { join } from 'node:path'
import { launchApp, PROJECT_ROOT } from './launch'

const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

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

/** Opens a terminal on the fake program through the development opener. */
async function openFakeTerminal(label: string): Promise<void> {
  await page.getByLabel('Command').fill(`${process.execPath} ${FAKE_TTY} ${label}`)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
}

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
  await openFakeTerminal('A')
  const view = terminal(0)
  await expect(view).toBeVisible()
  await expect(view.locator('.xterm-rows')).toContainText('A:size=')

  // The terminal fits its pane, so the program sees the fitted size.
  // A slow CI run once took longer than the default 5 seconds to fit (#66).
  await expect
    .poll(async () => (await reportedSizes(0, 'A')).at(-1)?.[0], { timeout: 15_000 })
    .not.toBe(80)
  const before = (await reportedSizes(0, 'A')).at(-1)

  await view.click()
  await page.keyboard.type('hello')
  await page.keyboard.press('Enter')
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
  await openFakeTerminal('B')
  const first = terminal(0)
  const second = terminal(1)
  await expect(second).toBeVisible()
  await expect(first).toBeHidden()
  await expect(second.locator('.xterm-rows')).toContainText('B:size=')

  // Send a line to the hidden terminal's program.
  const firstId = await first.getAttribute('data-terminal-id')
  await page.evaluate(
    (id) =>
      (
        globalThis as unknown as {
          hecaton: { request(name: string, arg: unknown): Promise<unknown> }
        }
      ).hecaton.request('terminal.write', { id, data: 'while-hidden\r' }),
    firstId
  )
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
