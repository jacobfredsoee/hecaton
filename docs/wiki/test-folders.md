---
title: Test folders
summary: How every temporary folder a test makes is removed, passed or failed: the run folder each test run gets as TMPDIR, and on Windows as TEMP and TMP too, the sweep of stale folders when a run starts, the check that fails a run that left one, how a test makes and removes its own, and the git repository variables the same setup drops.
updated: 2027-01-01
---

## What it does

Every temporary folder a test makes is removed, whether the test passed or
failed, and a run that leaves one behind fails. Both runs, `npm run test`
and `npm run e2e`, share one global setup that:

- drops the git repository variables ([[glossary]]) from the run's
  environment for good, which a run started by git, such as
  `git bisect run`, has ([[testing]]);
- removes every test folder ([[glossary]]) in the temp folder that last
  changed more than a day ago, which is what killed runs and the runs from
  before #333 left;
- gives the run a temp folder of its own, the run folder, as `TMPDIR`, and
  on Windows as `TEMP` and `TMP` too;
- at the end, removes the run folder, and fails the run when a test left a
  test folder in it.

Before #333, nothing removed the end-to-end tests' data folders, about 4 MB
of Electron data a launch, nor the unit tests' folders in
`src/main/ipc/handlers.test.ts`. The temp folder reached 98 GB.

## Where the code is

- `test/global-setup.ts`: the global setup of both runs.
  - `globalSetup`, the default export: the dropped git repository
    variables, the sweep, the run folder and `TMPDIR`, and the teardown it
    returns.
  - `TEMP_VARIABLES`: the variables that name the temp folder on this
    system. `useTempFolder(folder)` points each at a folder, and returns
    what puts them back.
  - `staleFolders`: the rule of the sweep, a pure function.
    `STALE_AFTER_MS` is the day, `TEST_FOLDER_PREFIX` is `hecaton-`.
  - `testFolders` lists the entries named as test folders, and
    `removeStaleFolders` removes the stale ones.
  - `leftBehind`: the leftovers counted by prefix, for the teardown's message.
- `test/global-setup.test.ts`: the rule, the sweep with folders aged by
  `utimesSync`, the run's own temp folder variables set and restored, the
  teardown that fails and still removes the run folder, and the git repository
  variables dropped and not put back.
- `vitest.config.mts` and `playwright.config.ts`: each names the setup as
  its `globalSetup`.
- `test/helpers/git.ts`: `tempFolder(prefix)`, the way a test makes a
  folder, with a `cleanup()` ([[test-helpers]]).
- `e2e/launch.ts`: `launchApp`, which removes the data folder and fake
  scenario it made once its app closes ([[end-to-end-tests]]).

## How it works

