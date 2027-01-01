# Hecaton

A desktop app that runs Claude Code sessions on your issues. Pick an issue and
Hecaton starts a team of agents on it, by default a taskmaster that leads it, a
planner, a worker, a reviewer and a librarian. It shows each in a terminal
inside the app, tells you when one of them needs you, and merges the pull
request once it is approved and green.

![The Hecaton window, with demo data: a team at work on an issue on the left, its worker's terminal in the middle and the project's issues on the right](docs/images/window.png)

The name is short for the Hecatoncheires, the hundred-handed giants of Greek
myth: many hands on the work at once.

## Status

Hecaton builds itself: the beta was reached on 2026-12-12 (#27). Progress is in
the issues.

## Documents

- [`docs/wiki/index.md`](docs/wiki/index.md): the wiki, what the app does and why
- [`docs/design.md`](docs/design.md): leads from each section of the old design to the wiki pages that hold it
- [`CLAUDE.md`](CLAUDE.md): conventions and checks for working in this repo

## Requirements

- macOS, or Windows
- [Claude Code](https://claude.com/claude-code), signed in
- The GitHub CLI `gh`, signed in
- git

## Install

### On a Mac

Hecaton is built on your own Mac, for its own processor. It is not signed
with a developer identity yet. Install Node 24 first (the version is in
`.tool-versions`).

**The short way.** In a checkout:

```sh
scripts/install-mac.sh
```

It fetches the latest `main` from GitHub, builds it, and replaces
`/Applications/Hecaton.app`. Run it again whenever `main` has moved. It does
nothing when the latest commit is already installed.
The status bar at the bottom of the window shows the version you are running,
such as `Hecaton 1.2.12`: the base `1.2.0` from `package.json`, with the last
number going up by one on every merge to `main` since the base was set. The
base is 1.2 since Hecaton also builds and runs on Windows.

- The build happens in a copy of the repo that belongs to the script
  (`~/Library/Caches/hecaton-build`), so it never touches a checkout that you
  or an agent is working in. It is safe to run while pairs are working.
- If Hecaton is open, it is closed for the swap and opened again afterwards.
  Its sessions keep running in the meantime.
- `--force` builds and installs even if that commit is already installed, and
  `--no-open` leaves Hecaton closed afterwards.
- It also installs the `hecaton` command in `~/.local/bin`. `hecaton .` in a
  terminal opens Hecaton on the project that folder belongs to, as `code .`
  opens VS Code, and adds the folder as a project when it is not one yet. It
  replaces only a `hecaton` it installed itself.

**By hand.**

1. In a checkout:

   ```sh
   npm ci
   npm run package
   ```

   This builds `dist/mac-arm64/Hecaton.app` on Apple silicon, or
   `dist/mac/Hecaton.app` on an Intel Mac.

2. Copy it to Applications, replacing any older copy:

   ```sh
   rm -rf /Applications/Hecaton.app
   cp -R dist/mac-arm64/Hecaton.app /Applications/
   ```

3. Open it from Finder or the Dock. A copy you built and copied on the same Mac
   opens straight away. A copy that came from somewhere else, such as a
   download or AirDrop, is quarantined: macOS says it cannot check the app for
   malicious software. Choose **Done**, then open **System Settings → Privacy &
   Security**, find "Hecaton was blocked" near the bottom, choose **Open
   Anyway**, and confirm. After that it opens like any other app.

To get the `hecaton` command after an install by hand, run
`scripts/install-command.sh /Applications/Hecaton.app`.

Hecaton finds `claude`, `gh` and `git` through your login shell, so it works
from the Dock too.

### On Windows

Hecaton is built on your own PC, as an installer that installs it for you
only, so it needs no admin rights. The installer is not signed yet. Running
Hecaton on a Windows PC is new, and is still being checked (#464).

Install these first, in this order:

1. Git for Windows. Claude Code on Windows needs its Git Bash.
2. The GitHub CLI `gh`, and sign in. Then run `gh auth setup-git`, so that
   `git push` uses the same sign-in.
3. Claude Code, from its native installer, and sign in. Not from npm: that
   gives a `claude.cmd`, which Hecaton cannot run.
4. Node 24 (the version is in `.tool-versions`).

Hecaton runs `claude`, `gh` and `git` from the PATH Windows gives it, so they
must be on it.

**The short way.** In a checkout, in PowerShell:

```powershell
scripts\install-windows.ps1
```

Where Windows does not let scripts run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

It fetches the latest `main` from GitHub, builds it, and installs it in
`%LOCALAPPDATA%\Programs\hecaton`, replacing the copy installed before. Run it
again whenever `main` has moved. It does nothing when the latest commit is
already installed.

- The build happens in a copy of the repo that belongs to the script
  (`%LOCALAPPDATA%\hecaton-build`), so it never touches a checkout that you or
  an agent is working in.
- If Hecaton is open, it is closed for the install and opened again
  afterwards. Its sessions keep running in the meantime.
- `-Force` builds and installs even if that commit is already installed, and
  `-NoOpen` leaves Hecaton closed afterwards.
- There is no `hecaton` command on Windows.

**By hand.**

1. In a checkout:

   ```powershell
   npm ci
   npm run package
   ```

   This builds the installer, `dist\Hecaton Setup <version>.exe`.

2. Run it. It asks nothing: it installs Hecaton in
   `%LOCALAPPDATA%\Programs\hecaton`, replacing the copy installed before,
   and opens it.

An installer that came from somewhere else, such as a download, makes Windows
say "Windows protected your PC". Choose **More info**, then **Run anyway**.

### Either way

Only one Hecaton runs at a time: opening it again brings its window forward.
Quitting it leaves its sessions running.

## Licence

Hecaton is released under the MIT licence. See [`LICENSE`](LICENSE).
