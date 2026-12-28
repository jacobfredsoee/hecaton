---
title: Full paths
summary: What a full path is on macOS, Linux and Windows, the one check of it in `platform`, the POSIX form in which a Read rule writes a folder, and where the main process asks.
updated: 2026-12-28
---

## What it does

A full path names a file from the top of its system, not from a folder. On
macOS and Linux it starts with `/`. On Windows it starts with a drive, such
as `C:\Users\you` or `C:/Users/you`. The main process asks one function
whether a path is full, given the platform, so its checks hold on Windows
too (#460, part of #306, Hecaton on a Windows PC). It asks for:

- the Review token file setting ([[project-settings]]);
- the git dir that `git rev-parse --git-common-dir` prints, to find the
  repo's exclude file ([[checkout-slots]]);
- the folder of a Read rule, a team's messages folder or an explainer's team
  folder, which the rule writes in POSIX form ([[claude-code-permissions]]);
- the two paths in an explainer's first prompt ([[explainers]]).

The agent commands in `src/cli/` do not import `platform/` and keep their own
check of `--log`, which still wants a `/` ([[agent-commands]], #563).

## Where the code is

- `src/main/platform/full-paths.ts`:
  - `pathStyle(platform)`: `windows` on `win32`, `posix` on every other
    system; the type `PathStyle`.
  - `isFullPath(path, platform)`: `win32.isAbsolute` from `node:path` for the
    `windows` style, `posix.isAbsolute` for the other.
  - `posixPath(path, platform)`: a full path in POSIX form, or null; the
    pattern `DRIVE`.
- `src/main/platform/token-file.ts`: `checkTokenFile`, which reads the token
  file's mode only on POSIX ([[project-settings]]).
- The callers: `checkSettings` in `src/main/projects/settings.ts`,
  `excludeFile` in `src/main/checkouts/slots.ts`, `folderReadRule` in
  `src/main/events/command.ts` (through `posixPath`) and `explainPrompt` in
  `src/main/sessions/explainers.ts`.
- Tests: `src/main/platform/full-paths.test.ts`, and the Windows cases of
  `token-file.test.ts`, `settings.test.ts`, `slots.test.ts`,
  `command.test.ts` and `explainers.test.ts`.

## How it works

**The platform is passed in.** Every function here takes it as its last
parameter, `platform: NodeJS.Platform = process.platform`, and so do the
four callers, which pass it on ([[architecture]]). The app passes nothing and
gets the system it runs on. A test on the Mac passes `'win32'` and checks the
Windows rule with no Windows PC.

**The style, not the system.** `pathStyle` is meant to be the one test of
`'win32'` for paths. `findProgram` and `pathDelimiter`, written beside it
(#459), test it too ([[finding-programs]]). A caller that words something by the system picks by the style:
`checkSettings` takes the token file's message from `FULL_TOKEN_FILE`, a
record keyed by `PathStyle`.

**Which paths are full.**

| Path | macOS and Linux | Windows |
| --- | --- | --- |
| `/Users/me/token` | full | full, on the current drive |
| `C:\Users\you\token`, `C:/Users/you/token`, `d:\data` | not full | full |
| `C:token` | not full | not full: from the drive's current folder |
| `token`, `.git`, an empty path | not full | not full |

**The POSIX form.** Claude Code's permission rules match a path in POSIX
form, and its permission docs write the Windows path `C:\Users\alice` as
`/c/Users/alice`. `posixPath` returns a full path on macOS and Linux as it
is. On Windows it puts the drive letter, in lower case, after a `/`, and
turns every `\` after it into `/`: `C:\Users\you\x` becomes `/c/Users/you/x`,
so `folderReadRule` gives `Read(//c/Users/you/x/**)`. It returns null for a
path that is not full, and on Windows for a full path with no drive letter,
such as `\\server\share\x` or `\Users\x`. `folderReadRule` then throws "Not
an absolute folder".

## Decisions

- 2026-12-28 (#460): one check of a full path, `isFullPath` in
  `src/main/platform/`, given the platform, took the place of the four
  `startsWith('/')` in the main process, each of which refused every Windows
  path. The platform is a last parameter that defaults to `process.platform`,
  as `hasAppMenu` and `keepAwakeSupported` already took it, so the Windows
  rules are unit tested on the Mac. `pathStyle` keeps the test of `'win32'`
  in `platform/`. Ruled out: `platform === 'win32'` in `settings.ts`, since
  no code outside `src/main/platform/` tests for an OS.
- 2026-12-28 (#460): `posixPath` is null on Windows for a full path with no
  drive letter, since neither the issue nor Claude Code's docs say how a rule
  writes one, and the app's data folder always has a drive. Ruled out:
  guessing a form for `\\server\share`.
- 2026-12-28 (#460): `src/cli` was left alone, since the issue covered
  `src/main` and `src/shared` only. Its `--log` check is #563.

## Gotchas

- On a Mac, `C:/code/app/.git` is a relative path. A test of a Windows rule
  passes `'win32'` and keeps such a path off the disk, or the Mac reads it
  from the test's working folder. So `excludeFile` is tested on its own
  ([[checkout-slots]]).
- A path that starts with `/` is full on Windows too, on the current drive. So
  a temporary folder of the Mac passes as a Windows full path in a test, as
  in the `win32` case of the token file warning in `settings.test.ts`.
- The other `isAbsolute` calls in the main process, in
  `projects/open-folder.ts` and `sessions/claude.ts`, ask the standard
  library about the system they run on, which is right there. They are not
  copies of `isFullPath`, which is for a check that a test runs for another
  system. The one in `findProgram` in `platform/tools.ts` is given the
  platform, and is a copy (#459, [[finding-programs]]).
- That a rule matches a Windows path in POSIX form comes from Claude Code's
  docs, not from a hand check ([[claude-code-permissions]]). So does that
  git prints `C:/...` for the git dir on Windows ([[checkout-slots]]). The
  Windows hand check of #306 confirms both.

## Known debt

- 2026-12-28 (#562): four modules outside `platform/` read `process.platform`
  as a parameter default: `excludeFile` in `checkouts/slots.ts`,
  `checkSettings` in `projects/settings.ts`, `explainPrompt` in
  `sessions/explainers.ts` and `folderReadRule` in `events/command.ts`. The
  test of `'win32'` stays in `platform/`, so the rule holds. An optional
  parameter passed on to the platform function's own default would keep the
  read there too.
- 2026-12-28 (#562): `posixPath` keeps a trailing separator, so `C:\x\` gives
  `Read(//c/x//**)`. macOS already does the same with `/x/`, and the app's
  folders have no trailing separator.
