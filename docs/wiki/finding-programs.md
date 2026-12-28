---
title: Finding programs
summary: The command environment every command runs with, who finds a program on its path, Node for `run` and the app itself for terminals, `caffeinate` and the environment check, how on macOS and on Windows, the test programs that start without a lookup, and the environment check that says which tool it cannot find or run.
updated: 2026-12-28
---

## What it does

Every command the app runs gets the command environment ([[glossary]]), and
its program is found on that environment's `PATH`. A command run with `run`
([[running-commands]]) is looked up by Node. A terminal's command,
`caffeinate` and the tools of the environment check are looked up by the app
itself, with `which`, and on Windows both take only a `.exe` or `.com`. When a project is first selected,
the environment check says which of `claude`, `gh` and `git` it cannot find
or run.

## Where the code is

- `src/main/platform/environment.ts`: the command environment.
  `resolveLoginEnvironment`, `startResolvingEnvironment`, `commandEnvironment`
  and `environmentStatus`; `fallbackFolders` and `withFallbackPath`; and
  `pathFolders` and `environmentVariable`, which read the path and any other
  variable in any letter case on Windows.
- `src/main/platform/tools.ts`: finding a program. `which`, `findProgram`
  with its `FoundProgram`, `programNames`, `isPathCommand`, `DEFAULT_PATHEXT`
  and `RUNNABLE_ON_WINDOWS`; and `versions`, each tool with its version, with
  `INSTALL_HINTS`.
- `src/main/platform/exec.ts`: `run` and `runWithEnvironment`, which pass
  the command as it is to `spawn`, with the command environment and no shell,
  so Node looks it up, unless a test names a test program for it.
- `src/main/platform/test-programs.ts`: `testProgram`, the test program
  ([[glossary]]) that `runWithEnvironment`, `spawnPty` and `toolVersion`
  start in place of `claude` or `gh`, with no lookup
  ([[checks-on-windows]]).
- The callers of `which`: `spawnPty` in `src/main/platform/pty.ts`, which
  looks a terminal's command up unless `isPathCommand` says it is a path, and
  `caffeinateStarter` in `src/main/platform/keep-awake.ts`. `versions` calls
  `findProgram`, then runs each tool by its full path, except a tool a test
  names.
- `src/main/sessions/checks.ts`: `environmentProblems`, the environment
  check's list of what is missing. `src/main/index.ts` runs it as
  `checkEnvironment`, with `versions` and `ghSignedIn` ([[forge]]), and
  `AgentService.selectProject` runs that once per project.
- Tests: `tools.test.ts` and `environment.test.ts` in `src/main/platform/`,
  and `src/main/sessions/checks.test.ts`. They pass the platform, so the
  Windows rules run on the Mac, against real temporary folders.

## How it works

**The command environment.** At startup `startResolvingEnvironment` asks
your login shell for its environment once ([[security]]), so a tool installed
with Homebrew or mise is found from an app started from the Dock. Before it
has run, as in a test, `commandEnvironment` is `process.env` ([[testing]]);
after, it waits for the answer. When the shell fails, hangs or prints
nothing usable, the app takes its own environment with the fallback folders
in front of `PATH`, without repeats (`withFallbackPath`):

