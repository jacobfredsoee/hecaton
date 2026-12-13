import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp } from './launch'
import { agentBar } from './pair-setup'

// #163: the Light, System, Dark switch under Keep awake. It and View >
// Appearance are one choice, kept by the main process in appearance.json.
// CI runs on Linux, where Keep awake is hidden, so these tests say whether it
// is available with HECATON_E2E_KEEP_AWAKE.

const CHOICES = ['system', 'light', 'dark'] as const
type Choice = (typeof CHOICES)[number]

const DARK_BG = '#16181d'
const LIGHT_BG = '#ffffff'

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

function switchOf(page: Page): Locator {
  return agentBar(page).getByRole('slider', { name: 'Appearance' })
}

function keepAwakeOf(page: Page): Locator {
  return agentBar(page).getByRole('button', { name: 'Keep awake' })
}

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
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

/** Clicks a choice in View > Appearance, as the menu does. */
async function chooseInMenu(app: ElectronApplication, choice: Choice): Promise<void> {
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

/** The window's `--bg` for System: what the computer the test runs on is set to. */
async function systemBg(app: ElectronApplication): Promise<string> {
  const dark = await app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors)
  return dark ? DARK_BG : LIGHT_BG
}

/** appearance.json as the app saved it. */
function saved(userDataDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'appearance.json'), 'utf8'))
  } catch {
    return 'no file'
  }
}

/** Clicks the middle of the left, middle or right third of the track. */
async function clickThird(slider: Locator, third: 0 | 1 | 2): Promise<void> {
  const { width, height } = await boxOf(slider)
  await slider.click({ position: { x: (width * (2 * third + 1)) / 6, y: height / 2 } })
}

/** Where the knob's centre is on the track: 0 at its left edge, 1 at its right. */
async function knobAt(slider: Locator): Promise<number> {
  const track = await boxOf(slider)
  const knob = await boxOf(slider.locator('.appearance-knob'))
  return (knob.x + knob.width / 2 - track.x) / track.width
}

const LABELS: Record<Choice, string> = { light: 'Light', system: 'System', dark: 'Dark' }
const POSITION: Record<Choice, number> = { light: 0, system: 1, dark: 2 }
/** The icon at each place on the track: a sun, a computer (#171) and a moon. */
const ICON: Record<Choice, string> = {
  light: '.appearance-sun',
  system: '.appearance-system',
  dark: '.appearance-moon'
}

/** The horizontal centre of a box. */
function centreX(box: { x: number; width: number }): number {
  return box.x + box.width / 2
}

/** The vertical centre of a box. */
function centreY(box: { y: number; height: number }): number {
  return box.y + box.height / 2
}

/**
 * Checks that the knob sits on `choice`'s icon, filled as in every place, and
 * that this icon is drawn on it in `--bg` while the other two are drawn on
 * the track in `--text-muted`.
 */
async function expectKnobOn(page: Page, slider: Locator, choice: Choice): Promise<void> {
  // The knob slides to its place: on the sun, the computer or the moon.
  const at = { light: 0.12, system: 0.5, dark: 0.88 }[choice]
  await expect.poll(() => knobAt(slider)).toBeCloseTo(at, 1)
  const knob = slider.locator('.appearance-knob')
  const under = slider.locator(ICON[choice])
  await expect
    .poll(async () => centreX(await boxOf(knob)) - centreX(await boxOf(under)))
    .toBeCloseTo(0, 0)
  // Filled in --text in all three places: the computer says the middle is
  // System, so the knob need not (#171).
  await expect(knob).toHaveCSS('background-image', 'none')
  await expect(knob).toHaveCSS('background-color', await computedColour(page, '--text'))
  const onKnob = await computedColour(page, '--bg')
  const onTrack = await computedColour(page, '--text-muted')
  for (const place of CHOICES) {
    await expect(slider.locator(ICON[place]), place).toHaveCSS(
      'color',
      place === choice ? onKnob : onTrack
    )
  }
}

/**
 * Checks that the switch, the window, the menu and appearance.json all show
 * `choice`. `bg` is the window's `--bg` for it.
 */
