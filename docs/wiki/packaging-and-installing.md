---
title: Packaging and installing
summary: How `npm run package` builds the app for the system it runs on, `Hecaton.app` on a Mac and an NSIS installer on Windows, the four things unpacked next to the app archive, and how `install-mac.sh` and `install-windows.ps1` build the latest `main` and install it.
updated: 2027-01-01
---

## What it does

`npm run package` builds the app with electron-builder for the system it
runs on: `Hecaton.app` on a Mac, and an installer,
`dist\Hecaton Setup <version>.exe`, on Windows (#462, the Windows part of
#306). Neither is signed with a developer identity yet. An install script
builds the latest `main` in a copy of the repo of its own and installs it:
`scripts/install-mac.sh` on a Mac, `scripts/install-windows.ps1` on Windows.
The [README](../../README.md) says how to install, and what to install
first. The tools themselves are on [[stack-and-tooling]].

## Where the code is

- `package.json`: the `package` script,
  `npm run build && node scripts/package.mjs`.
- `scripts/package.mjs`: `builderArgs(version, given)`, electron-builder's
  arguments, and `runBuilder`, which runs electron-builder's command line.
  `scripts/package.d.mts`: its types. `test/package.test.ts`: its tests.
- `electron-builder.yml`: `asarUnpack`, the `mac` section, and the `win` and
  `nsis` sections. `build/icon.png`: the icon of both.
- `src/main/index.ts`: `unpacked(path)`.
- `scripts/install-mac.sh`: builds the latest `main` and installs it on a
  Mac, then the `hecaton` command with `scripts/install-command.sh`
  ([[hecaton-command]]).
- `scripts/install-windows.ps1`: the same on Windows, with no `hecaton`
  command.
- `scripts/version.mjs`: `appVersion`, the version `scripts/package.mjs`
  passes on ([[stack-and-tooling]]).

## How it works

**`npm run package`.** `scripts/package.mjs` runs electron-builder's
`cli.js` with `process.execPath`, from an argument array, never through a
shell: npm runs scripts in `cmd.exe` on Windows, which has no `$(...)`. Its
arguments are `-c.extraMetadata.version=<version>`, with the version from
`appVersion`, then any given after `--`. They name no platform, so
electron-builder builds for the system and the processor it runs on.

- `npm run package -- --win` builds the Windows installer on a Mac, with no
  Wine: electron-builder 26 sets the exe's icon and version with the
  `resedit` package, in JavaScript. On Apple silicon it is arm64.
- `npm run package -- --win --x64` builds the x64 one.

**The Mac app.** `Hecaton.app` for the Mac's own processor, in `dist/`:
`dist/mac-arm64/` on Apple silicon, `dist/mac/` on Intel (`mac.target:
dir`). It is ad hoc signed, not signed with a developer identity or
notarised, so it runs on the Mac that built it.

**The Windows installer.** An NSIS installer,
`dist\Hecaton Setup <version>.exe`, not signed, so Windows says "Windows
protected your PC" when a copy from somewhere else runs. It is one click and
for the current user only (`perMachine: false`), so it needs no admin
rights, and it installs in `%LOCALAPPDATA%\Programs\hecaton`. The folder is
named after the package's `name`, `hecaton`, not its `productName`
(`getWindowsInstallationDirName` in
`app-builder-lib/out/targets/targetUtil.js`). It removes the copy installed
before, found in `HKCU`, wherever that is, and writes the shortcuts and the
uninstall entry again. Run with `/S`, as the install script runs it
(electron-builder 26.18.0, `node_modules/app-builder-lib/templates/nsis`):

- It asks nothing, and does not start the app (`installSection.nsh`). Run
  by hand, it does start it at the end (`runAfterFinish`, on by default).
- It stops every process whose path is under the install folder, when
  PowerShell can run, and else every `Hecaton.exe` of the current user
  (`include/allowOnlyOneInstallerInstance.nsh`).

**What is unpacked.** Four things are unpacked next to the app archive,
`app.asar.unpacked`, so they are real files (`asarUnpack`). In
`src/main/index.ts` one local function, `unpacked(path)`, turns the path of
the first three into its unpacked form, and leaves a path that is not inside
the archive as it is, so a run from the source folder reads the checkout's
own files (#399). It replaces `app.asar` with `app.asar.unpacked`, with no
separator, so it holds for a Windows path too.

- `out/cli/`, the agent commands. On a Mac a brief's report command line
  runs
  `ELECTRON_RUN_AS_NODE=1 <app>/Contents/MacOS/Hecaton <app>/Contents/Resources/app.asar.unpacked/out/cli/report.cjs`.
- `resources/roles/`, the built-in roles, read and watched as files.
- `resources/skills/`, the skills that ship with the app. A session with a
  role gets
  `--plugin-dir <app>/Contents/Resources/app.asar.unpacked/resources/skills`
  ([[claude-code-plugins]], #202). A run from the source folder gets the
  checkout's own `resources/skills/`.
- `node-pty`, whose `spawn-helper` on a Mac, and its conpty binaries on
  Windows, must be real files. Its prebuilt binaries, for `darwin`, `linux`
  and `win32`, each on `x64` and `arm64`, work in Electron as they are, so
  nothing is rebuilt (`npmRebuild: false`).

**Installing on a Mac.** `scripts/install-mac.sh` builds a detached
`origin/main` in a full clone of its own, the build copy, in
`~/Library/Caches/hecaton-build`, and swaps the app into `/Applications`,
closing Hecaton for the swap if it is open and opening it again afterwards.
Its sessions keep running. It does nothing when that commit is already
installed. `--force` builds and installs anyway, and `--no-open` leaves
Hecaton closed. After an install, and when it was installed already, it
installs the `hecaton` command in `~/.local/bin` ([[hecaton-command]]);
`HECATON_BIN_DIR` moves it for a try, as `HECATON_INSTALL_DIR` and
`HECATON_BUILD_DIR` move the app and the build copy.

**Installing on Windows.** `scripts/install-windows.ps1` does the same in
Windows PowerShell 5.1. Its build copy is `%LOCALAPPDATA%\hecaton-build`,
where the file `installed` holds the commit it last installed. When that is
the latest `main` and `Hecaton.exe` is in the install folder, it says
"Already installed" and stops. Otherwise it runs `npm ci` and
`npm run package` in the build copy, closes Hecaton, runs the installer with
`/S /D=%LOCALAPPDATA%\Programs\hecaton`, and opens Hecaton again if it was
open. `-Force` and `-NoOpen` are the PowerShell form of the Mac's flags, and
`Get-Help scripts\install-windows.ps1` shows its usage. Where scripts may
not run, it runs as
`powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1`.
`HECATON_BUILD_DIR` moves the build copy. There is no `HECATON_INSTALL_DIR`
and no `hecaton` command (see Decisions).

- Only a `Hecaton.exe` in the install folder that has a window counts as
  the open app: a report command runs the same exe with no window. The
  script closes it with `CloseMainWindow`, and the app quits when its last
  window closes (`window-all-closed` in `src/main/index.ts`). It waits 20
  seconds, as the Mac script does.
- It runs the installer with `Start-Process` and one argument string, since
  `/D=` must come last and unquoted: a native call from PowerShell would
  quote a path with spaces.
- Every other program gets an argument array, and `Invoke-Checked` fails
  the script when one fails.

## Decisions

- 2026-12-28 (#462): `npm run package` runs `scripts/package.mjs`, which
  runs electron-builder's `cli.js` with the same Node from an argument
  array, so the one script works in `cmd.exe` and on a Mac. Ruled out:
  `node_modules/.bin/electron-builder`, a `.cmd` shim on Windows that Node
  does not start without a shell; and electron-builder's `build()` API,
  which would have meant parsing its command line again to pass arguments
  such as `--win` on.
- 2026-12-28 (#462): the arguments name no platform, since electron-builder
  already builds for its own system, and a flag given after `--` replaces
  that. Ruled out: a platform flag picked from `process.platform`.
- 2026-12-28 (#462): the Windows installer is NSIS, one click, for the
  current user only: no admin rights, and it removes the copy installed
  before. It is not signed. Ruled out here: signing, auto update and WSL,
  which stay in #306.
- 2026-12-28 (#462): `install-windows.ps1` passes the install folder with
  `/D=` every time, so it knows where `Hecaton.exe` is. There is no
  `HECATON_INSTALL_DIR`: the installer removes the earlier install wherever
  it is and writes the shortcuts and the uninstall entry again, so a trial
  install in another folder would replace the real one. The stamp holds
  only the commit, since the folder is fixed. Ruled out: reading the folder
  from the uninstall key in the registry, whose GUID is made from the
  `appId`.
- 2026-12-28 (#462): no `hecaton` command on Windows. The issue was written
  before the command existed, and [[hecaton-command]] is macOS only. A
  Windows command would be an issue of its own.
- 2026-12-28 (#462): the script is written for Windows PowerShell 5.1,
  which comes with Windows, in ASCII only, so 5.1 reads it right with no
  BOM. Ruled out: anything only PowerShell 7 has.

## Gotchas

- An install script builds `origin/main` in its own clone, so it never
  builds what you have in a checkout, and the installed app gets a clean
  number, not `-dev` ([[stack-and-tooling]]).
- `install-windows.ps1` has no automated test, as `install-mac.sh` has
  none: the pre-PR checks also run on a Mac, which has no PowerShell. To run
  it on a Mac by hand, use `pwsh` 7 in Docker from
  `mcr.microsoft.com/dotnet/sdk:9.0`, which has it for arm64, with
  `OS=Windows_NT` and `LOCALAPPDATA` set, since the script reads both, a fake
  `npm`, `node` and installer, and a local `origin`. The official
  `mcr.microsoft.com/powershell` image has no arm64 variant: on Apple silicon
  it gave `exec format error`, and as amd64 under emulation it was killed
  (exit 137). Checked on 2026-12-28 (#462).
- Checked on a Windows 11 PC on 2027-01-01 (#464): `install-windows.ps1`
  closed the open Hecaton, installed 1.2.5 and opened it again. The installer,
  built on the same PC, ran with no "Windows protected your PC". The window
  did not come back in full screen, which is fine. The pre-PR checks on a PC
  are on [[checks-on-windows]].
- A team's event log does not say which build ran the team. To tell, compare
  the times in the log ([[event-log]]), such as that of its `merged` line,
  with when the installed `resources\app.asar` was written: a team that merged
  before that ran on an older build. The log's times are in UTC (#464).

## Known debt

- 2026-12-28 (#567): the installer, run with `/S`, stops every `Hecaton.exe`
  under the install folder, a report command among them, which
  `install-windows.ps1` itself leaves alone. A report an agent runs at that
  moment fails and has to be run again. It is rare, and the agent recovers.
  The swap on a Mac does not do this.
- 2026-12-28 (#567): `package.json` has no `author`, so the Windows exe's
  `CompanyName` is Electron's default, "GitHub, Inc.", and electron-builder
  warns about it. The Mac build warns the same.
- 2026-12-28 (#567): the main-module guard at the end of
  `scripts/package.mjs` is the second copy of the one in
  `scripts/version.mjs`. Two copies are fine.
- 2026-12-28 (#567): `oneClick: true` and `perMachine: false` in
  `electron-builder.yml`'s `nsis` section are electron-builder's defaults,
  written out for the reader. Fine as they are.
- 2026-12-28 (#567): comments in `electron-builder.yml`,
  `scripts/package.mjs` and four end-to-end specs (`e2e/skills.spec.ts`,
  `e2e/planner.spec.ts`, `e2e/review.spec.ts`,
  `e2e/project-roles.spec.ts`) cite `docs/wiki/stack-and-tooling.md` for
  what is now on this page, split off it in #567. [[stack-and-tooling]]
  links here, so they still lead to it ([[repointing-citations]]).
