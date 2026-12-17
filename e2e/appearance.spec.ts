import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempFolder } from '../test/helpers/git'
import { chooseInMenu, menuState, variable } from './colours'
import { launchApp } from './launch'
import { openFakeTerminal, writeToTerminal } from './pair-setup'

// #157: View > Appearance forces Light or Dark, or follows the system. The
// main process sets `nativeTheme.themeSource`, the window follows
// `prefers-color-scheme`, and the choice is kept in appearance.json.

// The window's globals, as types only: evaluate callbacks run inside the window.
interface StyleWindow {
  document: { documentElement: unknown }
  getComputedStyle(element: unknown): { colorScheme: string }
  appearanceMarker?: string
}

/** The `color-scheme` the window's root has now. */
function colorScheme(page: Page): Promise<string> {
  return page.evaluate(() => {
    const window = globalThis as unknown as StyleWindow
    return window.getComputedStyle(window.document.documentElement).colorScheme
  })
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
    await openFakeTerminal(page, 'A')
    const view = page.locator('[data-terminal-id]')
    const rows = view.locator('.xterm-rows')
    await expect(rows).toContainText('A:size=')
    const terminalId = await view.getAttribute('data-terminal-id')
    await writeToTerminal(view, 'before-switch\r')
    await expect(rows).toContainText('A:got=before-switch')
    // The xterm draws its theme's background on this element.
    const terminalBackground = view.locator('.xterm-scrollable-element')

    // Dark: the window and its terminal are dark.
    await chooseInMenu(app, 'dark')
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
    await chooseInMenu(app, 'light')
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
    await writeToTerminal(view, 'after-switch\r')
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
    await chooseInMenu(second.app, 'system')
    expect(await menuState(second.app)).toEqual({ checked: ['system'], themeSource: 'system' })
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, appearance: 'system' })
  } finally {
    await second.app.close()
    data.cleanup()
  }
})
