// #183: the project tabs can be dragged along the strip into another order,
// or moved one place with Option+Shift+Left and Right. The main process keeps
// the order in projects.json, so it survives a restart.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject } from './pair-setup'

const NAMES = ['alpha', 'bravo', 'charlie'] as const

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

function tabList(page: Page): Locator {
  return page.getByRole('tablist', { name: 'Projects' })
}

function tab(page: Page, name: string): Locator {
  return tabList(page).getByRole('tab', { name, exact: true })
}

/** The order of `projects` in projects.json. */
function storedOrder(userDataDir: string): string[] {
  const registry = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8')) as {
    projects: { id: string }[]
  }
  return registry.projects.map((project) => project.id)
}

/** Presses the middle of a tab and moves the pointer `dx` along the strip, and `dy` down. */
async function pressAndMove(page: Page, name: string, dx: number, dy = 0): Promise<void> {
  const box = await boxOf(tab(page, name))
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 12 })
}

test('drags a tab into another place, keeps it across a restart, and moves one with the keyboard', async () => {
  const base = tempFolder('hecaton-tab-order-')
  const first = await launchApp()
  try {
    const { app, page } = first
    for (const name of NAMES) {
      const folder = join(base.path, name)
      createRepo(folder, {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
      await addProject(app, page, folder)
      await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
    }
    await tab(page, 'bravo').click()
    await expect(tab(page, 'bravo')).toHaveAttribute('aria-selected', 'true')
    const tabs = tabList(page).getByRole('tab')
    await expect(tabs).toHaveText(['alpha', 'bravo', 'charlie'])

    // The last tab, dragged to the front. The pointer goes down off the strip
    // on the way: only the way along it counts.
    const alphaBefore = await boxOf(tab(page, 'alpha'))
    const charlieBefore = await boxOf(tab(page, 'charlie'))
    await pressAndMove(page, 'charlie', -30, 60)
    // It follows the pointer.
    await expect
      .poll(async () => (await boxOf(tab(page, 'charlie'))).x)
      .toBeCloseTo(charlieBefore.x - 30, 0)
    await page.mouse.move(alphaBefore.x - 40, charlieBefore.y + 60, { steps: 12 })
    // The others slide aside, in about 150 ms, to show where it will land.
    await expect(tab(page, 'alpha').locator('..')).toHaveCSS('transition-duration', '0.15s')
    await expect
      .poll(async () => (await boxOf(tab(page, 'alpha'))).x)
      .toBeGreaterThan(alphaBefore.x + 20)
    await page.mouse.up()
    await expect(tabs).toHaveText(['charlie', 'alpha', 'bravo'])
    // The drag left the selection as it was.
    await expect(tab(page, 'bravo')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(page, 'charlie')).toHaveAttribute('aria-selected', 'false')
    await expect.poll(() => storedOrder(first.userDataDir)).toEqual(['charlie', 'alpha', 'bravo'])
    // Nothing is left shifted: the first tab sits where the first tab sat.
    await expect.poll(async () => (await boxOf(tab(page, 'charlie'))).x).toBe(alphaBefore.x)

    // Escape during a drag puts the tab back, and changes nothing.
    const alphaPlace = await boxOf(tab(page, 'alpha'))
    await pressAndMove(page, 'alpha', 300)
    await expect
      .poll(async () => (await boxOf(tab(page, 'alpha'))).x)
      .toBeGreaterThan(alphaPlace.x + 20)
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await boxOf(tab(page, 'alpha'))).x).toBe(alphaPlace.x)
    await page.mouse.up()
    await expect(tabs).toHaveText(['charlie', 'alpha', 'bravo'])
    await expect(tab(page, 'bravo')).toHaveAttribute('aria-selected', 'true')
    expect(storedOrder(first.userDataDir)).toEqual(['charlie', 'alpha', 'bravo'])

    // With reduced motion the tabs jump instead of sliding.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await pressAndMove(page, 'charlie', 300)
    await expect(tab(page, 'bravo').locator('..')).toHaveCSS('transition-duration', '0s')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.emulateMedia({ reducedMotion: null })
    await expect(tabs).toHaveText(['charlie', 'alpha', 'bravo'])

    // A click still selects, and so does a press that moves less than a few pixels.
    await tab(page, 'alpha').click()
    await expect(tab(page, 'alpha')).toHaveAttribute('aria-selected', 'true')
    await pressAndMove(page, 'charlie', 3)
    await page.mouse.up()
    await expect(tab(page, 'charlie')).toHaveAttribute('aria-selected', 'true')
    await expect(tabs).toHaveText(['charlie', 'alpha', 'bravo'])

    // Pressing × never starts a drag.
    const remove = page.getByRole('button', { name: 'Remove alpha' })
    const removeBox = await boxOf(remove)
    await page.mouse.move(removeBox.x + removeBox.width / 2, removeBox.y + removeBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(removeBox.x - 200, removeBox.y + removeBox.height / 2, { steps: 12 })
    await expect(tabList(page)).not.toHaveAttribute('data-dragging', 'true')
    await page.mouse.up()
    await expect(tabs).toHaveText(['charlie', 'alpha', 'bravo'])

    // From the keyboard: the focused tab moves one place, keeps the focus,
    // and its new place is said.
    const status = page.getByRole('navigation', { name: 'Projects' }).getByRole('status')
    await tab(page, 'charlie').focus()
    await page.keyboard.press('Alt+Shift+ArrowRight')
    await expect(tabs).toHaveText(['alpha', 'charlie', 'bravo'])
    await expect(tab(page, 'charlie')).toBeFocused()
    await expect(status).toHaveText('charlie, 2 of 3')
    await page.keyboard.press('Alt+Shift+ArrowRight')
    await expect(tabs).toHaveText(['alpha', 'bravo', 'charlie'])
    await expect(tab(page, 'charlie')).toBeFocused()
    await expect(status).toHaveText('charlie, 3 of 3')
    // At the end it goes no further.
    await page.keyboard.press('Alt+Shift+ArrowRight')
    await page.keyboard.press('Alt+Shift+ArrowLeft')
    await expect(tabs).toHaveText(['alpha', 'charlie', 'bravo'])
    await expect(tab(page, 'charlie')).toBeFocused()
    await expect(status).toHaveText('charlie, 2 of 3')
    // An arrow without Option and Shift moves nothing.
    await page.keyboard.press('ArrowLeft')
    await expect(tabs).toHaveText(['alpha', 'charlie', 'bravo'])
    await expect.poll(() => storedOrder(first.userDataDir)).toEqual(['alpha', 'charlie', 'bravo'])
  } finally {
    await first.app.close()
  }

  // A restart shows the tabs in the order they were left in.
  const second = await launchApp({ userDataDir: first.userDataDir })
  try {
    await expect(tabList(second.page).getByRole('tab')).toHaveText(['alpha', 'charlie', 'bravo'])
    await expect(tab(second.page, 'charlie')).toHaveAttribute('aria-selected', 'true')

    // And a drag after the restart is kept too: the last tab to the front.
    const firstBox = await boxOf(tab(second.page, 'alpha'))
    await pressAndMove(second.page, 'bravo', -400)
    await second.page.mouse.up()
    await expect(tabList(second.page).getByRole('tab')).toHaveText(['bravo', 'alpha', 'charlie'])
    await expect.poll(async () => (await boxOf(tab(second.page, 'bravo'))).x).toBe(firstBox.x)
    await expect.poll(() => storedOrder(second.userDataDir)).toEqual(['bravo', 'alpha', 'charlie'])
  } finally {
    await second.app.close()
    base.cleanup()
  }
})
