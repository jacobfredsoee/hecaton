import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FAKE_LOGIN_SHELL } from '../test/helpers/fakes'
import { GIT_REPO_VARIABLES } from '../test/helpers/git'
import { launchApp, PROJECT_ROOT, type LaunchedApp } from './launch'

// The version is worked out from git when the app is built (#142), by the same
// script: 1.0.<n> on main, with -dev for a build off main or a shallow checkout,
// as in CI. A branch shows main's version, so its major.minor can differ from
// the one in its own package.json until it is merged.
const builtVersion = execFileSync(process.execPath, [join(PROJECT_ROOT, 'scripts/version.mjs')], {
  encoding: 'utf8'
}).trim()

// `window.hecaton` typed loosely, so a test can also send requests the contract
// does not declare. Only a type: evaluate callbacks run inside the window.
interface LooseWindow {
  hecaton: {
    request(name: string, arg?: unknown): Promise<unknown>
    subscribe(name: string, handler: (payload: unknown) => void): () => void
  }
  received?: unknown[]
  unsubscribers?: (() => void)[]
}

let app: ElectronApplication
let page: Page
let userDataDir: string

test.beforeAll(async () => {
  ;({ app, page, userDataDir } = await launchApp())
})

test.afterAll(async () => {
  await app?.close()
})

test('opens a window titled Hecaton', async () => {
  await expect(page).toHaveTitle('Hecaton')
})

test('never shows its window or takes the keyboard when a test launches it (#66)', async () => {
  // Once the page has drawn, a normal window would have been shown by now.
  await expect(page.getByRole('button', { name: 'Add project' })).toBeVisible()
  await page.waitForTimeout(500)
  const state = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    return {
      visible: window?.isVisible(),
      focused: window?.isFocused(),
      anyFocused: BrowserWindow.getFocusedWindow() !== null
    }
  })
  expect(state).toEqual({ visible: false, focused: false, anyFocused: false })
  // So a key you press goes to the app in front, never to the app under test.
  if (process.platform === 'darwin') {
    const front = execFileSync('lsappinfo', ['front']).toString().trim()
    expect(execFileSync('lsappinfo', ['info', '-only', 'name', front]).toString()).not.toContain(
      'Electron'
    )
  }
})

test('shows no system notification and sets no Dock badge when a test launches it (#581)', async () => {
  // Nothing here calls `recordNotifications`: an app is quiet without it.
  const reached = await app.evaluate(async ({ app: electronApp, Notification }) => {
    const notification = new Notification({ title: 'Hecaton test', body: 'Not for your screen' })
    // Electron emits `show` once the system shows it, and `failed` when it could not.
    const handedOver = new Promise<boolean>((resolve) => {
      notification.on('show', () => resolve(true))
      notification.on('failed', () => resolve(true))
      setTimeout(() => resolve(false), 2000)
    })
    notification.show()
    electronApp.setBadgeCount(3)
    const badge = electronApp.getBadgeCount()
    electronApp.setBadgeCount(0)
    return { notification: await handedOver, badge }
  })
  expect(reached).toEqual({ notification: false, badge: 0 })
})

test('keeps the data folder it is given, not the one for runs from the source folder (#71)', async () => {
  const folder = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))
  expect(realpathSync(folder)).toBe(realpathSync(userDataDir))
  expect(folder).not.toContain('Hecaton Dev')
})

test('shows the Agents, Terminal and Issues panes under a tab bar', async () => {
  for (const name of ['Agents', 'Terminal', 'Issues']) {
    await expect(page.getByRole('region', { name })).toBeVisible()
  }
  await expect(page.getByRole('navigation', { name: 'Projects' })).toBeVisible()
})

test('runs the window with the security settings on', async () => {
  const preferences = await app.evaluate(({ BrowserWindow }) => {
    // getLastWebPreferences reports the settings in effect. Electron has it at
    // runtime but leaves it out of its type definitions.
    const contents = BrowserWindow.getAllWindows()[0]?.webContents as
      { getLastWebPreferences(): Electron.WebPreferences } | undefined
    const prefs = contents?.getLastWebPreferences()
    return {
      contextIsolation: prefs?.contextIsolation,
      nodeIntegration: prefs?.nodeIntegration,
      sandbox: prefs?.sandbox
    }
  })
  expect(preferences).toEqual({ contextIsolation: true, nodeIntegration: false, sandbox: true })

  const nodeInWindow = await page.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process']
  }))
  expect(nodeInWindow).toEqual({ require: 'undefined', process: 'undefined' })

  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(csp).toContain("default-src 'none'")
  expect(csp).toContain("script-src 'self';")
})

