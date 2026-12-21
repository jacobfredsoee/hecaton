---
title: Testing
summary: The three kinds of tests and what each covers, that every temporary folder a test makes is removed, who runs the pre-PR checks and which files they read, the fake programs and how they pick a rule, where the tests are, and how to tell a red main, or a Mac that slept, from your own failure.
updated: 2026-12-21
---

## What it does

- **Unit tests** cover the pure logic, such as repo discovery, "Blocked by"
  parsing, the gates, the reconciler's decisions, filling in briefs and
  reading the event log.
- **Integration tests** run the real `GhCliForge`, `ClaudeBackgroundRunner`
  and checkout code against fake `claude` and `gh` programs on the `PATH`
  and temporary git repositories.
- **End-to-end tests** launch the real app with Playwright and the same
  fakes: see [[end-to-end-tests]].

Unit and integration tests run with Vitest. **No test calls the real
`claude` or `gh`**, so tests need no login, no network and no tokens.
**Every temporary folder a test makes is removed**, passed or failed: each
run gets a temp folder of its own, and a run that leaves a folder behind
fails ([[test-folders]]). There is no CI on GitHub (#158): the pre-PR checks
in [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks) are the only gate, and the CI
workflow runs them on Linux only when started by hand.

What only the real Claude Code can show is checked by hand once, and written
on the `claude-code-*` page it belongs to: [[claude-code-sessions]],
[[claude-code-terminal]], [[claude-code-models-and-effort]],
[[claude-code-status-line]], [[claude-code-permissions]] and
[[claude-code-plugins]].

## Where the code is

- `src/**/*.test.ts(x)`: unit and integration tests, next to the code they
  test. `test/*.test.ts` holds a few more, such as the tests of the built agent
  commands ([[agent-commands]]).
- `test/helpers/`: what more than one test file uses, such as the in-memory
  fakes and temporary git repositories: see [[test-helpers]].
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs. Each
  runs `test/fakes/fake-program.cjs`, whose top says what they answer and
  which file fakes each program: `fake-claude.cjs` (background sessions,
  attach, the trust prompt, the status line), `fake-agents.cjs` (the scripted
  agents, [[fake-agents]]), `fake-caffeinate.cjs`, and `fake-state.cjs` with
  `readJson` and `writeAtomic`, the helpers they share for state files.
  `test/fakes/fake-tty.cjs`: a fake program for the terminal tests, which a
  spec opens with `openFakeTerminal` ([[end-to-end-terminal-helpers]]).
  `test/fakes/shell/fake-login-shell.sh`: a fake login shell.
- `vitest.config.mts`: which files are tests, the `git` tag, and the global
  setup.
- `test/global-setup.ts`: the global setup of both runs, Vitest's and
  Playwright's, which removes the run's temporary folders and fails a run
  that left one ([[test-folders]]).
- `e2e/`: the Playwright tests ([[end-to-end-tests]]). The helpers that only
  they share are in `e2e/` too, most of them in `e2e/pair-setup.ts`, the rest
  in `launch.ts`, `fix-setup.ts` and `colours.ts` ([[end-to-end-helpers]]).
  The specs take the fakes and the git helpers from `test/helpers/`, as the
  unit tests do.
- `.github/workflows/ci.yml`: runs only when started by hand (#158).

## How it works

- **Who runs the pre-PR checks (#311):** the worker, which says on the pull
  request which passed on which head commit, for the reviewer to check. The
  librarian runs them only before a push that merges `main`. The rule is in
  [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks), and who runs them, with
  each role's part, on [[worker]].
- **What the checks read.** A push that changes only files in `docs/`,
  `README.md` or `CLAUDE.md` needs no checks, because none of them reads those
  files. Prettier skips every Markdown file (`*.md` in `.prettierignore`),
  ESLint and TypeScript read only code, and the tests that name such paths,
  such as `src/main/pairs/conflicts.test.ts` and
  `src/main/checkouts/trial-merge.test.ts`, use them as strings or in
  temporary repositories. The Markdown in `resources/` is code: the tests read
  the role files and each `SKILL.md`, and the snapshots in
  `src/main/roles/__snapshots__/` hold the briefs rendered from them.
- **`npm run typecheck` checks the tests too.** `tsconfig.node.json`
  includes `e2e/` and `test/` next to the main process, and
  `tsconfig.web.json` all of `src/renderer/src/`, so a test file, a spec and
  a type the specs share, such as a script step's `Step` ([[fake-agents]]),
  are type-checked as the app's code is. It runs both with
  `--composite false`, so it passes a window test that imports from
  `test/helpers/`, which `tsc -p tsconfig.web.json` and an editor refuse: see
  [[test-helpers]].
- **The fake programs** read a scenario folder, which `createFakeScenario`
  makes and names in `HECATON_FAKE_DIR`. A list of rules per program, in
  `<program>.json`, says what it prints for which arguments, and every call
  is written down for the test to read. The first rule whose `args` are the
  call's arguments, or whose `argsPrefix` they start with, answers: it
  prints its `stdout` and `stderr` and exits with its `exitCode`, 0 when it
  has none (`matches` in `test/fakes/fake-program.cjs`). So a rule put
  first answers before the rest, and one behind a rule that matches the
  same call never answers. A missing `<program>.json` is no rules
  (`loadRules`). A call no rule matches prints its arguments and exits 99, so
  a test that forgot a rule fails loudly. With no rule the fake `claude`
  also keeps background sessions, as Claude Code does, and can play a team's
  agents from a script ([[fake-agents]]).
- **A test file that runs many git commands**, such as
  `test/version.test.ts`, opts into the `git` tag with a
  `// @module-tag git` line. Its tests get 30 seconds instead of 5, since the
  unit run is about eight times slower when the Mac is busy with other
  teams' end-to-end tests (#177).
- **The commit of a change to tests alone** has no one rule yet.
  [`CLAUDE.md`](../../CLAUDE.md#conventions) asks only for a scope that names
  the module. The merged ones have the type `test` (#61, #277, #316),
  `refactor` (#282, #295, #419, #420) or `fix` (#59, #296), and as scope the
  module whose code the tests check, such as `forge`, `roles` or `ui`, `e2e`
  for specs in `e2e/` (#61, #316), or `test` for a helper in `test/helpers/`
  that the tests of several modules use (#419, #420).
- The helpers tests share and the builders that stay in their test file
  are in [[test-helpers]], and how a test reads a shipped skill or one step
  of a brief in [[skill-and-brief-tests]].

## Decisions

- 2026-12-18 (#407): `test/fakes/` is split by the program it fakes, with
  `fake-program.cjs` keeping the rules and `main`, and `readJson(file,
  fallback)` in `fake-state.cjs` is only for "the file, or a default". A read
  with no default stays a plain `JSON.parse`: the session store in
  `runScript`, `endTurn` and attach must be there, so a missing one still
  fails loudly, and the script file and the status-line JSON are each
  checked with `existsSync` first and skipped when missing. The trust
  prompt moved from `fakeDefaults` into `fakeClaude`, which runs the sessions
  first and then the trust prompt. Ruled out: one `readJson` for every read,
  which would hide a missing file.

## Gotchas

- **Check a failing test against `main` before you treat it as yours.** With
  no CI, a test that breaks on `main` stays red until someone runs the checks,
  and then it fails the pre-PR checks of every pull request. First look under
  Known debt below and in the open issues for the test's file name: a known
  red test is there. If it is not, run it alone on `origin/main`, in a
  scratch worktree of its own:
  `npm ci && npm run build && npx playwright test e2e/<file>.spec.ts`.
  An end-to-end test can pass on `main` on one screen and fail on another
  ([[measuring-the-window]]), so say which display the run
  used, such as an external 1920 x 1080 monitor, and do not take a pass on
  your screen as proof that `main` is green. A Mac under load fails tests that
  pass on `main` when it is quiet: look at the load average (`uptime`) and
  run the test again with `--repeat-each 3` before you trust a failure, and
  above all before you bisect, since a bisect under load blamed an unrelated
  commit (#493). A failure that comes only with load can still be a real
  bug that load brings out: #500's scrollbar test failed only on a busy Mac,
  and the app was wrong ([[hidden-terminals]]). When the failure shows a
  symptom the app could have, find the order of events it needs and force
  that order in a scratch copy of the test: CPU throttling and a load
  average of 26 did not bring #500 out, and the forced order did every
  time.
- **When your brief makes every other folder read-only**, as a worker's does
  (`resources/roles/worker.md`), you cannot make that worktree, so the look
  comes first. If it finds nothing, check in your own checkout. Commit your
  work, then take `main`'s side of the files you changed:
  `git restore --source=origin/main --staged --worktree -- <changed paths>`.
  Run `npm run build` and the spec alone, then bring yours back:
  `git restore --source=HEAD --staged --worktree -- <changed paths>`.
  `git diff --name-only origin/main...HEAD` lists the changed paths, and a
  folder works too. This pair handles files your branch changed, added or
  deleted, and leaves `git status` clean. `git checkout <ref> -- <paths>`
  does not: a path the ref does not have, such as a file your branch added,
  makes it fail and take nothing, and a file your branch deleted comes back
  from `main` and stays. Only the files you changed get `main`'s side, so if
  `main` has moved on since your branch, the rest are still your branch's.
  If your branch changed `package.json`, run `npm ci` after each restore.
- **A test that reads the repo's own `docs/`, `README.md` or `CLAUDE.md`**
  would make a push of only those files need the checks after all. Add one
  only with a change to "Pre-PR checks" in `CLAUDE.md`.
- **A fake rule for `gh pr checks` gives gh's exit code.** gh exits 1 when
  a check failed and 8 while one is pending, even with `--json`.
  `getChecks` in `src/main/forge/gh.ts` takes 0, 1 and 8 as an answer when
  gh printed JSON. It asks with `--required` first, and for every check
  when gh says no required checks reported, so a rule whose `argsPrefix`
  stops before `--required` answers both. A fake that exits 0 on a
  failed check still passes, but is not what gh does (#358).
- A change only to unit test files (`*.test.ts` and `*.test.tsx`) is not in
  the build, and no end-to-end test imports one, so it cannot make an
  end-to-end test fail. A change to `e2e/`, `test/helpers/`, `test/fakes/` or
  `test/global-setup.ts` can: the specs import `test/helpers/fakes.ts` and
  `test/helpers/git.ts`, run the programs in `test/fakes/bin/`, and run under
  the global setup.
- **The app stamps its own log lines with the real time.** `appendAppEvent`
  in `src/main/events/log.ts` takes `new Date()` unless a caller passes a
  clock, and `PairService` passes its `now` only for `planning-started`. Its
  answers to requests, its `started` and its hand-offs take the real time.
  The `PairService` tests set `now` to a fake clock on 2026-12-11 (`clock` in
  `src/main/pairs/service.test.ts`), so an agent line a test writes with that
  clock sorts before every app line, the app's answer to a request among
  them ([[event-log]], the order of the lines). A test that needs an
  agent line after the app's answer sets the clock past now first, such as
  `clock = Date.now() + 1000` (#211, #220).
- **A Mac that sleeps stalls the checks.** In a background session the Mac
  can go to sleep while the checks run, and wake only for short dark-wake
  windows. The run then fails with timeouts only, in different tests each
  time and in specs the change did not touch: a test that takes seconds
  reports 10 minutes or more, such as about 1,000 seconds against a
  30-second limit. `pmset -g log` shows "Sleep" and "DarkWake" lines across
  the run. It cost three runs on #213 and three on #276. `caffeinate -i`,
  which is what keep awake runs ([[keep-awake]]), does not stop it. On #213,
  `caffeinate -s -i <the checks>` on AC power kept the Mac awake and the run
  passed, but `-s` holds only on AC power. On #276 the Mac was on battery
  with its lid closed, and then it sleeps whatever an agent runs, so running
  the checks again does not help until it is on power or its lid is open.
  Before you chase a timeout in a spec you did not change, look at the log.
- **A passing `npm run test` prints
  `fatal: Not a valid object name <sha>^{commit}`.** It is git's own error
  output from `src/main/checkouts/trial-merge.test.ts`, "fetches the head
  first, so a commit pushed since the last fetch is found", which checks that
  the commit is not there before the fetch. The `git` helper in
  `test/helpers/git.ts` runs git with `execFileSync`, which passes git's
  stderr through. The test passes: read the run's summary, not that line.

## Known debt

- 2026-12-18 (#479): `claude-attach.json` is still read with `existsSync` and
  `JSON.parse` in `test/fakes/fake-claude.cjs`, a seventh "or a default" read
  that #407 did not count. `const { print } = readJson(attachFile, {})` would
  fold it in.
- 2026-12-16 (#341): `e2e/questions.spec.ts`, "a question the taskmaster
  does not answer comes to you after the wait, saying so", failed once under
  load during #268's checks, and passed when run again: the Team status alert
  did not show within 5 seconds, in 1 run of 3 alone. That was before #342
  reworked the spec. If it fails again, look at it here first.
- 2026-12-15 (#313): "Pre-PR checks" in `CLAUDE.md` says the worker runs
  them "before every push", next to "a push that changes only files in
  `docs/` ... needs no checks", which reads a little at odds for the worker.
  Its brief always runs them, which costs only time.
- 2026-12-18 (#471): in one full `npm run e2e` run under load, the specs
  `round-limit`, `scrollbar` and `settings` timed out launching the app, and
  passed when run again. Flaky launches, not caused by #399. During #500,
  with the load average at 74, several specs timed out the same way, in
  `electronApplication.firstWindow` after 30 s. If it happens again, look at
  the launch in `e2e/launch.ts` first.
