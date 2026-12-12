import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KEEP_AWAKE_EMBLEMS } from '../src/shared/keep-awake'
import { createFakeScenario, isRunning } from '../test/helpers/fakes'
import { launchApp } from './launch'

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
  getComputedStyle(element: unknown): { borderTopColor: string }
}

function toggle(page: Page) {
  return page.getByRole('region', { name: 'Agent bar' }).getByRole('button', { name: 'Keep awake' })
}

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

/** The colour of the toggle's outline, with the mouse away from it, so not as hovered. */
async function outline(page: Page): Promise<string> {
  await page.mouse.move(1, 1)
  return toggle(page).evaluate(
    (element) => (globalThis as unknown as StyleWindow).getComputedStyle(element).borderTopColor
  )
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
  try {
    const first = await launchApp({ scenario, env: AVAILABLE })
    const { app, page, userDataDir } = first
    const button = toggle(page)
    const appPid = await app.evaluate(() => process.pid)
    const caffeinateFor = (pid: number) => ['-i', '-w', String(pid)]

    // Off by default, and enabled with no project: it is for the whole app.
    await expect(button).toBeEnabled()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button).toHaveAttribute('title', TOOLTIP_OFF)
    // Off is an empty cup with no steam.
    await expect(button.locator('svg path')).toHaveCount(KEEP_AWAKE_EMBLEMS.off.charge.length)
    const outlineOff = await outline(page)
    expect(scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toBe('no file')

    // #141: drawn like the general-purpose icon. It is as wide and as tall,
    // its top is in line with it, and it shows its name under its emblem.
    const chat = await boxOf(
      page.getByRole('region', { name: 'Agent bar' }).getByRole('button', { name: 'New chat' })
    )
    const own = await boxOf(button)
    expect(own.width).toBeCloseTo(chat.width, 0)
    expect(own.height).toBeCloseTo(chat.height, 0)
    expect(own.y).toBeCloseTo(chat.y, 0)
    await expect(button).toHaveAccessibleName('Keep awake')
    await expect(button.getByText('Keep awake', { exact: true })).toBeVisible()

    // On: caffeinate runs, ending with the app, and the toggle is kept on.
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toHaveAttribute('title', TOOLTIP_ON)
    // On is a full cup with steam: a different shape, not only a colour. It
    // has its own outline too, without hovering, and keeps its name.
    expect(KEEP_AWAKE_EMBLEMS.on.charge.length).toBeGreaterThan(
      KEEP_AWAKE_EMBLEMS.off.charge.length
    )
    await expect(button.locator('svg path')).toHaveCount(KEEP_AWAKE_EMBLEMS.on.charge.length)
    expect(await outline(page)).not.toBe(outlineOff)
    await expect(button).toHaveAccessibleName('Keep awake')
    // The fake lists itself once its script runs, a moment after it started.
    await expect.poll(() => scenario.caffeinates()).toMatchObject([{ args: caffeinateFor(appPid) }])
    expect(saved(userDataDir)).toEqual({ version: 1, on: true })

    // Off: it is stopped.
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toEqual({ version: 1, on: false })

    // When caffeinate ends by itself, the toggle turns off and says why.
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => scenario.caffeinates()).toHaveLength(1)
    const [running] = scenario.caffeinates()
    process.kill(running?.pid ?? -1, 'SIGTERM')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button).toHaveAttribute(
      'title',
      `${TOOLTIP_OFF}\nTurned off: caffeinate was ended by SIGTERM.`
    )
    await expect.poll(() => saved(userDataDir)).toEqual({ version: 1, on: false })

    // On again, then quit: a normal quit ends caffeinate, and keeps the toggle on.
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toHaveAttribute('title', TOOLTIP_ON)
    await expect.poll(() => scenario.caffeinates()).toHaveLength(1)
    await app.close()
    await expect.poll(() => scenario.caffeinates()).toEqual([])
    expect(saved(userDataDir)).toEqual({ version: 1, on: true })

    // After a restart it is on, and caffeinate runs again, for the new app.
    const second = await launchApp({ scenario, userDataDir, env: AVAILABLE })
    const secondPid = await second.app.evaluate(() => process.pid)
    await expect(toggle(second.page)).toHaveAttribute('aria-pressed', 'true')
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
    await expect(toggle(third.page)).toHaveAttribute('aria-pressed', 'true')
    await toggle(third.page).click()
    await expect(toggle(third.page)).toHaveAttribute('aria-pressed', 'false')
    await third.app.close()
    expect(saved(userDataDir)).toEqual({ version: 1, on: false })
    const fourth = await launchApp({ scenario, userDataDir, env: AVAILABLE })
    await expect(toggle(fourth.page)).toHaveAttribute('aria-pressed', 'false')
    expect(scenario.caffeinates()).toEqual([])
    await fourth.app.close()
  } finally {
    scenario.cleanup()
  }
})

test('is hidden where the computer cannot be kept awake', async () => {
  const scenario = createFakeScenario()
  try {
    const { app, page } = await launchApp({ scenario, env: { HECATON_E2E_KEEP_AWAKE: '0' } })
    const bar = page.getByRole('region', { name: 'Agent bar' })
    await expect(bar.getByRole('button', { name: 'New chat' })).toBeVisible()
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
    await expect(toggle(page)).toHaveCount(0)
    expect(scenario.caffeinates()).toEqual([])
    await app.close()
  } finally {
    scenario.cleanup()
  }
})
