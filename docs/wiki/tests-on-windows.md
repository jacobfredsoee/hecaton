---
title: Tests on Windows
summary: Which tests skip on a Windows PC and why, what a new test does so it passes there too with paths, folders git prints and permission bits (`expectMode`), and the searches that find tests that are POSIX by nature.
updated: 2027-01-01
---

## What it does

Every test runs on a Windows PC as it does on the Mac, unless it is about
macOS or POSIX by nature. Such a test skips there, with its reason next to
it. This page says which skip, and how a new test is written so that it
passes on both. How the checks themselves run on a PC, with the fakes, the
hidden window and the console, is on [[checks-on-windows]].

## Where the code is

- `test/helpers/modes.ts`: `expectMode(path, mode)`.
- `test/helpers/git.ts`: `gitFolder(printed)`, a folder git printed as the
  system writes it.
- The tests that skip: see the table below.

## How it works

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

## Gotchas

- **A script on the `PATH` is not found on Windows.** Node, through libuv,
  tries a bare name with `.com` and `.exe` only ([[finding-programs]]), and
  the fakes are Node scripts. So a new test that puts a script on the `PATH`
  for the code under test to find, as the POSIX lookup tests in
  `tools.test.ts` do, either skips on Windows or names its program in
  `HECATON_E2E_PROGRAMS`.

## Known debt

- 2026-12-28 (#568): the chat-name regexes in `e2e/chat-name.spec.ts`,
  `e2e/agent-name.spec.ts` and `e2e/explain.spec.ts` take `'?` after the
  script on the Mac too, where no quote is written.
