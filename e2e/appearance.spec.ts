import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempFolder } from '../test/helpers/git'
import { launchApp, PROJECT_ROOT } from './launch'

// #157: View > Appearance forces Light or Dark, or follows the system. The
// main process sets `nativeTheme.themeSource`, the window follows
// `prefers-color-scheme`, and the choice is kept in appearance.json.

const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

const CHOICES = ['system', 'light', 'dark'] as const
type Choice = (typeof CHOICES)[number]

// The window's globals, as types only: evaluate callbacks run inside the window.
interface StyleWindow {
  document: { documentElement: unknown }
  getComputedStyle(element: unknown): {
    getPropertyValue(name: string): string
    colorScheme: string
    backgroundColor: string
  }
  appearanceMarker?: string
}

/** A colour variable as the window has it now, such as `--bg`. */
function variable(page: Page, name: string): Promise<string> {
  return page.evaluate((property) => {
    const window = globalThis as unknown as StyleWindow
    return window
      .getComputedStyle(window.document.documentElement)
      .getPropertyValue(property)
      .trim()
  }, name)
}

/** The `color-scheme` the window's root has now. */
function colorScheme(page: Page): Promise<string> {
  return page.evaluate(() => {
    const window = globalThis as unknown as StyleWindow
    return window.getComputedStyle(window.document.documentElement).colorScheme
  })
}

/** Clicks a choice in View > Appearance, as the menu does. */
async function choose(app: ElectronApplication, choice: Choice): Promise<void> {
  await app.evaluate(({ Menu }, id) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(id)
    if (!item) throw new Error(`No menu item ${id}`)
    item.click()
  }, `appearance-${choice}`)
}

/** The choices that are checked in View > Appearance, and what `nativeTheme` was given. */
function menuState(app: ElectronApplication): Promise<{ checked: string[]; themeSource: string }> {
  return app.evaluate(({ Menu, nativeTheme }, choices) => {
    const menu = Menu.getApplicationMenu()
    return {
      checked: choices.filter((choice) => menu?.getMenuItemById(`appearance-${choice}`)?.checked),
      themeSource: nativeTheme.themeSource
    }
  }, CHOICES)
}

/** appearance.json as the app saved it. */
function saved(userDataDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'appearance.json'), 'utf8'))
  } catch {
    return 'no file'
  }
}

test('forces Light or Dark from View > Appearance, switches an open terminal at once, and is still light after a restart', async () => {
  // Two launches: CI runners are slow to start the app.
  test.setTimeout(90_000)
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  const first = await launchApp({ userDataDir: data.path })
  const { app, page, userDataDir } = first
  try {
    // System is the default, and nothing is saved until you choose.
    expect(await menuState(app)).toEqual({ checked: ['system'], themeSource: 'system' })
    expect(saved(userDataDir)).toBe('no file')

    // A terminal with output in it, to see that switching keeps it.
    await page.getByLabel('Command').fill(`${process.execPath} ${FAKE_TTY} A`)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    const view = page.locator('[data-terminal-id]')
    const rows = view.locator('.xterm-rows')
    await expect(rows).toContainText('A:size=')
    const terminalId = await view.getAttribute('data-terminal-id')
    await page.evaluate(
      (id) =>
        (
          globalThis as unknown as {
            hecaton: { request(name: string, payload: unknown): Promise<unknown> }
          }
        ).hecaton.request('terminal.write', { id, data: 'before-switch\r' }),
      terminalId
    )
    await expect(rows).toContainText('A:got=before-switch')
    // The xterm draws its theme's background on this element.
    const terminalBackground = view.locator('.xterm-scrollable-element')

    // Dark: the window and its terminal are dark.
    await choose(app, 'dark')
    expect(await menuState(app)).toEqual({ checked: ['dark'], themeSource: 'dark' })
    await expect.poll(() => variable(page, '--bg')).toBe('#16181d')
    expect(await colorScheme(page)).toBe('dark')
    await expect(terminalBackground).toHaveCSS('background-color', 'rgb(22, 24, 29)')
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, appearance: 'dark' })

    // A marker in the page, which a reload would take away.
    await page.evaluate(() => {
      ;(globalThis as unknown as StyleWindow).appearanceMarker = 'kept'
    })

    // Light: --bg and the rest change in the window, at once, with no reload.
    await choose(app, 'light')
    expect(await menuState(app)).toEqual({ checked: ['light'], themeSource: 'light' })
    await expect.poll(() => variable(page, '--bg')).toBe('#ffffff')
    expect(await variable(page, '--text')).toBe('#1f2329')
    expect(await colorScheme(page)).toBe('light')
    await expect(terminalBackground).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, appearance: 'light' })

    // The same terminal, its program and its output are still there.
    expect(await page.evaluate(() => (globalThis as unknown as StyleWindow).appearanceMarker)).toBe(
      'kept'
    )
    await expect(view).toHaveAttribute('data-terminal-id', terminalId ?? '')
    await expect(rows).toContainText('A:got=before-switch')
    await page.evaluate(
      (id) =>
        (
          globalThis as unknown as {
            hecaton: { request(name: string, payload: unknown): Promise<unknown> }
          }
        ).hecaton.request('terminal.write', { id, data: 'after-switch\r' }),
      terminalId
    )
    await expect(rows).toContainText('A:got=after-switch')
  } finally {
    await app.close()
  }

  // After a restart the window is still light, and Light is still checked.
  const second = await launchApp({ userDataDir })
  try {
    expect(await menuState(second.app)).toEqual({ checked: ['light'], themeSource: 'light' })
    await expect.poll(() => variable(second.page, '--bg')).toBe('#ffffff')
    expect(await colorScheme(second.page)).toBe('light')

    // Back to System: the Mac decides again, and that is saved too.
    await choose(second.app, 'system')
    expect(await menuState(second.app)).toEqual({ checked: ['system'], themeSource: 'system' })
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, appearance: 'system' })
  } finally {
    await second.app.close()
    data.cleanup()
  }
})
