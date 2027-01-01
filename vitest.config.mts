import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'test/**/*.test.ts'],
    environment: 'node',
    // Windows starts a program much slower than macOS: `git` takes up to 100 ms
    // and Node up to 160 ms, so a test that starts a few, and a hook that makes
    // repositories, goes over the defaults of 5 s and 10 s when the PC is busy
    // (#582). A test of many git commands took 43 s while Windows installed an
    // update, so each gets 60 s, which still stops one that hangs.
    ...(process.platform === 'win32' ? { testTimeout: 60_000, hookTimeout: 60_000 } : {}),
    // Removes stale test folders, gives the run a temp folder of its own and
    // fails the run when a test leaves a folder behind (#333).
    globalSetup: ['test/global-setup.ts'],
    // The contrast test reads the window's stylesheet as text (#83). Vitest
    // gives every other CSS file to a test as empty.
    css: { include: [/src\/renderer\/src\/styles\.css/] },
    tags: [
      {
        // A file that runs tens of git commands in one test opts in with a
        // `// @module-tag git` line. Such a test takes up to about a second
        // when the Mac is quiet, but the whole unit run is about 8 times
        // slower when the Mac is busy (208 s against 27 s at a load average of
        // 18, with other agents' end-to-end tests running), and
        // test/version.test.ts went over the default 5 s twice on 2026-12-13
        // (#177). 30 s holds under that load and still stops a test that
        // hangs. The repositories made in `beforeEach` take a fifth of a
        // second, far below the 10 s for hooks, so hooks keep the default.
        name: 'git',
        description: 'Runs many git commands in one test (#177)',
        timeout: process.platform === 'win32' ? 60_000 : 30_000
      }
    ]
  }
})
