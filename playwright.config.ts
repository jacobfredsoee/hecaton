import { defineConfig } from '@playwright/test'

// End-to-end tests launch the built app (`out/`). `npm run e2e` builds it first.
export default defineConfig({
  testDir: 'e2e',
  // Removes stale test folders, gives the run a temp folder of its own and
  // fails the run when a test leaves a folder behind (#333).
  globalSetup: './test/global-setup.ts',
  // Twice as long on Windows, where programs start slower: a test takes about
  // 10 s there, and one that starts many fakes came close to 30 s (#582).
  timeout: process.platform === 'win32' ? 60_000 : 30_000,
  // An agent's start runs several programs in a row, and took over the default
  // 5 s on a busy PC (#582).
  expect: { timeout: process.platform === 'win32' ? 15_000 : 5_000 },
  // Three test files at a time (#161). Every launch has its own data folder and
  // its own fakes' folder (e2e/launch.ts), so files can run side by side. The
  // tests of one file stay on one worker, in order: some files share one app
  // between their tests (app.spec.ts, terminal.spec.ts). Not more than three,
  // since several pairs can run the suite on the same Mac at once.
  fullyParallel: false,
  workers: 3,
  forbidOnly: Boolean(process.env['CI']),
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure'
  }
})