async function expectChosen(
  app: ElectronApplication,
  page: Page,
  userDataDir: string,
  choice: Choice,
  bg: string
): Promise<void> {
  const slider = switchOf(page)
  await expect(slider).toHaveAttribute('aria-valuetext', LABELS[choice])
  await expect(slider).toHaveAttribute('aria-valuenow', String(POSITION[choice]))
  await expect(slider).toHaveAttribute('title', new RegExp(`^Appearance: ${LABELS[choice]}`))
  await expect.poll(() => variable(page, '--bg')).toBe(bg)
  expect(await menuState(app)).toEqual({ checked: [choice], themeSource: choice })
  await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, appearance: choice })
  await expectKnobOn(page, slider, choice)
}

test('sits under Keep awake, moves with a click on each third, agrees with View > Appearance, and is kept after a restart', async () => {
  // Two launches: CI runners are slow to start the app.
  test.setTimeout(90_000)
  const first = await launchApp({ env: { HECATON_E2E_KEEP_AWAKE: '1' } })
  const { app, page, userDataDir } = first
  try {
    const bar = agentBar(page)
    const slider = switchOf(page)

    // System by default, and nothing is saved until you choose.
    await expect(slider).toHaveAttribute('aria-valuetext', 'System')
    await expect(slider).toHaveAttribute('aria-valuemin', '0')
    await expect(slider).toHaveAttribute('aria-valuemax', '2')
    await expect(slider).toHaveAttribute(
      'title',
      'Appearance: System\nLight or dark, as the system is set.'
    )
    expect(await menuState(app)).toEqual({ checked: ['system'], themeSource: 'system' })
    expect(saved(userDataDir)).toBe('no file')

    // Under Keep awake, as wide as its square, where Generalist's Model row
    // is: 8 px below the square, and as tall as the Model field.
    const square = await boxOf(keepAwakeOf(page))
    const own = await boxOf(slider)
    const model = await boxOf(bar.getByLabel('Model'))
    const effort = await boxOf(bar.getByLabel('Effort'))
    expect(own.width).toBeCloseTo(square.width, 0)
    expect(own.x).toBeCloseTo(square.x, 0)
    expect(own.y - (square.y + square.height)).toBeCloseTo(8, 0)
    expect(own.y).toBeCloseTo(model.y, 0)
    expect(own.height).toBeCloseTo(model.height, 0)
    expect(own.height).toBeCloseTo(18, 0)
    // The bar is no taller than before: Generalist's column, with Effort
    // under Model, still sets its height, with 8 px of padding and its line.
    const barBox = await boxOf(bar)
    expect(own.y + own.height).toBeLessThan(effort.y + effort.height)
    expect(barBox.y + barBox.height - (effort.y + effort.height)).toBeCloseTo(9, 0)

    // Three icons, left to right: a sun, a computer and a moon (#171). The
    // computer is exactly in the middle of the track, as the sun and moon are
    // at its ends: as far from each, as big, and level with them.
    const icons = slider.locator('.appearance-icon')
    await expect(icons).toHaveCount(3)
    for (const [index, choice] of (['light', 'system', 'dark'] as const).entries()) {
      await expect(icons.nth(index)).toHaveClass(new RegExp(ICON[choice].slice(1)))
      await expect(icons.nth(index)).toHaveAttribute('aria-hidden', 'true')
    }
    const sun = await boxOf(slider.locator(ICON.light))
    const computer = await boxOf(slider.locator(ICON.system))
    const moon = await boxOf(slider.locator(ICON.dark))
    expect(centreX(computer)).toBeCloseTo(centreX(own), 0)
    expect(centreY(computer)).toBeCloseTo(centreY(own), 0)
    expect(sun.x + sun.width).toBeLessThan(computer.x)
    expect(computer.x + computer.width).toBeLessThan(moon.x)
    expect(centreX(computer) - centreX(sun)).toBeCloseTo(centreX(moon) - centreX(computer), 0)
    for (const end of [sun, moon]) {
      expect(computer.width).toBeCloseTo(end.width, 0)
      expect(computer.height).toBeCloseTo(end.height, 0)
      expect(centreY(computer)).toBeCloseTo(centreY(end), 0)
    }

    // System by default: the knob sits under the computer, which shows on it.
    await expectKnobOn(page, slider, 'system')

    // Right: Dark, at once, and the menu checks Dark.
    await clickThird(slider, 2)
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)

    // Left: Light.
    await clickThird(slider, 0)
    await expectChosen(app, page, userDataDir, 'light', LIGHT_BG)

    // The middle: System, which follows the computer again.
    await clickThird(slider, 1)
    await expectChosen(app, page, userDataDir, 'system', await systemBg(app))

    // A choice in View > Appearance moves the switch, at once.
    await chooseInMenu(app, 'dark')
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)
    await chooseInMenu(app, 'light')
    await expectChosen(app, page, userDataDir, 'light', LIGHT_BG)
    await chooseInMenu(app, 'system')
    await expectChosen(app, page, userDataDir, 'system', await systemBg(app))

    // The last choice, made with the switch, is what a restart finds.
    await clickThird(slider, 2)
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)
  } finally {
    await app.close()
  }

  const second = await launchApp({ userDataDir, env: { HECATON_E2E_KEEP_AWAKE: '1' } })
  try {
    await expectChosen(second.app, second.page, userDataDir, 'dark', DARK_BG)
    // And the switch still works after the restart.
    await clickThird(switchOf(second.page), 0)
    await expectChosen(second.app, second.page, userDataDir, 'light', LIGHT_BG)
  } finally {
    await second.app.close()
  }
})

