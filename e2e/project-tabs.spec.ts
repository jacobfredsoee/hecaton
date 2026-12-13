// #182: the project tabs are folder tabs, as Chrome's are. The selected one
// has the agent bar's background and opens into it with no line between them;
// the others sit flat on a strip of their own, with a thin line between two of
// them and a faint background under the pointer.

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { join } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, agentBar, textEdges } from './pair-setup'

const NAMES = ['memini', 'finansberegner', 'website'] as const

// The window's globals, as types only: evaluate callbacks run inside the window.
interface StyleWindow {
  document: {
    documentElement: unknown
    body: { append(node: unknown): void }
    createElement(tag: 'span'): { style: { color: string }; remove(): void }
  }
  getComputedStyle(
    element: unknown,
    pseudo?: string
  ): {
    color: string
    content: string
    visibility: string
    backgroundColor: string
    backgroundImage: string
    borderTopColor: string
    borderLeftColor: string
    borderRightColor: string
    borderTopWidth: string
    borderBottomWidth: string
    borderBottomStyle: string
    boxShadow: string
    getPropertyValue(name: string): string
  }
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

/** The colour a variable gives, as the window writes a computed colour. */
function computedColour(page: Page, name: string): Promise<string> {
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

type Look = Omit<ReturnType<StyleWindow['getComputedStyle']>, 'getPropertyValue'>

/** The computed style of an element, or of its `::before` or `::after`. */
function styleOf(locator: Locator, pseudo?: '::before' | '::after'): Promise<Look> {
  return locator.evaluate((element, which) => {
    const style = (globalThis as unknown as StyleWindow).getComputedStyle(element, which)
    return {
      color: style.color,
      content: style.content,
      visibility: style.visibility,
      backgroundColor: style.backgroundColor,
      backgroundImage: style.backgroundImage,
      borderTopColor: style.borderTopColor,
      borderLeftColor: style.borderLeftColor,
      borderRightColor: style.borderRightColor,
      borderTopWidth: style.borderTopWidth,
      borderBottomWidth: style.borderBottomWidth,
      borderBottomStyle: style.borderBottomStyle,
      boxShadow: style.boxShadow
    }
  }, pseudo)
}

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

/** Clicks a choice in View > Appearance, as the menu does (#157). */
async function chooseInMenu(app: ElectronApplication, choice: 'light' | 'dark'): Promise<void> {
  await app.evaluate(({ Menu }, id) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(id)
    if (!item) throw new Error(`No menu item ${id}`)
    item.click()
  }, `appearance-${choice}`)
}

const CLEAR = 'rgba(0, 0, 0, 0)'

test('draws the selected project tab as a folder tab joined to the agent bar, in light and dark', async () => {
  const base = tempFolder('hecaton-tabs-')
  const { app, page } = await launchApp()
  try {
    for (const name of NAMES) {
      const folder = join(base.path, name)
      createRepo(folder, {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
      await addProject(app, page, folder)
      await expect(page.getByRole('tab', { name, selected: true })).toBeVisible()
    }
    // The selected one in the middle.
    await page.getByRole('tab', { name: 'finansberegner' }).click()
    await expect(page.getByRole('tab', { name: 'finansberegner', selected: true })).toBeVisible()

    const tabOf = (name: string) =>
      page.locator('.project-tab').filter({ has: page.getByRole('tab', { name, exact: true }) })
    const [first, selected, last] = NAMES.map(tabOf) as [Locator, Locator, Locator]
    const strip = page.getByRole('navigation', { name: 'Projects' })

    for (const mode of ['light', 'dark'] as const) {
      await chooseInMenu(app, mode)
      await expect
        .poll(() => variable(page, '--bg'), { message: mode })
        .toBe(mode === 'light' ? '#ffffff' : '#16181d')
      const bar = await computedColour(page, '--bg-bar')
      const outline = await computedColour(page, '--border')

      // The strip has a colour of its own, set apart from the agent bar, and
      // the line between them along its bottom.
      const stripLook = await styleOf(strip)
      expect(stripLook.backgroundColor, mode).toBe(await computedColour(page, '--bg-strip'))
      expect(stripLook.backgroundColor, mode).not.toBe(bar)
      expect(stripLook.borderBottomWidth, mode).toBe('1px')

      // The selected tab: the agent bar's background, outlined along its top
      // and sides, with no border along its bottom and no accent line (#83).
      const look = await styleOf(selected)
      expect(look.backgroundColor, mode).toBe(bar)
      expect(look.borderTopColor, mode).toBe(outline)
      expect(look.borderLeftColor, mode).toBe(outline)
      expect(look.borderRightColor, mode).toBe(outline)
      expect(look.borderBottomWidth, mode).toBe('0px')
      expect(look.boxShadow, mode).toBe('none')
      // Its curves at the bottom corners, outline and bar beyond it.
      for (const corner of ['::before', '::after'] as const) {
        const curve = await styleOf(selected, corner)
        expect(curve.backgroundImage, `${mode} ${corner}`).toContain('radial-gradient')
        expect(curve.backgroundImage, `${mode} ${corner}`).toContain(outline)
        expect(curve.backgroundImage, `${mode} ${corner}`).toContain(bar)
      }

      // The tabs that are not selected have none of these: no background, no
      // outline, nothing along their bottom, so the strip's line runs under them.
      for (const other of [first, last]) {
        const flat = await styleOf(other)
        expect(flat.backgroundColor, mode).toBe(CLEAR)
        expect(flat.borderTopColor, mode).toBe(CLEAR)
        expect(flat.borderLeftColor, mode).toBe(CLEAR)
        expect(flat.boxShadow, mode).toBe('none')
        expect((await styleOf(other, '::after')).backgroundColor, mode).toBe(CLEAR)
      }
    }

    // The selected tab reaches down over the strip's line and meets the agent
    // bar, so there is no line between them.
    const barTop = (await boxOf(agentBar(page))).y
    const stripBox = await boxOf(strip)
    const selectedBox = await boxOf(selected)
    expect(stripBox.y + stripBox.height).toBe(barTop)
    expect(selectedBox.y + selectedBox.height).toBe(barTop)
    // Each tab is as wide as its name and × need: no name is cut off, and ×
    // comes after it, inside the tab.
    for (const name of NAMES) {
      const button = await boxOf(page.getByRole('tab', { name, exact: true }))
      const text = await textEdges(page.getByRole('tab', { name, exact: true }))
      const remove = await boxOf(page.getByRole('button', { name: `Remove ${name}` }))
      const tab = await boxOf(tabOf(name))
      expect(text.left, name).toBeGreaterThanOrEqual(button.x)
      expect(text.right, name).toBeLessThanOrEqual(button.x + button.width)
      expect(remove.x, name).toBeGreaterThanOrEqual(text.right)
      expect(remove.x + remove.width, name).toBeLessThanOrEqual(tab.x + tab.width)
    }
  } finally {
    await app.close()
    base.cleanup()
  }
})

test('shows a background under the pointer, hides the lines next to it, and gives × a round background', async () => {
  const base = tempFolder('hecaton-tabs-')
  const names = ['memini', 'finansberegner', 'website', 'docs'] as const
  const { app, page } = await launchApp()
  try {
    for (const name of names) {
      const folder = join(base.path, name)
      createRepo(folder, {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
      await addProject(app, page, folder)
      await expect(page.getByRole('tab', { name, selected: true })).toBeVisible()
    }
    await page.getByRole('tab', { name: 'memini' }).click()
    await expect(page.getByRole('tab', { name: 'memini', selected: true })).toBeVisible()
    const tabOf = (name: string) =>
      page.locator('.project-tab').filter({ has: page.getByRole('tab', { name, exact: true }) })
    const separator = await computedColour(page, '--tab-separator')

    // memini is selected: no line next to it. finansberegner | website | docs
    // are not, so a line stands between each two of them.
    const lineBefore = async (name: string) => styleOf(tabOf(name), '::before')
    expect((await lineBefore('finansberegner')).content).toBe('none')
    for (const name of ['website', 'docs']) {
      const line = await lineBefore(name)
      expect(line.backgroundColor, name).toBe(separator)
      expect(line.visibility, name).toBe('visible')
    }

    // Under the pointer, website gets its faint, rounded background, and the
    // lines on both sides of it hide.
    await page.mouse.move(5, 300)
    await page.getByRole('tab', { name: 'website', exact: true }).hover()
    await expect
      .poll(async () => (await styleOf(tabOf('website'), '::after')).backgroundColor)
      .toBe(await computedColour(page, '--bg-tab-hover'))
    expect((await lineBefore('website')).visibility).toBe('hidden')
    expect((await lineBefore('docs')).visibility).toBe('hidden')
    // The others keep none.
    expect((await styleOf(tabOf('docs'), '::after')).backgroundColor).toBe(CLEAR)

    // × gets a small round background under the pointer, on the selected tab
    // and on one that is not.
    for (const name of ['memini', 'docs']) {
      const remove = page.getByRole('button', { name: `Remove ${name}` })
      await remove.hover()
      await expect
        .poll(async () => (await styleOf(remove)).backgroundColor, { message: name })
        .toBe(await computedColour(page, '--bg-tab-close-hover'))
      await expect(remove).toHaveCSS('border-top-left-radius', '50%')
      await expect(remove).toHaveCSS('color', await computedColour(page, '--text'))
    }

    // Removing a project still asks first.
    await page.getByRole('button', { name: 'Remove docs' }).click()
    const confirm = page.getByRole('dialog', { name: 'Remove project' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'docs' })).toBeVisible()
  } finally {
    await app.close()
    base.cleanup()
  }
})
