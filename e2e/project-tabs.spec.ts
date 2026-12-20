// #182: the project tabs are folder tabs, as Chrome's are. The selected one
// has the agent bar's background and opens into it with no line between them;
// the others sit flat on a strip of their own, with a thin line between two of
// them and a faint background under the pointer.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { HecatonApi } from '../src/shared/ipc'
import { createRepo, tempFolder } from '../test/helpers/git'
import { chooseInMenu, computedColour, variable } from './colours'
import { launchApp } from './launch'
import { addProject, agentBar, boxOf, textEdges } from './pair-setup'

const NAMES = ['memini', 'finansberegner', 'website'] as const

// The window's `getComputedStyle`, as a type only: evaluate callbacks run inside the window.
interface StyleWindow {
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
    opacity: string
  }
}

type Look = ReturnType<StyleWindow['getComputedStyle']>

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
      boxShadow: style.boxShadow,
      opacity: style.opacity
    }
  }, pseudo)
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

type Box = Awaited<ReturnType<typeof boxOf>>

/** Whether a box lies wholly inside another from left to right, give or take half a pixel. */
function within(box: Box, room: Box): boolean {
  return box.x >= room.x - 0.5 && box.x + box.width <= room.x + room.width + 0.5
}

/** The window's width, as the page lays it out. */
function windowWidth(page: Page): Promise<number> {
  return page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth)
}