**A run starts.** `globalSetup` drops the git repository variables
([[testing]]), then removes the stale test folders in the temp
folder: those whose last change (`mtime`) is more than a day old. A newer one
may be another run's, such as another team's on the same Mac, so it is left
alone. No run lasts a day. Then it makes `hecaton-run-XXXXXX` in the temp
folder and sets `TMPDIR` to it, and on Windows `TEMP` and `TMP`, which
`tmpdir()` reads there instead (#582). Vitest and Playwright pass that change
on to their workers, and Playwright to the app it launches, so `tmpdir()` in
every test, fake and launched app of the run names the run folder. What the run
makes is told apart from what other runs make by where it is, not by when.

**A run ends.** The teardown sets those variables back, lists the test folders
left directly in the run folder, removes the whole run folder whatever it
found, and then throws when it found any:

`The tests left temporary folders behind: hecaton-h-* (110), ... Remove each one where the test or helper that made it ends, ...`

Both runners exit with code 1 when the teardown throws, so a leak fails a
run whose tests all passed. A file left in the run folder is removed with it
but not counted.

**How a test makes and removes a folder.** Make it with `tempFolder` and a
prefix that starts with `hecaton-`, such as `tempFolder('hecaton-store-')`,
so the check sees it. Remove it where its owner ends:

- a folder per test: make it in `beforeEach` and call `cleanup()` in
  `afterEach`, as `src/main/projects/store.test.ts` does;
- several folders a helper makes: keep them in a list that an `afterEach`
  empties, as `tempPath` in `src/main/ipc/handlers.test.ts` does;
- one folder in one test: `try { ... } finally { folder.cleanup() }`, with
  the `try` right after the folder is made.

`tempFolder` gives the real path (`realpathSync`), so on macOS it is
`/private/var/...`, and its `cleanup()` retries the removal (#333). Every test
in `src/main/platform/` makes its folder this way (#405). A test that builds
its expected paths from the folder it made does not depend on which form of
the path it gets.

Four places keep `mkdtempSync` on purpose (#405):

- `createFakeScenario` and `createFakeShell` in `test/helpers/fakes.ts`, and
  `launchApp` in `e2e/launch.ts` for its data folder: `tempFolder` would
  give the real path, which changes `scenario.dir` and `userDataDir` for
  everything that reads them. Each still removes its folder itself.
- `test/global-setup.test.ts`, which makes stand-in leftovers by hand to
  test the sweep and the check.

A fake scenario from `createFakeScenario` has a `cleanup()` too. A test that
fails before its `try` leaves its folder to the run folder's removal, and
the teardown names it on a run that already fails.

**End-to-end tests.** `launchApp` removes the data folder and the fake
scenario it made itself once its app has closed. A test that restarts the
app on the same data makes its own data folder and removes it: see "A
launch" on [[end-to-end-tests]]. The base folder and the scenario that
`setup()` of `e2e/pair-setup.ts` makes are removed by the one `cleanup()` it
returns ([[end-to-end-setup]]).

**Finding the test that leaked.** The teardown names prefixes, not tests. To
map a leftover to its test, give each test its own prefix for a moment, or
log the path in `tempFolder`'s `cleanup` and in the place that makes it, and
compare. That is how #333 found the two `AgentService` tests below.

## Decisions

- 2026-12-16 (#333): a run gets a temp folder of its own as `TMPDIR`, so the
  check knows exactly which folders are this run's. Ruled out: the issue's
  suggestion, listing the `hecaton-*` folders made since the run began,
  which would catch another team's live folders on the same Mac and fail a
  clean run.
- 2026-12-16 (#333): the run folder is removed whatever the check finds, so
  a failing run leaves nothing on disk either. The check still names what
  was left, so a leak shows on a passing run.
- 2026-12-16 (#333): a folder's age is its last change, `mtime`, which is
  never earlier than when it was made, so a live run's folder, which changes
  all the time, is never swept. A day, since no run lasts one. Ruled out:
  birth time, which Linux does not always have.
- 2026-12-16 (#333): the `try { ... } finally { cleanup() }` blocks the tests
  already had stay. The run folder's removal is the backstop for a test that
  fails before its `try`. Ruled out: moving each one to an `afterEach`, which
  the backstop makes unneeded.
- 2026-12-18 (#405): `files`, `environment`, `tools` and `watch` tests in
  `src/main/platform/` make their folders with `tempFolder`, so a test's
  folder is made and removed one way. `watch.test.ts` came in with #375 after
  the issue's list was taken, and was converted too since the reason covers
  it. `createFakeScenario`, `createFakeShell` and `e2e/launch.ts` keep
  `mkdtempSync`. Ruled out: moving them to `tempFolder`, whose real path
  would change `scenario.dir` and `userDataDir`.

## Gotchas

- **The check relies on the runners**, as found by experiment on 2026-12-16
  with Vitest 5.1.2 and Playwright 1.66: both pass a change to `process.env`
  in the global setup on to their workers, Playwright also to the launched
  app, and both exit with code 1 when the teardown throws (Vitest prints
  "error during close"). A deleted variable is passed on too, as #508
  checked on 2026-12-21 with Vitest 5.1.2, and for Playwright with
  `e2e/scrollbar.spec.ts`, each run under `GIT_DIR`. After an upgrade of
  either, check both again with a throwaway test that leaks a
  `hecaton-leak-` folder: the run should fail and name `hecaton-leak-* (1)`.
- **A folder outside the run folder escapes the check.** A test that makes a
  folder under a path of its own, not under `tmpdir()`, or with a prefix
  that does not start with `hecaton-`, is neither swept nor counted.
- **A path that falls back to `''` lands in the checkout.** `join('', name)`
  is a path relative to the folder the run started in, which is the
  checkout, so a test that writes to `join(record?.slot?.path ?? '', name)`
  leaves its file there when the record is missing, such as after a run
  that froze, and the check never sees it. `git('', ...)` from
  `test/helpers/git.ts` throws instead, since Node refuses an empty `cwd`.
  Fail the test when the path is missing rather than fall back.
- **A background write can make a removed folder again.**
  `AgentService.noteStops` in `src/main/sessions/agents.ts` keeps when
  sessions stopped with `RoleAgentStore.setStopTimes`, which writes
  `agents/<project-id>.json` ([[data-on-disk]]) without being awaited. A test
  that removes its folder right after a stop or a restart can find the
  folder made again by that write. Wait first for the file to hold its last
  change, with `vi.waitFor`, as two tests in
  `src/main/sessions/agents.test.ts` do: "waits while the agent works, shown
  as pending, and restarts it once it is idle" and "lists stopped chats and
  done pairs in one list, the one that finished last first (#170)". #333
  added no "settled" method to the store that only tests would use.
- **The sweep removes any `hecaton-*` folder in the temp folder older than a
  day.** The app makes none there today: its uses of `tmpdir()` in `src/`
  are the `cwd` of a `gh` call in `src/main/forge/gh.ts` and a folder the
  edit guard allows in `src/cli/guard.ts`. Code of the app that keeps a
  `hecaton-*` folder in the temp folder would lose it to a test run.
- **A test's project is in the temp folder.** Every test folder, a test's
  project among them, is in the run folder, which is `TMPDIR`. So code that
  allows "the temp folder" allows the test's project too. Where the run had
  no `TMPDIR`, as on the CI workflow's Linux runner, the run folder is under
  `/tmp` ([[checks-on-linux]]), so code that allows `/tmp` allows it too,
  whatever `TMPDIR` a test then gives. A test of such code, such as of the
  edit guard, uses a path outside every temp folder: see [[edit-guard]],
  Gotchas.
- The launched app gets the run's `TMPDIR`, but Chromium keeps its
  single-instance socket where it did, outside the run folder, so the length
  limit of a socket's path is no risk.

## Known debt

- 2026-12-18 (#477): `test/helpers/fakes.test.ts` makes its `hecaton-jsonl-`
  folder with `mkdtempSync` and removes it with `rmSync` in a `try`/`finally`.
  It would be `tempFolder('hecaton-jsonl-')` with `folder.cleanup()` in the
  `finally`.
- 2026-12-18 (#477): `tools.test.ts` in `src/main/platform/` keeps `folder`
  after its `afterEach`, so a later test that makes no `binFolder` calls
  `cleanup()` again on a removed folder. Harmless (`force: true`).
- 2026-12-16 (#335): `leftBehind` in `test/global-setup.ts` takes the last
  six characters off a name as the ones `mkdtemp` adds. A leftover made
  under another name shows with a cut prefix. Cosmetic.
- 2026-12-16 (#335): in the teardown of `globalSetup`, if removing the run
  folder throws, that error replaces the message that names the leftovers.
- 2026-12-16 (#335): the restart tests in `e2e/layout.spec.ts`,
  `e2e/appearance-switch.spec.ts` and `e2e/tab-order.spec.ts` make their
  data folder before their first `try`.
  When the first half fails, the folder is left to the run folder's
  removal, and the teardown names it on a run that already fails.
- 2026-12-17 (#412): `src/main/pairs/service.test.ts` takes a team's
  checkout as `record?.slot?.path ?? ''`. When the record is missing,
  "stops the sessions, frees the slot, leaves the branch and writes the
  stopped event" writes `work.txt` into the checkout the run started in,
  and "starts an issue again on its kept branch, and tells the worker to
  continue" (#64) writes `feature.txt` there before its `git` call throws.
  A run of #276's checks that froze left a `work.txt` in its worktree.
