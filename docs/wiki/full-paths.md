---
title: Full paths
summary: What a full path is on macOS, Linux and Windows, the one place in `platform` that maps a platform to its path rules, for the check of a full path and the path delimiter, the POSIX form in which a Read rule writes a folder, where the main process asks, and how the agent commands are given the path rules without `platform`.
updated: 2027-01-01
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
- the two paths in an explainer's first prompt ([[explainers]]);
- each folder on the path variable, which `findProgram` skips when it is not
  full ([[finding-programs]]).

The same module gives the path delimiter, the character that separates the
folders of the path variable: `;` on Windows, `:` on macOS and Linux.
`withFallbackPath` and `pathFolders` join and split the path with it
([[finding-programs]]). So `full-paths.ts` is the one place that maps a
platform to its path rules ([[glossary]]), Windows or POSIX (#565).

The agent commands in `src/cli/` do not import `platform/`, so they are
given the path rules themselves, from `node:path` (#563). They ask whether
the `--log` of the report and request commands is full ([[report-command]]),
and the edit guard reads every path it is given from its own root, the drive
on Windows ([[guard-paths]]).

## Where the code is

- `src/main/platform/full-paths.ts`:
  - `pathStyle(platform)`: `windows` on `win32`, `posix` on every other
    system; the type `PathStyle`.
  - `pathRules(platform)`, private: `win32` from `node:path` for the
    `windows` style, `posix` for the other.
  - `isFullPath(path, platform)`: `isAbsolute` of those rules.
  - `pathDelimiter(platform)`: `delimiter` of those rules.
  - `posixPath(path, platform)`: a full path in POSIX form, or null; the
    pattern `DRIVE`.
- `src/main/platform/token-file.ts`: `checkTokenFile`, which reads the token
  file's mode only on POSIX ([[project-settings]]).
- The callers: `checkSettings` in `src/main/projects/settings.ts`,
  `excludeFile` in `src/main/checkouts/slots.ts`, `folderReadRule` in
  `src/main/events/command.ts` (through `posixPath`), `explainPrompt` in
  `src/main/sessions/explainers.ts` and `findProgram` in
  `src/main/platform/tools.ts` ask `isFullPath`; `withFallbackPath` and
  `pathFolders` in `src/main/platform/environment.ts` ask `pathDelimiter`.
- In the agent commands: `checkIdentity` in `src/cli/report-args.ts`, and
  `resolvedPath` and `guardDecision` in `src/cli/guard-decision.ts`, each
  with the path rules as its last parameter, `paths`.
- Tests: `src/main/platform/full-paths.test.ts`, and the Windows cases of
  `token-file.test.ts`, `settings.test.ts`, `slots.test.ts`,
  `command.test.ts`, `explainers.test.ts`, `tools.test.ts` and
  `environment.test.ts`. For the agent commands, "checkIdentity: a full
  --log on each system (#563)" in `src/cli/report-args.test.ts` and
  "guardDecision on Windows (#563)" in `src/cli/guard-decision.test.ts`.

## How it works

**The platform is passed in.** Every function here takes it as its last
parameter, `platform: NodeJS.Platform = process.platform`, and so do the
callers, which pass it on ([[architecture]]). The app passes nothing and
gets the system it runs on. A test on the Mac passes `'win32'` and checks the
Windows rule with no Windows PC.

**The style, not the system.** `pathStyle` is the one test of `'win32'` for
paths, and `pathRules` the one place that maps a platform to its path rules,
`win32` or `posix` from `node:path`, by that style. `isFullPath` and
`pathDelimiter` read a rule from it. It stays private, so no caller gets the
`node:path` module back and picks a rule of its own: a new rule of how a
system writes a path is a function here that reads `pathRules`. A caller that
words something by the system picks by the style: `checkSettings` takes the
token file's message from `FULL_TOKEN_FILE`, a record keyed by `PathStyle`.

**In the agent commands, the path rules are passed in.** A function in
`src/cli/` that reads a path by its system's rules takes them as its last
parameter, `paths: typeof nodePath = nodePath`, and calls `paths.isAbsolute`,
`paths.parse` and the rest on it. `nodePath` is the default export of
`node:path`, the rules of the system it runs on, and its type is the type of
any path rules: in @types/node 26, `node:path` is a namespace
(`export = path`), `posix` and `win32` are aliases of it, and there is no
`PlatformPath` (Decisions). The app passes nothing; a test passes `win32` or
`posix` from `node:path` and checks either system's rules on any system, with
no skip.
`checkIdentity` asks `paths.isAbsolute(log)`, so a `--log` from a drive,
`C:\...`, `C:/...` or `d:\...`, is full on Windows, and `C:pair-1.jsonl` is
not. This is not `platform/`'s way, the platform passed in and the rules
picked by `pathRules`, because the agent commands do not import `platform/`,
and no code outside it tests for `'win32'` (Decisions).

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
  `src/main` and `src/shared` only. #563 then fixed its `--log` check.
- 2026-12-28 (#565): `full-paths.ts` is the one place that maps a platform
  to its path rules. #459 and #460 were built side by side and had each
  written that choice, in `findProgram` and in a private `pathDelimiter` of
  `environment.ts`, so three copies would have had to change together for a
  third system or a platform a test passes that the code does not expect. A
  private `pathRules`, by `pathStyle`, is read by `isFullPath` and by
  `pathDelimiter`, now exported here, and `findProgram` asks `isFullPath`.
  `pathRules` is private so no caller picks a rule of its own. Ruled out:
  moving the other `platform === 'win32'` tests in `tools.ts` and
  `environment.ts` here (`PATHEXT`, letter case, what may run, the fallback
  folders, no login shell), since they decide how Windows finds and runs a
  program, not how it writes a path ([[finding-programs]]).
- 2026-12-28 (#563): the agent commands are given the path rules as a last
  parameter, `paths`, so a test checks the Windows rules on the Mac. Ruled
  out: `platform: NodeJS.Platform`, as `platform/` takes it, since the agent
  commands do not import `platform/` and a test of `'win32'` in `src/cli`
  would break the rule that only `platform/` tests for an OS
  ([[architecture]]). Also ruled out: the plain `isAbsolute` with
  Windows-only tests (`it.runIf`), which would never run, or fail, on the
  Mac where the checks run.
- 2026-12-28 (#563): `paths` is a parameter of `checkIdentity`, not of
  `parseReportArgs` and `parseRequestArgs`, which both read their four flags
  through it. So the rule is tested once, and the parsers keep their shape.
- 2027-01-01 (#584): the type of `paths` is written `typeof nodePath`, since
  @types/node 26 has no `PlatformPath`, the type #563 wrote. Each file
  already imports `node:path` as `nodePath`, so it needs no new name, and it
  type-checks on @types/node 24 and 26 alike. A test that imports `posix` and
  `win32` writes `typeof posix | typeof win32`, as `pathRules` does. Ruled
  out: a shared type alias, since it is a type name, not logic.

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
  system.
- So do the plain `isAbsolute` calls in `src/cli/`: in `guard-args.ts`,
  `chat-name-args.ts`, `team-status-args.ts` and `editOf`'s check of the
  hook's `cwd` in `guard-decision.ts`. They are right on each system, and no
  test checks them for another one, so they take no `paths`.
- That a rule matches a Windows path in POSIX form came from Claude Code's
  docs, and the real Claude Code does so ([[claude-code-permissions]]). That
  git prints `C:/...` for the git dir on Windows holds too, from a worktree
  with git 2.56.0 ([[checkout-slots]]). Both checked on 2027-01-01 (#464).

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
- 2026-12-28 (#569): the header comment of
  `src/main/platform/full-paths.ts` still speaks only of full paths. The
  module now also gives the path delimiter, and is the one place for a
  platform's path rules.
- 2026-12-28 (#569), 2027-01-01 (#585): `pathRules` in
  `src/main/platform/full-paths.ts`, and `identity` in the #563 test of
  `src/cli/report-args.test.ts`, write `typeof posix | typeof win32`, one
  type written twice, since in @types/node 26 both are aliases of the
  `node:path` namespace. Either reads fine.
- 2027-01-01 (#585): the path rules' type is written `typeof nodePath` in
  four places in `src/cli/`: `resolvedPath`, `isInside` and `guardDecision`
  in `guard-decision.ts`, and `checkIdentity` in `report-args.ts`, as
  `PlatformPath` was before. A type name, not logic, so not copies under the
  rule of three ([[glossary]]).
