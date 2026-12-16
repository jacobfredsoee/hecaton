import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KEEP_AWAKE_CUP_PAINT, KEEP_AWAKE_EMBLEMS } from '../src/shared/keep-awake'
import { createFakeScenario, isRunning } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { agentBar, boxOf, keepAwakeToggle, textEdges, textOverflow } from './pair-setup'

// #114: the keep-awake toggle at the right end of the agent bar. The fake
// caffeinate in test/fakes/bin/ stands in for the real one, so a test run never
// keeps the machine awake. CI runs on Linux, where the toggle is hidden, so
// these tests say it is available with HECATON_E2E_KEEP_AWAKE.

const AVAILABLE = { HECATON_E2E_KEEP_AWAKE: '1' }

// `window.hecaton`, as a type only: evaluate callbacks run inside the window.
interface HecatonWindow {
  hecaton: { request(name: string): Promise<unknown> }
}

// `window.getComputedStyle`, as a type only, for the same reason.
interface StyleWindow {
  getComputedStyle(element: unknown): { borderTopColor: string; color: string }
  document: {
    body: { append(node: unknown): void }
    createElement(tag: 'span'): { style: { color: string }; remove(): void }
  }
}

/**
 * Checks that the toggle is on or off by its pressed state and its name
 * together (#172): pressed and "Keeping awake", or not pressed and "Keep
 * awake", written under the cup as a screen reader says it.
 */
async function expectOn(page: Page, on: boolean): Promise<void> {
  const name = on ? 'Keeping awake' : 'Keep awake'
  const button = agentBar(page).getByRole('button', { name, exact: true, pressed: on })
  await expect(button).toBeVisible()
  await expect(button).toHaveAttribute('aria-pressed', String(on))
  await expect(button.getByText(name, { exact: true })).toBeVisible()
}

/**
 * The name under the cup is on one line, not cut, and its own text is at
 * least 8 px from the square's left and right edges (#165), on and off
 * (#172). The toggle is only ever shown on macOS, so its name has to fit in
 * macOS's font. CI shows it on Linux, in a wider font.
 */
async function expectNameFits(button: Locator, name: string): Promise<void> {
  const text = button.getByText(name, { exact: true })
  await expect(text).toBeVisible()
  if (process.platform !== 'darwin') return
  const square = await boxOf(button)
  expect(await textOverflow(text)).toBeLessThanOrEqual(0)
  const edges = await textEdges(text)
  expect(edges.left - square.x).toBeGreaterThanOrEqual(8)
  expect(square.x + square.width - edges.right).toBeGreaterThanOrEqual(8)
}

/** The colour of the toggle's outline, with the mouse away from it, so not as hovered. */
async function outline(page: Page): Promise<string> {
  await page.mouse.move(1, 1)
  return keepAwakeToggle(page).evaluate(
    (element) => (globalThis as unknown as StyleWindow).getComputedStyle(element).borderTopColor
  )
}

/** The colour a `--emblem-<paint>` variable gives, as the window writes a computed colour. */
async function paintColour(page: Page, paint: string): Promise<string> {
  return page.evaluate((variable) => {
    const window = globalThis as unknown as StyleWindow
    const probe = window.document.createElement('span')
    probe.style.color = `var(${variable})`
    window.document.body.append(probe)
    const colour = window.getComputedStyle(probe).color
    probe.remove()
    return colour
  }, `--emblem-${paint}`)
}

/** keep-awake.json as the app saved it. */
function saved(userDataDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'keep-awake.json'), 'utf8'))
  } catch {
    return 'no file'
  }
}

const TOOLTIP_ON = 'Keep this Mac awake: on\nClosing the lid still puts it to sleep.'
const TOOLTIP_OFF = 'Keep this Mac awake: off\nClosing the lid still puts it to sleep.'

