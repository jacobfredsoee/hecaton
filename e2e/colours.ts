// The window's colours as tests read them, and View > Appearance as tests
// choose it (#157, #163, #182).

import type { ElectronApplication, Page } from '@playwright/test'

/** A choice in View > Appearance. */
export type AppearanceChoice = 'system' | 'light' | 'dark'

// The window's globals, as types only: evaluate callbacks run inside the window.
interface StyleWindow {
  document: {
    documentElement: unknown
    body: { append(node: unknown): void }
    createElement(tag: 'span'): { style: { color: string }; remove(): void }
  }
  getComputedStyle(element: unknown): {
    getPropertyValue(name: string): string
    color: string
  }
}

/** A colour variable as the window has it now, such as `--bg`. */
export function variable(page: Page, name: string): Promise<string> {
  return page.evaluate((property) => {
    const window = globalThis as unknown as StyleWindow
    return window
      .getComputedStyle(window.document.documentElement)
      .getPropertyValue(property)
      .trim()
  }, name)
}

/** The colour a variable gives, as the window writes a computed colour. */
export function computedColour(page: Page, name: string): Promise<string> {
  return page.evaluate((property) => {
    const window = globalThis as unknown as StyleWindow
    const probe = window.document.createElement('span')
    probe.style.color = `var(${property})`
    window.document.body.append(probe)
    const colour = window.getComputedStyle(probe).color
    probe.remove()
    return colour
  }, name)
}

/** Clicks a choice in View > Appearance, as the menu does. */
export async function chooseInMenu(
  app: ElectronApplication,
  choice: AppearanceChoice
): Promise<void> {
  await app.evaluate(({ Menu }, id) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(id)
    if (!item) throw new Error(`No menu item ${id}`)
    item.click()
  }, `appearance-${choice}`)
}