test('moves with the arrow keys, Home and End, shows the focus, and slides unless motion is reduced', async () => {
  const { app, page, userDataDir } = await launchApp({ env: { HECATON_E2E_KEEP_AWAKE: '1' } })
  try {
    const slider = switchOf(page)
    await expect(slider).toHaveAttribute('aria-valuetext', 'System')
    await expect(slider).toHaveAccessibleName('Appearance')

    // It takes the keyboard focus, and shows it with the window's focus ring.
    await slider.focus()
    await expect(slider).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expectChosen(app, page, userDataDir, 'light', LIGHT_BG)
    await expect(slider).toHaveCSS('outline-style', 'solid')
    await expect(slider).toHaveCSS('outline-color', await computedColour(page, '--accent'))
    // At the left end Left stays on Light.
    await page.keyboard.press('ArrowLeft')
    await expect(slider).toHaveAttribute('aria-valuetext', 'Light')

    await page.keyboard.press('ArrowRight')
    await expectChosen(app, page, userDataDir, 'system', await systemBg(app))
    await page.keyboard.press('ArrowRight')
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)
    // At the right end Right stays on Dark.
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuetext', 'Dark')

    await page.keyboard.press('Home')
    await expectChosen(app, page, userDataDir, 'light', LIGHT_BG)
    await page.keyboard.press('End')
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)
    await expect(slider).toBeFocused()

    // The knob slides quickly, or jumps with reduced motion.
    const knob = slider.locator('.appearance-knob')
    await expect(knob).toHaveCSS('transition-duration', '0.12s')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(knob).toHaveCSS('transition-duration', '0s')
  } finally {
    await app.close()
  }
})

test('is in the same place where Keep awake is hidden', async () => {
  const { app, page, userDataDir } = await launchApp({ env: { HECATON_E2E_KEEP_AWAKE: '0' } })
  try {
    const bar = agentBar(page)
    const slider = switchOf(page)
    await expect(slider).toBeVisible()
    await expect(keepAwakeOf(page)).toHaveCount(0)

    // Where the Model row is, as wide as the square would be, at the bar's right end.
    const own = await boxOf(slider)
    const model = await boxOf(bar.getByLabel('Model'))
    const generalist = await boxOf(bar.getByRole('button', { name: 'Generalist' }))
    const barBox = await boxOf(bar)
    expect(own.y).toBeCloseTo(model.y, 0)
    expect(own.y - (generalist.y + generalist.height)).toBeCloseTo(8, 0)
    expect(own.width).toBeCloseTo(generalist.width, 0)
    expect(barBox.x + barBox.width - (own.x + own.width)).toBeCloseTo(12, 0)

    // And it works there too.
    await clickThird(slider, 2)
    await expectChosen(app, page, userDataDir, 'dark', DARK_BG)
  } finally {
    await app.close()
  }
})
