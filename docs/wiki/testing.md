---
title: Testing
summary: The three kinds of tests and what each covers, that every temporary folder a test makes is removed, who runs the pre-PR checks and which files they read, the last full run on the Mac and its counts, how the fakes run and which tests skip on a Windows PC, that the window's tests have no DOM, the fake programs and how they pick a rule, that the code under test runs commands with the run's environment, that `electron` in a unit test gives no Electron API, that test data names no private host, what keeps a test run started by git off the repository it was started in, and where the tests are.
updated: 2027-01-01
---

## What it does

- **Unit tests** cover the pure logic, such as repo discovery, "Blocked by"
  parsing, the gates, the reconciler's decisions, filling in briefs and
  reading the event log.
- **Integration tests** run the real `GhCliForge`, `ClaudeBackgroundRunner`
  and checkout code against fake `claude` and `gh` programs, first on the
  `PATH` or on Windows named as test programs, and temporary git
  repositories.
- **End-to-end tests** launch the real app with Playwright and the same
  fakes: see [[end-to-end-tests]].

Unit and integration tests run with Vitest. **No test calls the real
`claude` or `gh`**, so tests need no login, no network and no tokens.
**Every temporary folder a test makes is removed**, passed or failed: each
run gets a temp folder of its own, and a run that leaves a folder behind
fails ([[test-folders]]). There is no CI on GitHub (#158): the pre-PR checks
in [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks) are the only gate, and the CI
workflow runs them on Linux only when started by hand ([[checks-on-linux]]).

What only the real Claude Code can show is checked by hand once, and written
on the `claude-code-*` page it belongs to: [[claude-code-sessions]],
[[claude-code-terminal]], [[claude-code-models-and-effort]],
[[claude-code-status-line]], [[claude-code-permissions]] and
[[claude-code-plugins]].

## Where the code is

- `src/**/*.test.ts(x)`: unit and integration tests, next to the code they
  test. `test/*.test.ts` holds a few more, such as the tests of the built agent
  commands ([[building-agent-commands]]), and `test/install-command.test.ts`, which
  runs the `hecaton` command and its installer against a fake `open` that
  logs each call ([[hecaton-command]]).
- `test/helpers/`: what more than one test file uses, such as the in-memory
  fakes and temporary git repositories: see [[test-helpers]].
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs. Each
  runs `test/fakes/fake-program.cjs`, whose top says what they answer and
  which file fakes each program: `fake-claude.cjs` (background sessions,
  attach, the trust prompt, the status line), `fake-agents.cjs` (the scripted
  agents, [[fake-agents]]), `fake-caffeinate.cjs`, and `fake-state.cjs` with
  `readJson` and `writeAtomic`, the helpers they share for state files.
  `fake-terminal.cjs` has `readLines`, how the fakes read a terminal.
  `test/fakes/fake-tty.cjs`: a fake program for the terminal tests, which a
  spec opens with `openFakeTerminal` ([[end-to-end-terminal-helpers]]).
  `test/fakes/shell/fake-login-shell.sh`: a fake login shell.
- `vitest.config.mts`: which files are tests, the `node` environment, the
  `git` tag, and the global setup.
- `test/global-setup.ts`: the global setup of both runs, Vitest's and
  Playwright's, which removes the run's temporary folders and fails a run
  that left one ([[test-folders]]), and drops the git repository variables
  ([[glossary]]) for good (Gotchas).
- `e2e/`: the Playwright tests ([[end-to-end-tests]]). The helpers that only
  they share are in `e2e/` too, most of them in `e2e/pair-setup.ts`, the rest
  in `launch.ts`, `fix-setup.ts` and `colours.ts` ([[end-to-end-helpers]]).
  The specs take the fakes and the git helpers from `test/helpers/`, as the
  unit tests do.
- `.github/workflows/ci.yml`: the CI workflow, which runs only when started
  by hand (#158), on Linux ([[checks-on-linux]]).

## How it works

- **Who runs the pre-PR checks (#311):** the worker, which says on the pull
  request which passed on which head commit, for the reviewer to check. The
  librarian runs them only before a push that merges `main`. The rule is in
  [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks), and who runs them, with
  each role's part, on [[worker]].
- **On a Windows PC (#463)** the fake `claude` and `gh` are started as
  Node with their script, named in `HECATON_E2E_PROGRAMS`, since Windows
  finds no script on the `PATH`. Tests about macOS or POSIX, such as the
  login shell, `caffeinate`, `/bin/sh`, links and `chmod`, skip there with
  their reason. What is different there is on [[checks-on-windows]], and
  which tests skip and how a new test runs there on [[tests-on-windows]].
- **The last full run on the Mac (#588)**, after #587 made the checks pass
  on a PC, was on 2027-01-01 on `main` at `ecb7f4a`: macOS 26.6.2 on an
  Apple M3 Pro with 12 cores, Node 26.15.1 from `.tool-versions`, one suite
  at a time. The whole line passed: 3353 unit tests in 141 files and 151
  end-to-end tests, none skipped. The PC has the same totals with 43 unit
  tests and 5 specs skipped ([[checks-on-windows]]), so on the Mac every
  test runs. Compare a later run with these counts: fewer tests, with none
  failed or skipped and none taken out since `ecb7f4a`, means a test
  stopped running. The `tech-debt` issues the #590 sweep filed take tests
  out on purpose, as #594 took out 17 unit tests and #595 12 pairs unit
  tests, so count those in:
  `git log --oneline ecb7f4a..origin/main -- '*.test.ts' '*.test.tsx' 'e2e/*.spec.ts'`
  lists every change to tests since, such as the end-to-end test #591
  added, and `npx playwright test --list` counts the end-to-end tests
  without running them. The next full run on the Mac replaces this one.
- **A test that repeats another goes (#590, #594, #595)**, and the test that
  stays takes any check only the other made: what counts as a repeat, and
  what does not, is on [[needless-tests]].
- **What the checks read.** A push that changes only files in `docs/`,
  `README.md` or `CLAUDE.md` needs no checks, because none of them reads those
  files. The rule goes by which files a push changes, not by how small the
  change is: a push that changes only a comment in `src/` needs every check,
  `npm ci` and the end-to-end tests too (#597). Prettier skips every
  Markdown file (`*.md` in `.prettierignore`), ESLint and TypeScript read
  only code, and the tests that name such paths,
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
- **The window's tests have no DOM.** Vitest runs every test in the `node`
  environment (`vitest.config.mts`), so a test of a component in
  `src/renderer/src/` renders it to a string with `renderToStaticMarkup`
  from `react-dom/server`, as `ConfirmInline.test.tsx` does, and presses
  nothing. A hook has no unit test of its own, such as `useOneAtATime`
  ([[window]]) or `useKeptLayout` ([[kept-layout]]): the end-to-end tests
  that use it cover it. Giving the window a DOM and a setup for rendering
  hooks is work of its own.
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
  also keeps background sessions, as Claude Code does, keeps their
  transcripts and job states in `<scenario>/claude-home` as Claude Code
  keeps them in `~/.claude` (a transcript is written with the first
  message, a copy names its source until then, a copy of a conversation
  with no transcript fails with no status, and `rm` deletes the job state,
  #573, [[claude-code-models-and-effort]]; `attach` refuses a session
  listed as failed, with the reason from its job state, #574,
  [[claude-code-failed-sessions]]), answers `logs <id>`
  with `<session name> recent output`, the name in bold, an escape code as
  the real one prints them (#305), and can play a team's agents from a
  script ([[fake-agents]]).
- **The code under test runs commands with the run's environment.** `run`
  in `src/main/platform/exec.ts` takes `commandEnvironment` from
  `src/main/platform/environment.ts`, which is `process.env` until
  `startResolvingEnvironment` has run, and only the app's startup in
  `src/main/index.ts` runs it. So in a unit or integration test, a variable
  in the run's environment reaches every command of the code under test,
  such as `SlotManager`'s `git fetch` in `src/main/checkouts/slots.test.ts`.
  A fix in `test/helpers/` alone does not reach those calls: a variable that
  must not reach them is dropped in the global setup (#508). `which` in
  `src/main/platform/tools.ts` looks on that `PATH` too, so
  `vi.stubEnv('PATH', '')` makes a program not found, as the macOS test of
  `keepAwakeStarter` does with `caffeinate` ([[keep-awake]]), and
  `vi.unstubAllEnvs()` in `afterEach` puts it back.
- **Test data names no private host (#549).** An origin that is not on
  GitHub is `git.example.com`, with the org `example` and no port, as in
  `discovery.test.ts` and `remote.test.ts` in `src/main/projects/`. A public
  host such as `gitlab.com` is fine too. Such a test only needs an origin
  that is not on github.com, and the repo is meant to be public, so no real
  self-hosted server, its org or its port is named anywhere in it.
- **A test file that runs many git commands**, such as
  `test/version.test.ts`, opts into the `git` tag with a
  `// @module-tag git` line. On the Mac its tests get 30 seconds instead of 5,
  since the unit run is about eight times slower when the Mac is busy with
  other teams' end-to-end tests (#177). On Windows every unit test gets 60
  seconds, with the tag or without ([[checks-on-windows]]).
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

- 2026-12-27 (#549): the self-hosted Forgejo origin in the project tests
  became `git.example.com` whole, org and port too, since together they
  named the same private host, and neither test is about ports. Ruled out:
  changing only the host.
- 2026-12-21 (#508): the tests drop the six git repository variables the
  issue named, both where they run git (`git()`, `launchApp`) and in the
  global setup. The call sites keep a test that changes `process.env` itself
  safe. The setup covers the code under test, which runs git with
  `process.env`, while `src/main/` stays as it is. The teardown does not put
  them back as it does `TMPDIR`: the run is over then, and it would only
  bring the hazard back. Ruled out: the 16 that
  `git rev-parse --local-env-vars` lists, since a probe of `git bisect run`
  with git 2.50.1 showed it exports only `GIT_DIR`, `GIT_PREFIX`,
  `GIT_EDITOR` and `GIT_EXEC_PATH`, and none of the other ten says where the
  repository is; the call sites alone, which left the 29 tests of
  `slots.test.ts` fetching in the outer repository; and saving and restoring
  the variables in each new test, three more copies of the `TMPDIR`
  save-and-restore in `test/global-setup.ts`.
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

- **A test run started by git gets `GIT_DIR`.** `git bisect run`,
  `git rebase --exec` and hooks export it to what they run, and a git call
  that gets it acts on that repository wherever it runs. Before #508, the
  `git init` in `createRepo` then set up the checkout's own repository again
  and wrote `core.bare = true` into the config every checkout of it shares.
  Now the git repository variables, `GIT_REPO_VARIABLES` in
  `test/helpers/git.ts`, never reach git from the tests: `git()` and
  `launchApp` in `e2e/launch.ts` take their environment through
  `withoutGitRepo`, and the global setup of both runs deletes them from
  `process.env` for the code under test. A new place in the tests that runs
  git or launches the app takes its environment through `withoutGitRepo`
  too. A test that sets one of them deletes it when it ends, as
  `test/helpers/git.test.ts` does, since the run had none. If a checkout
  says `fatal: this operation must be run in a work tree`, its config has
  `core.bare = true`, and `git config core.bare false` puts it right.
- **`electron` in a unit test is not Electron.** Vitest runs in Node, where
  `import { … } from 'electron'` loads the npm package, whose only export is
  the path to the Electron program. So the import loads, but a named import
  such as `powerSaveBlocker` has nothing behind it. A module that uses an
  Electron API takes it as an argument that defaults to Electron's, as
  `keepAwakeStarter` takes a `PowerSaveBlocker` ([[keep-awake]]), or is
  handed an interface, as `NeedsService` is handed a `Notifier`
  ([[notifications]]), and its test passes a fake. A type import from
  `electron` is fine, as in `src/main/appearance/menu.test.ts`.
- **A test that fails in your checks may not be yours.** `main` can be red,
  and a Mac under load or one that slept fails tests your change does not
  touch. See [[failing-checks]] before you change code or bisect.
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

## Known debt

- 2026-12-21 (#512): `for (const name of GIT_REPO_VARIABLES) delete
  process.env[name]` is written twice, in `globalSetup` in
  `test/global-setup.ts` and at the end of the #508 test in
  `e2e/app.spec.ts`. A third copy would make it one helper in
  `test/helpers/git.ts`.
- 2026-12-21 (#512): `test/helpers/git.test.ts` sets only `GIT_DIR`, the one
  of the six that `git bisect run` exports. The other five are dropped
  because they are in `GIT_REPO_VARIABLES`, but no test sets them.
- 2026-12-18 (#479): `claude-attach.json` is still read with `existsSync` and
  `JSON.parse` in `test/fakes/fake-claude.cjs`, a seventh "or a default" read
  that #407 did not count. `const { print, size } = readJson(attachFile, {})`
  would fold it in.
- 2026-12-15 (#313): "Pre-PR checks" in `CLAUDE.md` says the worker runs
  them "before every push", next to "a push that changes only files in
  `docs/` ... needs no checks", which reads a little at odds for the worker.
  Its brief always runs them, which costs only time.
