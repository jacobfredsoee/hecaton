// Launches the app for end-to-end tests. Every e2e test starts the app through
// here, so none of them runs your real login shell.

import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFakeScenario, FAKE_LOGIN_SHELL, type FakeScenario } from '../test/helpers/fakes'
import { withoutGitRepo } from '../test/helpers/git'

// The project folder, as `npm run dev` launches it, so Electron reads
// package.json (name, version, and `main`, which points at the built app in out/).
export const PROJECT_ROOT = join(__dirname, '..')

/**
 * Chromium's own switches for a launch. On Windows, and on Linux under
 * `xvfb-run` as the CI workflow runs it, a window that is never shown draws
 * about one frame a second, whatever `backgroundThrottling` says. A click
 * waits for two frames, and a terminal fits and draws on one, so tests ran
 * out of time. With no frame rate limit it draws about 60 a second, as on
 * macOS (#582, #616).
 */
const CHROMIUM_SWITCHES = process.platform === 'darwin' ? [] : ['--disable-frame-rate-limit']

export interface LaunchedApp {
  app: ElectronApplication
  page: Page
  /**
   * The app's data folder for this run. One the launch made is removed once
   * the app has closed: to restart on the same data, pass a folder of your own.
   */
  userDataDir: string
  /** The fake `gh` and `claude` this run uses. Add rules to it at any time. */
  scenario: FakeScenario
}

export interface LaunchOptions {
  env?: Record<string, string>
  /**
   * Defaults to a new, empty temporary folder, so a test never touches your
   * real app data, removed once the app has closed. A test that restarts the
   * app on the same data makes its own, passes it to each launch and removes
   * it (#333).
   */
  userDataDir?: string
  /** The fake `gh` and `claude` to use. Defaults to one with no rules, removed once the app has closed. */
  scenario?: FakeScenario
  /**
   * Runs once the app has started, before the wait for its window, which
   * returns only once the page is loading. A test that holds the page back
   * checks here what happened before it loads (#97).
   */
  beforeWindow?: (app: ElectronApplication) => Promise<void>
  /** More arguments after the app's own, such as a folder to open, as `hecaton <folder>` gives (#303). */
  args?: string[]
}

/**
 * The environment the app runs in: the fakes first on the PATH, on Windows
 * named as the programs to start (`fakeProgramsEnv`, #463), and the fake
 * login shell, never your real ones.
 */
function appEnvironment(
  scenario: FakeScenario,
  env: Record<string, string> = {}
): Record<string, string> {
  return {
    // A run started by git, such as `git bisect run`, has GIT_DIR, and the
    // app's git calls would act on that repository (#508).
    ...(withoutGitRepo(process.env) as Record<string, string>),
    ...env,
    ...scenario.env,
    SHELL: FAKE_LOGIN_SHELL,
    // The window is never shown, so it does not take the keyboard from you,
    // and keys you press cannot reach the app under test (#66). The app also
    // shows no system notification and sets no Dock badge (#581).
    HECATON_E2E: '1'
  }
}

/**
 * Starts the built app with its own data folder and the fake login shell as `SHELL`. The app asks that
 * shell for its environment at startup. Your real shell config would put
 * folders such as /opt/homebrew/bin ahead of test/fakes/bin and let a test run
 * the real `gh` or `claude`. The fake shell keeps the PATH it is given.
 */
export async function launchApp(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const userDataDir = options.userDataDir ?? mkdtempSync(join(tmpdir(), 'hecaton-e2e-'))
  // The fakes always come first on the PATH, and on Windows are named as the
  // programs to start, so no e2e run can reach the real `gh` or `claude`, even
  // one that never asked for a fake.
  const scenario = options.scenario ?? createFakeScenario()
  // What this launch made is removed once its app has closed, also when the
  // test failed: Playwright closes an app a test left open. A data folder or
  // scenario passed in is the caller's to remove, such as the data folder a
  // test restarts the app on (#333).
  const removeOwn = (): void => {
    if (!options.userDataDir) rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 })
    if (!options.scenario) scenario.cleanup()
  }
  let app: ElectronApplication
  try {
    app = await electron.launch({
      args: [
        ...CHROMIUM_SWITCHES,
        PROJECT_ROOT,
        `--user-data-dir=${userDataDir}`,
        ...(options.args ?? [])
      ],
      // Playwright would make the window light whatever the app says. The app
      // decides, through View > Appearance and `nativeTheme`, as it does outside
      // tests (#157).
      colorScheme: null,
      env: appEnvironment(scenario, options.env)
    })
  } catch (error) {
    removeOwn()
    throw error
  }
  app.on('close', removeOwn)
  try {
    await options.beforeWindow?.(app)
  } catch (error) {
    await app.close()
    throw error
  }
  const page = await app.firstWindow()
  // The window has its smallest size once its page is there (#582).
  await page.waitForLoadState()
  return { app, page, userDataDir, scenario }
}

/**
 * Starts the app a second time on the same data folder while `launched` is
 * open, as `hecaton <folder>` does with Hecaton open (#303): the second start
 * hands its arguments to the open app and quits. Resolves with its exit code
 * once it has quit. One still running after 20 seconds, such as one that took
 * the lock, is stopped, and the promise rejects.
 */
export async function startAgain(
  launched: LaunchedApp,
  args: string[] = []
): Promise<number | null> {
  const electronBinary = await launched.app.evaluate(() => process.execPath)
  const second = spawn(
    electronBinary,
    [PROJECT_ROOT, `--user-data-dir=${launched.userDataDir}`, ...args],
    {
      env: appEnvironment(launched.scenario),
      stdio: 'ignore'
    }
  )
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      second.kill()
      reject(new Error('The second start did not quit within 20 seconds.'))
    }, 20_000)
    second.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    second.on('exit', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
}

/** What `recordNotifications` has recorded so far, in order. */
export interface Recorded {
  /** The system notifications the app showed. */
  notifications: { title: string; body: string }[]
  /** The counts the app set on the Dock badge. */
  badges: number[]
}

/**
 * Records the system notifications and the Dock badge inside the app, for a
 * test that reads or clicks them. None reaches your screen, with or without
 * this: the app silences both itself when a test launched it (#581). The
 * notifications shown are kept in the app as `globalThis.shown`, so a test can
 * click one. Returns a function that reads what has been recorded so far (#322).
 */
export async function recordNotifications(
  app: ElectronApplication
): Promise<() => Promise<Recorded>> {
  await app.evaluate(({ app: electronApp, Notification }) => {
    const shown: Electron.Notification[] = []
    const recorded = {
      notifications: [] as { title: string; body: string }[],
      badges: [] as number[]
    }
    Object.assign(globalThis, { recorded, shown })
    Notification.isSupported = () => true
    Notification.prototype.show = function (this: Electron.Notification) {
      shown.push(this)
      recorded.notifications.push({ title: this.title, body: this.body })
    }
    electronApp.setBadgeCount = (count?: number) => {
      recorded.badges.push(count ?? 0)
      return true
    }
  })
  return () => app.evaluate(() => (globalThis as unknown as { recorded: Recorded }).recorded)
}
