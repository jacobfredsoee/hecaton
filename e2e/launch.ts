// Launches the app for end-to-end tests. Every e2e test starts the app through
// here, so none of them runs your real login shell.

import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { join } from 'node:path'
import { FAKE_LOGIN_SHELL } from '../test/helpers/fakes'

// The project folder, as `npm run dev` launches it, so Electron reads
// package.json (name, version, and `main`, which points at the built app in out/).
export const PROJECT_ROOT = join(__dirname, '..')

export interface LaunchedApp {
  app: ElectronApplication
  page: Page
}

/**
 * Starts the built app with the fake login shell as `SHELL`. The app asks that
 * shell for its environment at startup. Your real shell config would put
 * folders such as /opt/homebrew/bin ahead of test/fakes/bin and let a test run
 * the real `gh` or `claude`. The fake shell keeps the PATH it is given.
 */
export async function launchApp(env: Record<string, string> = {}): Promise<LaunchedApp> {
  const app = await electron.launch({
    args: [PROJECT_ROOT],
    env: { ...(process.env as Record<string, string>), ...env, SHELL: FAKE_LOGIN_SHELL }
  })
  const page = await app.firstWindow()
  return { app, page }
}