test('scrolls the tabs sideways as VS Code does, with +, the usage bars and Settings in view (#485)', async () => {
  test.setTimeout(120_000)
  const base = tempFolder('hecaton-tabs-')
  // Figures from an earlier session, so both usage bars show at once.
  const data = tempFolder('hecaton-e2e-')
  const now = Math.floor(Date.now() / 1000)
  mkdirSync(join(data.path, 'usage'))
  writeFileSync(
    join(data.path, 'usage', 'earlier.json'),
    JSON.stringify({
      capturedAt: Date.now(),
      fiveHour: { usedPercentage: 42, resetsAt: now + 2 * 60 * 60 },
      sevenDay: { usedPercentage: 18, resetsAt: now + 3 * 24 * 60 * 60 }
    })
  )
  const { app, page } = await launchApp({ userDataDir: data.path })
  try {
    // The smallest window the app allows: the strip's right end fits there too.
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      const [width = 900, height = 600] = window?.getMinimumSize() ?? []
      window?.setSize(width, height)
    })
    const row = page.getByRole('tablist', { name: 'Projects' })
    const tab = (name: string) => row.getByRole('tab', { name, exact: true })
    const tabOf = (name: string) =>
      row.locator('.project-tab').filter({ has: page.getByRole('tab', { name, exact: true }) })
    const add = page.getByRole('button', { name: 'Add project' })
    const scrollbar = page.locator('.project-tabs-scrollbar')
    const overflow = () => row.evaluate((element) => element.scrollWidth - element.clientWidth)
    const scrolled = () => row.evaluate((element) => element.scrollLeft)
    const scrollTo = (left: number) =>
      row.evaluate((element, to) => {
        element.scrollLeft = to
      }, left)

    const names: string[] = []
    const addOne = async (): Promise<void> => {
      const name = `project-with-a-long-name-${names.length + 1}`
      const folder = join(base.path, name)
      createRepo(folder, {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
      await addProject(app, page, folder)
      names.push(name)
    }
    await addOne()
    const first = names[0] as string
    // While the tabs fit, + comes right after the last one.
    const only = await boxOf(tabOf(first))
    const plus = await boxOf(add)
    expect(plus.x).toBeGreaterThan(only.x + only.width)
    expect(plus.x - (only.x + only.width)).toBeLessThan(16)

    // Projects until the tabs do not fit, however wide the window is, and one
    // more: then the row overflows by more than a tab.
    while ((await overflow()) <= 0 && names.length < 12) await addOne()
    expect(await overflow(), 'the tabs overflow their row').toBeGreaterThan(0)
    await addOne()
    const last = names.at(-1) as string
    const view = await boxOf(row)

    // +, both usage bars and Settings come after the row, in that order, and
    // lie wholly inside the window. + stays right after the row's visible part.
    const rightEnd = [
      add,
      page.getByRole('meter', { name: /^Current session/ }),
      page.getByRole('meter', { name: /^This week/ }),
      page.getByRole('button', { name: 'Settings', exact: true })
    ]
    for (const mode of ['light', 'dark'] as const) {
      await chooseInMenu(app, mode)
      await expect
        .poll(() => variable(page, '--bg'), { message: mode })
        .toBe(mode === 'light' ? '#ffffff' : '#16181d')
      let left = view.x + view.width
      for (const part of rightEnd) {
        const box = await boxOf(part)
        expect(box.x, mode).toBeGreaterThanOrEqual(left)
        left = box.x + box.width
      }
      expect(left, mode).toBeLessThanOrEqual(await windowWidth(page))
      expect((await boxOf(add)).x - (view.x + view.width), mode).toBeLessThan(8)
      // The project just added is selected, at the end of the row, and in view.
      await expect(tab(last)).toHaveAttribute('aria-selected', 'true')
      expect(within(await boxOf(tabOf(last)), view), mode).toBe(true)
      // The scrollbar's thumb is drawn in a line colour of the strip.
      expect((await styleOf(scrollbar)).backgroundColor, mode).toBe(
        await computedColour(page, '--tab-separator')
      )
    }

    // A mouse wheel turned down over the tabs scrolls them to the right, and up
    // back again. A trackpad's sideways swipe scrolls them too. Nothing else in
    // the window scrolls.
    await scrollTo(0)
    await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
    await page.mouse.wheel(0, 120)
    await expect.poll(scrolled).toBeGreaterThan(0)
    await page.mouse.wheel(0, -120)
    await expect.poll(scrolled).toBe(0)
    await page.mouse.wheel(80, 0)
    await expect.poll(scrolled).toBeGreaterThan(0)
    expect(
      await page.evaluate(() => {
        const window = globalThis as unknown as { scrollX: number; scrollY: number }
        return [window.scrollX, window.scrollY]
      })
    ).toEqual([0, 0])

    // The thin scrollbar shows while the pointer is over the tabs, and hides
    // when it leaves. It is drawn above the tabs, so nothing moves, and the
    // selected tab still opens into the agent bar.
    const opacity = async () => (await styleOf(scrollbar)).opacity
    await page.mouse.move(view.x + view.width / 2, 300)
    await expect.poll(opacity).toBe('0')
    const still = await Promise.all(names.map((name) => boxOf(tabOf(name))))
    await page.mouse.move(view.x + 40, view.y + view.height - 6)
    await expect.poll(opacity).toBe('1')
    expect(await Promise.all(names.map((name) => boxOf(tabOf(name))))).toEqual(still)
    const bar = await boxOf(scrollbar)
    expect(bar.height).toBeLessThanOrEqual(4)
    expect(bar.y + bar.height).toBeLessThanOrEqual((await boxOf(tabOf(last))).y)
    expect(within(bar, view)).toBe(true)
    // Its thumb is as far along as the row is scrolled.
    await scrollTo(0)
    await expect.poll(async () => Math.round((await boxOf(scrollbar)).x - view.x)).toBe(0)
    await scrollTo(1e6)
    await expect
      .poll(async () => {
        const thumb = await boxOf(scrollbar)
        return Math.round(view.x + view.width - (thumb.x + thumb.width))
      })
      .toBe(0)
    await page.mouse.move(view.x + view.width / 2, 300)
    await expect.poll(opacity).toBe('0')

    // Selected from elsewhere, as a click on a notification selects its
    // project: its tab comes into view.
    await scrollTo(1e6)
    await expect.poll(async () => within(await boxOf(tabOf(first)), view)).toBe(false)
    await page.evaluate(
      (id) =>
        (globalThis as unknown as { hecaton: HecatonApi }).hecaton.request('projects.select', {
          id
        }),
      first
    )
    await expect(tab(first)).toHaveAttribute('aria-selected', 'true')
    await expect.poll(async () => within(await boxOf(tabOf(first)), view)).toBe(true)

    // A click on a tab half hidden at the row's right end brings all of it into
    // view, and no further: it ends where the row's room for its curve begins.
    // So does a click on the selected tab, when it is half hidden.
    await scrollTo(0)
    await expect.poll(scrolled).toBe(0)
    let crossing: string | undefined
    for (const name of names) {
      const box = await boxOf(tabOf(name))
      if (box.x + box.width > view.x + view.width) {
        crossing = name
        break
      }
    }
    // The first tab is selected and in view, so this one is not selected.
    const partly = crossing as string
    for (const selected of ['false', 'true']) {
      await expect(tab(partly)).toHaveAttribute('aria-selected', selected)
      const home = await boxOf(tabOf(partly))
      await scrollTo((await scrolled()) + home.x + home.width / 2 - (view.x + view.width))
      await expect.poll(async () => within(await boxOf(tabOf(partly)), view)).toBe(false)
      const button = await boxOf(tab(partly))
      expect(button.x + 10).toBeLessThan(view.x + view.width)
      await page.mouse.click(button.x + 10, button.y + button.height / 2)
      await expect(tab(partly)).toHaveAttribute('aria-selected', 'true')
      await expect
        .poll(async () => within(await boxOf(tabOf(partly)), view), { message: selected })
        .toBe(true)
      const revealed = await boxOf(tabOf(partly))
      const room = view.x + view.width - (revealed.x + revealed.width)
      expect(Math.abs(room - 8), selected).toBeLessThanOrEqual(1)
    }

    // The first tab, selected and moved from the keyboard one place at a time
    // to the end, stays in view.
    await tab(first).click()
    await expect(tab(first)).toHaveAttribute('aria-selected', 'true')
    await expect(tab(first)).toBeFocused()
    for (let place = 1; place < names.length; place++) {
      await page.keyboard.press('Alt+Shift+ArrowRight')
      await expect(row.getByRole('tab').nth(place)).toHaveText(first)
      await expect
        .poll(async () => within(await boxOf(tabOf(first)), view), { message: `place ${place}` })
        .toBe(true)
    }

    // Scrolled to the end, a drag still lands where it is let go: the last
    // tab, drawn over the one before it, takes its place.
    await scrollTo(1e6)
    const order = [...names.slice(1), first]
    const before = order.at(-2) as string
    const from = await boxOf(tabOf(first))
    const onto = await boxOf(tabOf(before))
    const x = from.x + from.width / 2
    const y = from.y + from.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - (from.x - onto.x), y, { steps: 12 })
    await page.mouse.up()
    await expect(row.getByRole('tab')).toHaveText([...order.slice(0, -2), first, before])
  } finally {
    await app.close()
    base.cleanup()
    data.cleanup()
  }
})
