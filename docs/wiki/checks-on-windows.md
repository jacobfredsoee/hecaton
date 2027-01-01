---
title: Checks on Windows
summary: How the pre-PR checks run and pass on a Windows PC (#582), and what is different there, with text files kept LF, the fake `claude` and `gh` started as test programs named in `HECATON_E2E_PROGRAMS`, the tests that skip there and why, permission bits checked with `expectMode`, and how to write a test that runs there.
updated: 2027-01-01
---

## What it does

The pre-PR checks ([[testing]]) pass on a Windows PC as they do on the Mac,
so a worker on a PC can build Hecaton itself. A worker runs the same line
from `CLAUDE.md` there, in Git Bash, the shell Claude Code uses on Windows.
#463 prepared them without a PC, and #582 made them pass on one:

- **Line endings.** Git for Windows checks text files out with CRLF, and
  Prettier wants LF. A `.gitattributes` keeps every text file LF.
- **The fake programs.** The fake `claude` and `gh` are Node scripts, and
  Windows starts only a `.exe` or `.com` without a shell
  ([[finding-programs]]), so a fake on the `PATH` is never found there. A
  test names a test program ([[glossary]]) for each instead: Node with the
  fake's script.
- **Tests about macOS or POSIX by nature** skip on Windows, each with its
  reason, and a check of permission bits checks nothing there.
- **The hidden window, the console and slow program starts** each get what
  they need there (How it works).

## Where the code is

- `.gitattributes`: `* text=auto eol=lf`, and images marked `binary`.
- `src/main/platform/test-programs.ts`: `testProgram(command, args, env)`,
  `TEST_PROGRAMS_VARIABLE` (`HECATON_E2E_PROGRAMS`) and `ProgramCall`. Its
  callers are the three places that start `claude` and `gh`:
  `runWithEnvironment` in `exec.ts`, and so `run`; `spawnPty` in `pty.ts`;
  and `toolVersion` in `tools.ts`, for the environment check.
- `test/helpers/fakes.ts`: `fakeProgramsEnv()`, the two variables that name
  Node with each fake's script, which `createFakeScenario` adds to
  `scenario.env` on Windows only ([[test-helpers]]).
- `test/helpers/modes.ts`: `expectMode(path, mode)`.
- `test/fakes/fake-claude.cjs`: `runStatusLine`, which runs a status line
  command with `sh` on Windows and `/bin/sh` elsewhere.
- `test/fakes/fake-terminal.cjs`: `readLines`, how the fakes read a terminal.
- `test/global-setup.ts`: `useTempFolder`, which sets `TEMP` and `TMP` too.
- `test/helpers/git.ts`: `gitFolder(printed)`, and `core.autocrlf=false` in
  every test repo.
- `e2e/launch.ts`: `CHROMIUM_SWITCHES`. `e2e/pair-setup.ts`:
  `afterDa1Answer`.
- `vitest.config.mts` and `playwright.config.ts`: the longer timeouts.
- Tests: `src/main/platform/test-programs.test.ts` (the parser, the gate, a
  name not listed, a prototype key such as `toString`, and a malformed
  variable), and the tests marked (#463) in `src/main/platform/exec.test.ts`,
  `src/main/platform/tools.test.ts` and `e2e/agents.spec.ts`, which set the
  variable on the Mac with no fake on the `PATH`.

## How it works

**The first runs on a PC** were on 2027-01-01, on Windows 11 in Git Bash.
Before #582, on the pinned Node 26.15.1, `npm run test` had 79 failures of
3346 tests and `npm run e2e` had 51 of 151. Most were tests that expected
POSIX paths. These were bugs in the app, fixed in #582:

- Quitting could hang when a terminal was still starting: the app waits for
  its terminals to end on Windows (`quitWaitsForTerminals` in `pty.ts`, and
  `will-quit` in `src/main/index.ts`).
- The smallest window left the page too little room, since the title bar and
  the menu come out of the window's height. The minimum is now the page's,
  900 x 600 (`keepRoomForPage` in `src/main/window.ts`), and an open Done
  list keeps 272 px, as rows are taller in Windows' font.
- `openFolder` compared the folder git prints, with `/`, to one with `\`.
- A terminal's tab was named by the program's whole path (`programName`).

With them fixed, the whole line passes: of 3353 unit tests 3310 passed and 43
skipped, and of 151 end-to-end tests 146 passed and 5 skipped. Each suite
takes 10 to 15 minutes.

**Line endings.** `* text=auto eol=lf` checks every text file out with LF on
every system, whatever `core.autocrlf` says, and git tells binary files
apart itself. Images, such as the app icon and `docs/images/window.png`, are
marked `binary` as well, so none is ever converted. A fresh clone with
`core.autocrlf=true` has no CRLF text file, where a clone of `main` before
#463 had 608.

**Test programs.** `HECATON_E2E_PROGRAMS` holds JSON that maps a program name
to a program and its first arguments, such as
`{"gh": ["<node.exe>", "<repo>\\test\\fakes\\bin\\gh"]}`. `testProgram` reads
it from the environment the command runs with, and only when that same
environment has `HECATON_E2E=1`. For a name it lists, the named program
starts, with its first arguments before the call's own, and nothing is
looked up on the `PATH`:

- `run` and `runWithEnvironment` start it with `spawn`, still with no shell.
  An error names the command as the code ran it, such as
  `claude agents exited with code 99`, not Node.
- `spawnPty` starts it in a terminal, such as `claude attach <id>`.
- The environment check asks it for `--version`, and reports its path,
  Node's, as the tool's path.

A name the variable does not list, such as `git`, runs as before. A variable
that is not such a JSON object fails loudly: as a `CommandError` from `run`,
a rejection from `spawnPty`, and a thrown error from `versions`.

**Where the tests set it.** `createFakeScenario` adds `fakeProgramsEnv()` to
`scenario.env` on Windows only. So there the integration tests'
`run(..., { env: scenario.env })`, and `launchApp` and `startAgain`
([[end-to-end-tests]]), start the fakes as Node with their script. A launched
app's command environment ([[glossary]]) carries both variables to every
command it runs. On the Mac the fakes are still found first on the `PATH`,
so the macOS lookup stays covered, and the tests marked (#463) set the
variable there to show it is honoured, from `run` to a chat's terminal.

**The fake status line.** The fake `claude` runs a status line command with
`sh` on Windows, which Git Bash puts on the `PATH` where the checks run, and
with `/bin/sh` elsewhere.

**The hidden window.** A window that is never shown draws about one frame a
second on Windows, even with `backgroundThrottling` off, and Playwright waits
for frames before each click. `launchApp` passes `--disable-frame-rate-limit`
there, which gives about 58 frames a second.

**The console.** A program runs in a console (ConPTY), not a plain terminal,
and that changes what a test sees:

- While the console edits the line itself, ESC clears the line, and Node
  reports no `resize`. So the fakes read key by key there, as Claude Code
  does, and echo and split the lines themselves (`readLines`).
- It answers a device attributes query (DA1) itself, and the query never
  reaches the window's xterm. `afterDa1Answer` expects either answer.
- It takes an OSC sequence typed into a program for itself. So
  `fake-tty.cjs` prints `\e` and `\a` in a line as ESC and BEL.

**Temporary folders.** `tmpdir()` reads `TEMP` and `TMP` on Windows, not
`TMPDIR`, so the run's own folder ([[test-folders]]) is set in all three.

**Time.** Programs start much slower: `git` in up to 100 ms, Node in up to
160 ms. A unit test and a hook get 60 s there, an end-to-end test 60 s, and
an `expect` in one 15 s: starting an agent took over 5 s on a busy PC.

**Tests that skip on Windows.** Each skips with its reason next to it:
`it.skipIf(process.platform === 'win32')` or `describe.skipIf` in Vitest,
`test.skip(process.platform === 'win32', '<reason>')` in a spec.

| Why | Tests |
| --- | --- |
| The login shell, which Windows has none of | In `src/main/platform/environment.test.ts`, the fake-shell tests, the macOS fallback folders and `commandEnvironment`. In `e2e/app.spec.ts`, "reads its command environment from the fake login shell, never your own" |
| `caffeinate`, the Mac's way to keep awake | All of `e2e/keep-awake.spec.ts`. A PC's power save blocker is checked in `src/main/platform/keep-awake.test.ts` with `'win32'` ([[keep-awake]]) |
| `/bin/sh` with a POSIX `PATH` | All of `test/request-cli.test.ts` and `test/team-status-cli.test.ts`. "scripts/install-command.sh" and "the hecaton command", a shell script for the Mac, in `test/install-command.test.ts`. "works as the command line a brief gives, through a shell" in `test/report-cli.test.ts`. The guard test in `e2e/keep-in-checkout.spec.ts` |
| The POSIX lookup, with `#!/bin/sh` scripts and execute permission | Four tests in `src/main/platform/tools.test.ts`, whose `'win32'` tests cover Windows. "says exactly which tool is missing and that gh is not signed in" in `e2e/agents.spec.ts` |
| Links, which need an administrator or developer mode on Windows | The symlink test in `src/main/projects/store.test.ts`. The link test in `test/guard-cli.test.ts`, whose link is made only off Windows |
| `chmod` and real POSIX bits | The unwritable-log test in `src/cli/command.test.ts`. The macOS test in `src/main/platform/token-file.test.ts` |

**Permission bits.** Windows has none: every file's mode there is `0o666`,
and who can read a file is in its access lists ([[project-settings]]). A
test checks a mode with `expectMode(path, mode)`, which checks nothing on
Windows, so the rest of the test still runs there. Every such check in a
Vitest test that runs on Windows goes through it. A spec cannot use it,
since it calls Vitest's `expect`, so `e2e/answer.spec.ts` guards its one
check inline.

**A test that runs on Windows.** What a new test does so it passes on a PC
too:

- A path the host made, such as a temporary folder, `paths.*`, a team's
  folder or the built `out/cli`, is joined with `join` and cut with
  `basename`, never by adding or splitting on `/`. A tail to match is built
  the same way, such as `join(sep, 'docs', 'wiki', 'index.md')`.
- An expected Read rule is `folderReadRule(folder)`. On Windows the rule
  writes the folder in POSIX form, `Read(//c/Users/.../**)` ([[full-paths]]),
  where a template string would give `Read(/C:\Users\...\**)`.
- A regex over a path matches a separator with `[\\/]`. The agent commands
  put a Windows path, which has backslashes, in single quotes (`quote`), so
  a regex that ends at a script takes `'?` after it, as the chat-name
  regexes in `e2e/chat-name.spec.ts` do.
- A folder git printed goes through `gitFolder`: git prints `/` there too.
- A POSIX path used as data, such as `/code/hecaton/out/cli/report.cjs`,
  tests the macOS form of a command line on every system: `siblingProgram`
  changes only the file name ([[building-agent-commands]]). Code that asks
  the host's path rules gets the platform or `posix` passed in, as the #300
  cases of `src/cli/guard-decision.test.ts` do.
- A rule in `src/cli` that reads a path takes the path rules ([[glossary]])
  as its last parameter, `paths`, and a test passes `win32` or `posix` to it. Such
  a test runs the same on every system, so it needs no skip, as in
  "guardDecision on Windows (#563)" and "checkIdentity: a full --log on each
  system (#563)" ([[full-paths]]).
- A test that cannot run on Windows at all skips there with its reason. A
  test with one POSIX line in it guards that line, as `expectMode` does,
  instead of skipping.

These searches find tests that are POSIX by nature: `mode & 0o777`,
`/bin/sh`, `symlinkSync`, `chmodSync`, `split('/')`, a separator after a
template value
(`grep -rnE '\$\{[^}]+\}/' --include='*.test.ts' --include='*.spec.ts' src test e2e`),
and `\/` in a regex.

## Decisions

- 2026-12-28 (#463): the fakes run on Windows through a variable that names
  the program to start, not through `.exe` launchers. A launcher built in
  the test setup needs a compiler, which a PC has none of by default, or
  Node's single executable applications, which need `postject` and make each
  launcher a full copy of `node.exe`, about 80 MB. Ruled out as well: a copy
  of `node.exe` named `gh.exe`, since Node reads `--version` and other flags
  as its own; and a `.cmd` wrapper, which the app refuses on purpose, since
  Node starts one only through a shell ([[finding-programs]], #459).
- 2026-12-28 (#463): the variable is honoured only when the same environment
  has `HECATON_E2E=1`. Anyone who can set it can also set `PATH`, so the
  gate guards against mistakes, not attacks. Ruled out: `launchedByTest()`
  ([[end-to-end-tests]]), since `run` also runs under Vitest, where there is
  no Electron to ask whether the app is packaged.
- 2026-12-28 (#463): the tests set the variable on Windows only, so on the
  Mac every test still finds the fakes on the `PATH`, and the macOS lookup
  stays covered. The tests marked (#463) set it on the Mac, and each was
  seen failing with the wiring taken out.
- 2026-12-28 (#463): a check of permission bits that is one line in a test
  about something else goes through `expectMode`, and the test runs on
  Windows. Whole tests skip only where they cannot run there at all. Ruled
  out: skipping every test with a mode check, 24 of them.
- 2027-01-01 (#582): a test with POSIX paths as data runs on Windows and
  passes there. Either the code under test does not ask the host, or the
  test passes the platform in, or it makes its paths with `join` and
  `resolve`. This replaces #463's decision to leave such tests as they were.
  Ruled out: skipping them on Windows, which would leave most of the app
  unchecked there.
- 2027-01-01 (#582): the fakes read key by key on Windows only, so on the Mac
  they still read through the terminal's own line editing.
- 2027-01-01 (#582): timeouts are longer on Windows only. Ruled out: changing
  the PC's virus scanner, which is part of why programs start slowly.
- 2026-12-28 (#463): the checks line in `CLAUDE.md` stays as it is, and a
  worker on a PC runs it in Git Bash. The package script's shell syntax was
  #462's to replace ([[packaging-and-installing]]).
- 2027-01-01 (#572): Jacob let pull request #583, a change of version strings,
  merge although `npm run test` and `npm run e2e` failed on the PC, with the
  tests to be fixed in #582. It is an exception for that pull request only:
  the pre-PR checks in `CLAUDE.md` stand, and only Jacob can waive them.
  Ruled out: fixing the tests before the bump.

## Gotchas

- **Use the pinned Node**, the one in `.tool-versions` ([[node-versions]]).
  On a Node below the pin, `npm ci` only warns (`EBADENGINE`) and the checks
  still run, so look for that warning.
- **Windows' own upkeep slows a run a lot.** While it installed an update and
  made a restore point, tests that take 12 s took up to 50 s (#582). When tests
  time out in files you did not change, look in Event Viewer's System log for
  the time of the run, and run again.
- **Run one suite at a time**, as the line in `CLAUDE.md` does. With every
  core busy, Electron itself takes 17 to 60 s to shut down after `quit`,
  against 0.3 s on a quiet PC, also in an app with no terminal. A spec then
  passes every step and times out at `app.close()` (#582).
- **"EPERM, Permission denied" on a temporary folder hides another error.**
  A spec that fails before it closes the app removes its folder while the
  app's programs still run in it, and Windows refuses. The real failure is the
  last step in the trace, not the one printed (#582).
- **A script on the `PATH` is not found on Windows.** Node, through libuv,
  tries a bare name with `.com` and `.exe` only ([[finding-programs]]), and
  the fakes are Node scripts. So a new test that puts a script on the `PATH`
  for the code under test to find, as the POSIX lookup tests in
  `tools.test.ts` do, either skips on Windows or names its program in
  `HECATON_E2E_PROGRAMS`.
- **A new place in `platform` that starts `claude` or `gh`** calls
  `testProgram`, as `runWithEnvironment`, `spawnPty` and `toolVersion` do,
  or on Windows the tests reach no fake through it.
- **The variable names only `claude` and `gh`.** `git` is always the real
  one ([[test-repos]]), and a PC keeps awake with the power save blocker,
  not `caffeinate` ([[keep-awake]]).

## Known debt

- 2026-12-28 (#568): `testProgram` reads `env['HECATON_E2E']` and
  `env['HECATON_E2E_PROGRAMS']` directly, where [[finding-programs]] says
  to read a variable with `environmentVariable` on Windows. Harmless: only
  tests set them, always in upper case.
- 2026-12-28 (#568): for a tool a test names, the environment check reports
  Node's path (`process.execPath`) as the tool's path (`toolVersion` in
  `src/main/platform/tools.ts`). It happens in tests only.
- 2026-12-28 (#568): "starts claude and gh as a test names them" in
  `e2e/agents.spec.ts` also runs on Windows. There `scenario.env` already
  names the programs, and its `PATH` of `/usr/bin` and `/bin` means nothing,
  so `git` is found only through Windows' own fallback folders. Harmless.
- 2026-12-28 (#568): the chat-name regexes in `e2e/chat-name.spec.ts`,
  `e2e/agent-name.spec.ts` and `e2e/explain.spec.ts` take `'?` after the
  script on the Mac too, where no quote is written.