| Platform | Fallback folders, in this order |
| --- | --- |
| macOS | `/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin` |
| Windows | `%USERPROFILE%\.local\bin` (Claude Code's native installer), `C:\Program Files\GitHub CLI`, `C:\Program Files\Git\cmd` |

Windows has no login shell, so there the fallback is always the command
environment, with the reason "Windows has no login shell". Windows names its
path variable `Path`, and a copy of `process.env` loses Node's lookup in any
letter case. So `withFallbackPath` puts the folders of every spelling of the
variable, in the order the environment holds them, into one `PATH`, and
drops the other spellings. Code that reads `env['PATH']` finds it.

**Who looks a program up.** Two lookups, on the same `PATH`:

- **Node, for `run`.** `run` passes the bare name, such as `gh`, to `spawn`
  with the command environment and `shell: false`, and Node searches that
  environment's `PATH`. So `gh`, `git` and every `claude` run through `run`,
  such as the start, the listing, `claude stop`, `claude rm` and
  `gh auth status`, never go through `findProgram`. On Windows Node, through
  libuv, tries a bare name with `.com` and `.exe` only and ignores
  `PATHEXT`. On Windows Node also keeps only one variable of each name in any
  letter case, so the one `PATH` above, with every folder in it, is the path
  it searches.
- **The app, with `which`.** node-pty would search the app's own `PATH`,
  which lacks your tools, so `spawnPty` looks a terminal's command up first,
  and `caffeinateStarter` looks up `caffeinate` the same way. `versions`, the
  environment check, uses `findProgram`, then runs each tool by the path it
  found.

On Windows the two take the same files, a `.exe` or `.com`, so the
environment check and `run` agree on what can run.

In a test, a test program ([[glossary]]) that `HECATON_E2E_PROGRAMS` names
for `claude` or `gh` starts in place of the command, and neither lookup
runs, but only with `HECATON_E2E=1`. The tests use it on Windows, where the
fakes are Node scripts that no lookup finds ([[checks-on-windows]]).

**Finding a program.** `findProgram(name, env, platform)` goes through the
folders on the path (`pathFolders`), skips one that is not a full path
([[full-paths]]), and in each tries the names `programNames` gives, in their
order:

- **macOS:** the name alone. A file counts when it is a file and has `X_OK`,
  that it can be run.
- **Windows:** the name with each extension of `PATHEXT` in turn, as Windows
  does (`.COM;.EXE;.BAT;.CMD` when it is not set). `PATHEXT` and the path are
  read in any letter case (`environmentVariable`, `pathFolders`). The folder
  is read once with `readdir`, so `claude.EXE` is found, and it comes back
  spelled as its file is. Any file counts, since Windows has no execute
  permission.

On Windows only a `.exe` or `.com` is taken (`RUNNABLE_ON_WINDOWS`). Any
other match, such as npm's `claude.cmd`, is kept as the first file that
cannot run, and the search goes on, so a `claude.exe` later on the path wins
over a `claude.cmd` before it. When nothing that can run turns up,
`findProgram` gives `{ path: null, cannotRun: 'claude.cmd' }`. `which` gives
its `path` alone.

**A command given as a path.** A name that holds `/` or `\` is a path, not a
name to look up (`isPathCommand`), and `findProgram` gives no path for it.
`spawnPty` runs such a command as it is, and looks any other up with
`which`. Every full path holds one of the two, on either system.

**The environment check.** When a project is first selected, `versions`
looks up `claude`, `gh` and `git` and asks each for `--version`.
`environmentProblems` turns what is missing into the missing tools message at
the top of the agents pane ([[agents-pane]]):

- Not found: `<tool> is not installed or not on the PATH.`
- Found only as a file the app cannot run: why, and how to install one it
  can. "claude is installed as claude.cmd, which Hecaton cannot run. Install
  Claude Code with the native installer." `gh` says "Install GitHub CLI with
  its installer for Windows." and `git` "Install Git for Windows."
  (`INSTALL_HINTS`).
- Found, with no version: `<tool> does not work: <error>`.
- A `gh` that is found but not signed in: the reason `ghSignedIn` gives.

## Decisions

- 2026-12-28 (#459): on Windows the app finds `claude`, `gh` and `git` as
  `claude.exe`, `gh.exe` and `git.exe`, through `PATHEXT`, and takes only a
  `.exe` or `.com`. The app runs commands without a shell ([[security]]), and
  those are the files Windows' `CreateProcess` starts without one, which are
  also the extensions libuv tries for a bare name, so the environment check
  takes what `run` would start. Node refuses to start a
  `.cmd` or `.bat` without a shell (`EINVAL`, since Node 18.20.2 and
  20.12.2), and Claude Code installed with npm is `claude.cmd`, so that
  counts as missing, with a reason you can act on. Ruled out: "anything but
  `.cmd` and `.bat`", which would take a `.ps1` or `.vbs` that a custom
  `PATHEXT` matches; and running a `.cmd` through `cmd.exe`, a shell that
  arguments such as issue titles would reach.
- 2026-12-28 (#459): the platform is a parameter of `which`, `findProgram`,
  `versions`, `withFallbackPath` and `fallbackFolders`, as it was of
  `resolveLoginEnvironment`. The platform decides the rules: the delimiter,
  `PATHEXT`, letter case, what may run and `win32.isAbsolute`. Files are
  joined and read with the host's `node:path`, which is `path.win32` on a real
  PC. So the Windows rules are unit tested on the Mac against real temporary
  folders.
- 2026-12-28 (#459): a Windows folder is read once with `readdir`, and the
  program comes back as its own file spells it (`GH.EXE`). Ruled out: `stat`
  on each candidate name, since the name that gives back depends on whether
  the file system ignores letter case, and the tests would differ by disk.
- 2026-12-28 (#459): whether a command is a path is one function,
  `isPathCommand`, which `which` and `spawnPty` both use. They had a copy
  each, and the copies had drifted: `pty.ts` checked only for `/`.
- 2026-12-28 (#459): the environment check shows a missing tool's `error`
  from `toolVersion`, so the reason a script cannot run reaches the window.
  The not-installed `error` gained the final period the window already
  showed, so the window's text did not change.

## Gotchas

- Read a variable of the command environment with `environmentVariable`, and
  the path with `pathFolders`, not with `env['NAME']`: on Windows the name
  may be spelled in any letter case. Only `PATH` is made one spelling.
- The agents run on a Mac. Only the unit tests check the Windows rules, with
  `platform: 'win32'`. Nothing has run them on a real Windows PC yet: that is
  the hand check of #464.

## Known debt

- 2026-12-28 (#568): `fallbackFolders(home, 'darwin')` joins `~/.local/bin`
  with the host's `join` in `src/main/platform/environment.ts`, so on a real
  PC it gives backslashes. No caller passes `'darwin'` there.
- 2026-12-28 (#561): the sentence `<tool> is not installed or not on the
  PATH.` is written three times: in `toolVersion` in
  `src/main/platform/tools.ts`, as the fallback in `environmentProblems` in
  `src/main/sessions/checks.ts`, which no `ToolVersion` reaches any more, and
  in `ghSignedIn` in `src/main/forge/auth.ts`. #564 makes it one.
- 2026-12-28 (#561): in `src/main/platform/tools.test.ts`, "finds a program
  in any letter case" passes `PathExt: '.com;.exe'`, but it would pass the
  same if `PATHEXT` were read only in upper case, since the default
  `PATHEXT` also holds `.EXE`. A `PathExt` without `.EXE`, or with `.EXE`
  before `.COM` and both files there, would test it.
- 2026-12-28 (#561): three places choose the path rules by platform, since
  #459 and #460 were built side by side: `findProgram` in `tools.ts` (`win32`
  or `posix` for `isAbsolute`), `pathDelimiter` in `environment.ts`, and
  `pathStyle` with `isFullPath` in `full-paths.ts` ([[full-paths]]).
  `findProgram`'s test of a folder is `isFullPath(folder, platform)`, and
  `pathDelimiter` could pick by `pathStyle`.
- 2026-12-28 (#561): on Windows a name given with its extension, such as
  `which('claude.exe')`, is not found, since the names tried are
  `claude.exe.COM` and so on. Windows' own lookup would take the name as it
  is. No caller passes one today.
- 2026-12-28 (#561): on Windows, `withFallbackPath` drops repeated folders
  by case-sensitive match, so `C:\Windows` and `c:\windows` both stay.
  Harmless.
- 2026-12-28 (#561): on Windows, `environmentStatus()` reports the shell as
  `/bin/zsh`, from `defaultShell`, since Windows has no `SHELL` and
  `userInfo().shell` is null there. It only says where the environment came
  from.