test('turns caffeinate on and off, follows it when it ends, and is as it was left after a restart', async () => {
  // Four launches: CI runners are slow to start the app.
  test.setTimeout(120_000)
  const scenario = createFakeScenario()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: data.path, env: AVAILABLE })
    const { app, page, userDataDir } = first
    const button = keepAwakeToggle(page)
    const appPid = await app.evaluate(() => process.pid)
    const caffeinateFor = (pid: number) => ['-i', '-w', String(pid)]

    // Off by default, and enabled with no project: it is for the whole app.
    await expect(button).toBeEnabled()
    await expectOn(page, false)
    await expect(button).toHaveAttribute('title', TOOLTIP_OFF)
    // #154: off is a grey, empty cup with no steam. It is not dimmed, and its
    // name stays cream: it can be clicked, so it does not look disabled.
    const paths = button.locator('svg path')
    await expect(paths).toHaveCount(KEEP_AWAKE_EMBLEMS.off.charge.length)
    const grey = await paintColour(page, KEEP_AWAKE_CUP_PAINT.off)
    const gold = await paintColour(page, KEEP_AWAKE_CUP_PAINT.on)
    expect(grey).not.toBe(gold)
    await expect(paths.first()).toHaveCSS('fill', grey)
    await expect(button).toHaveCSS('opacity', '1')
    await expect(button).toHaveCSS('filter', 'none')
    await expect(button.getByText('Keep awake', { exact: true })).toHaveCSS(
      'color',
      await paintColour(page, 'cream')
    )
    const outlineOff = await outline(page)
    expect(scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toBe('no file')

    // #141, #154: drawn like Generalist. Both are squares of the same size,
    // their tops in line, with no arms, and it shows its name under its emblem.
    const generalist = await boxOf(
      page.getByRole('region', { name: 'Agent bar' }).getByRole('button', { name: 'Generalist' })
    )
    const own = await boxOf(button)
    expect(own.width).toBeCloseTo(own.height, 0)
    expect(generalist.width).toBeCloseTo(generalist.height, 0)
    expect(own.width).toBeCloseTo(generalist.width, 0)
    expect(own.height).toBeCloseTo(generalist.height, 0)
    expect(own.y).toBeCloseTo(generalist.y, 0)
    await expect(button.locator('svg line, svg circle')).toHaveCount(0)
    await expect(button).toHaveAccessibleName('Keep awake')
    // #165: room inside the square, as in Generalist's: the drawing is at
    // least 8 px below its top.
    expect((await boxOf(button.locator('svg'))).y - own.y).toBeGreaterThanOrEqual(8)
    await expectNameFits(button, 'Keep awake')

    // On: caffeinate runs, ending with the app, and the toggle is kept on. Its
    // name says so (#172), and fits as "Keep awake" does, in the same square.
    await button.click()
    await expectOn(page, true)
    await expect(button).toHaveAttribute('title', TOOLTIP_ON)
    await expect(button).toHaveAccessibleName('Keeping awake')
    expect(await boxOf(button)).toEqual(own)
    await expectNameFits(button, 'Keeping awake')
    // On is a gold, full cup with steam: a different shape, not only a
    // colour. It has its own outline too, without hovering.
    expect(KEEP_AWAKE_EMBLEMS.on.charge.length).toBeGreaterThan(
      KEEP_AWAKE_EMBLEMS.off.charge.length
    )
    await expect(paths).toHaveCount(KEEP_AWAKE_EMBLEMS.on.charge.length)
    await expect(paths.first()).toHaveCSS('fill', gold)
    // #154: the steam, drawn last, has room above it: it does not touch the top of the tile.
    const steam = await boxOf(paths.last())
    expect(steam.y - own.y).toBeGreaterThanOrEqual(6)
    expect(await outline(page)).not.toBe(outlineOff)
    // The fake lists itself once its script runs, a moment after it started.
    await expect.poll(() => scenario.caffeinates()).toMatchObject([{ args: caffeinateFor(appPid) }])
    expect(saved(userDataDir)).toEqual({ version: 1, on: true })

    // Off: it is stopped, and the name is "Keep awake" again.
    await button.click()
    await expectOn(page, false)
    await expect.poll(() => scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toEqual({ version: 1, on: false })

    // When caffeinate ends by itself, the toggle turns off and says why: the
    // name goes back to "Keep awake", with the grey, empty cup (#172).
    await button.click()
    await expectOn(page, true)
    await expect.poll(() => scenario.caffeinates()).toHaveLength(1)
    const [running] = scenario.caffeinates()
    process.kill(running?.pid ?? -1, 'SIGTERM')
    await expectOn(page, false)
    await expect(paths).toHaveCount(KEEP_AWAKE_EMBLEMS.off.charge.length)
    await expect(paths.first()).toHaveCSS('fill', grey)
    await expect(button).toHaveAttribute(
      'title',
      `${TOOLTIP_OFF}\nTurned off: caffeinate was ended by SIGTERM.`
    )
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, on: false })

    // On again, then quit: a normal quit ends caffeinate, and keeps the toggle on.
    await button.click()
    await expectOn(page, true)
    await expect(button).toHaveAttribute('title', TOOLTIP_ON)
    await expect.poll(() => scenario.caffeinates()).toHaveLength(1)
    await app.close()
    await expect.poll(() => scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toEqual({ version: 1, on: true })

    // After a restart it is on, says "Keeping awake", and caffeinate runs
    // again, for the new app.
    const second = await launchApp({ scenario, userDataDir, env: AVAILABLE })
    const secondPid = await second.app.evaluate(() => process.pid)
    await expectOn(second.page, true)
    await expect
      .poll(() => scenario.caffeinates())
      .toMatchObject([{ args: caffeinateFor(secondPid) }])

    // Killed outright, the app cannot stop it: `-w` ends it with the app.
    second.app.process().kill('SIGKILL')
    await expect.poll(() => isRunning(secondPid)).toBe(false)
    await expect.poll(() => scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toEqual({ version: 1, on: true })

    // Turned off, it stays off after a restart.
    const third = await launchApp({ scenario, userDataDir, env: AVAILABLE })
    await expectOn(third.page, true)
    await keepAwakeToggle(third.page).click()
    await expectOn(third.page, false)
    await third.app.close()
    expect(saved(userDataDir)).toEqual({ version: 1, on: false })
    const fourth = await launchApp({ scenario, userDataDir, env: AVAILABLE })
    await expectOn(fourth.page, false)
    expect(scenario.caffeinates()).toEqual([])
    await fourth.app.close()
  } finally {
    scenario.cleanup()
    data.cleanup()
  }
})

test('is hidden where the computer cannot be kept awake', async () => {
  const scenario = createFakeScenario()
  try {
    const { app, page } = await launchApp({ scenario, env: { HECATON_E2E_KEEP_AWAKE: '0' } })
    const bar = page.getByRole('region', { name: 'Agent bar' })
    await expect(bar.getByRole('button', { name: 'Generalist' })).toBeVisible()
    // Let the window hear from the main process before checking that it is not there.
    await expect
      .poll(() =>
        page.evaluate(() =>
          (globalThis as unknown as HecatonWindow).hecaton.request('keepAwake.get')
        )
      )
      .toEqual({
        ok: true,
        value: { supported: false, on: false, problem: null }
      })
    await expect(keepAwakeToggle(page)).toHaveCount(0)
    expect(scenario.caffeinates()).toEqual([])
    await app.close()
  } finally {
    scenario.cleanup()
  }
})
