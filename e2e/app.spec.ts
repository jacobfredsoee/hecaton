import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Launch the project folder, as `npm run dev` does, so Electron reads package.json
// (name, version, and `main`, which points at the built app in out/).
const projectRoot = join(__dirname, '..')
const { version } = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8')) as {
  version: string
}

// `window.hecaton` typed loosely, so a test can also send requests the contract
// does not declare. Only a type: evaluate callbacks run inside the window.
interface LooseWindow {
  hecaton: { request(name: string, arg?: unknown): Promise<unknown> }
}

let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  app = await electron.launch({ args: [projectRoot] })
  page = await app.firstWindow()
})

test.afterAll(async () => {
  await app?.close()
})

test('opens a window titled Hecaton', async () => {
  await expect(page).toHaveTitle('Hecaton')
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
  expect(csp).not.toContain('unsafe-inline')
})

test('shows the app version, fetched from the main process over IPC', async () => {
  await expect(page.getByRole('contentinfo')).toHaveText(`Hecaton ${version}`)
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
