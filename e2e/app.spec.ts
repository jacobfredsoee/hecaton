import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { join } from 'node:path'

const mainEntry = join(__dirname, '..', 'out', 'main', 'index.js')

let app: ElectronApplication
let window: Page

test.beforeAll(async () => {
  app = await electron.launch({ args: [mainEntry] })
  window = await app.firstWindow()
})

test.afterAll(async () => {
  await app?.close()
})

test('opens a window titled Hecaton', async () => {
  await expect(window).toHaveTitle('Hecaton')
})

test('shows the Agents, Terminal and Issues panes under a tab bar', async () => {
  for (const name of ['Agents', 'Terminal', 'Issues']) {
    await expect(window.getByRole('region', { name })).toBeVisible()
  }
  await expect(window.getByRole('navigation', { name: 'Projects' })).toBeVisible()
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

  const nodeInWindow = await window.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process']
  }))
  expect(nodeInWindow).toEqual({ require: 'undefined', process: 'undefined' })

  const csp = await window
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(csp).toContain("default-src 'none'")
  expect(csp).not.toContain('unsafe-inline')
})