test('shows the app version, fetched from the main process over IPC', async () => {
  await expect(page.getByRole('contentinfo')).toHaveText(/^Hecaton \d+\.\d+\.\d+(-dev)?$/)
  await expect(page.getByRole('contentinfo')).toHaveText(`Hecaton ${builtVersion}`)
  const info = await page.evaluate(() =>
    (globalThis as unknown as LooseWindow).hecaton.request('app.getInfo')
  )
  expect(info).toEqual({
    ok: true,
    value: { name: 'Hecaton', version: builtVersion, development: true }
  })
})

test('exposes only request and subscribe to the window', async () => {
  const keys = await page.evaluate(() =>
    Object.keys((globalThis as unknown as LooseWindow).hecaton).sort()
  )
  expect(keys).toEqual(['request', 'subscribe'])
})

test('answers a bad request from the window with plain error data', async () => {
  const result = await page.evaluate(() =>
    (globalThis as unknown as LooseWindow).hecaton.request('no.such.request')
  )
  expect(result).toEqual({
    ok: false,
    error: { code: 'unknown-request', message: 'Unknown request: "no.such.request"' }
  })
})

test('delivers events to many subscribers without piling up listeners', async () => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('MaxListenersExceeded')) warnings.push(message.text())
  })

  // More subscriptions than Node's default listener limit of 10.
  await page.evaluate(() => {
    const w = globalThis as unknown as LooseWindow
    w.received = []
    w.unsubscribers = Array.from({ length: 12 }, (_, i) =>
      w.hecaton.subscribe('test.ping', (payload) => w.received?.push([i, payload]))
    )
  })

  const sendPing = (payload: number) =>
    app.evaluate(({ BrowserWindow }, value) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send('hecaton:event', {
        name: 'test.ping',
        payload: value
      })
    }, payload)
  const received = () =>
    page.evaluate(() => (globalThis as unknown as LooseWindow).received?.length ?? 0)

  await sendPing(1)
  await expect.poll(received).toBe(12)

  // Unsubscribing stops delivery to exactly that subscription.
  await page.evaluate(() => {
    const w = globalThis as unknown as LooseWindow
    w.received = []
    w.unsubscribers?.slice(0, 11).forEach((unsubscribe) => unsubscribe())
  })
  await sendPing(2)
  await expect.poll(received).toBe(1)
  expect(await page.evaluate(() => (globalThis as unknown as LooseWindow).received)).toEqual([
    [11, 2]
  ])

  expect(warnings).toEqual([])
})

test('reads its command environment from the fake login shell, never your own', async () => {
  test.skip(process.platform === 'win32', 'Windows has no login shell')
  const status = await page.evaluate(() =>
    (globalThis as unknown as LooseWindow).hecaton.request('app.getEnvironment')
  )
  expect(status).toEqual({ ok: true, value: { source: 'login-shell', shell: FAKE_LOGIN_SHELL } })
})

test('gets none of the variables that tell git where a repository is, in a run started by git (#508)', async () => {
  // `git bisect run`, `git rebase --exec` and hooks export GIT_DIR to what
  // they run. Each names a folder that is not there, so an app that got them
  // would find no repository, and never this one.
  for (const name of GIT_REPO_VARIABLES) process.env[name] = join(tmpdir(), 'hecaton-no-repo')
  let launched: LaunchedApp | undefined
  try {
    launched = await launchApp()
    const passed = await launched.app.evaluate(
      (_electron, names) => names.filter((name) => process.env[name] !== undefined),
      [...GIT_REPO_VARIABLES]
    )
    expect(passed).toEqual([])
  } finally {
    // As the run had them: its global setup drops them.
    for (const name of GIT_REPO_VARIABLES) delete process.env[name]
    await launched?.app.close()
  }
})
