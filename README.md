# Hecaton

A desktop app that runs Claude Code sessions on your issues. Pick an issue and
Hecaton starts a team of agents on it, by default a taskmaster that leads it, a
worker, a reviewer and a librarian, and a planner when the taskmaster asks for
one. It shows each in a terminal
inside the app, tells you when one of them needs you, and merges the pull
request once it is approved and green.

![The Hecaton window, with demo data: a team at work on an issue on the left, its worker's terminal in the middle and the project's issues on the right](docs/images/window.png)

The name is short for the Hecatoncheires, the hundred-handed giants of Greek
myth: many hands on the work at once.

## How you use it

1. **Add a project.** Press **+** at the top of the window and choose a
   folder. It is either a clone of a GitHub repo, or a folder that holds
   clones, one or more, as its direct subfolders: Hecaton looks one level
   down, not deeper. Each repo needs its `origin` on github.com. The box above
   the issue list shows the repos found, and any folder that cannot be used,
   with the reason.
2. **Write the work down as issues.** Hecaton works on the GitHub issues of
   the project's repos, all of them in one list. Write them on GitHub, or
   start a chat with **Generalist** in the agent bar and ask Claude to file
   them. A `Blocked by #12` line in an issue's body makes it wait until #12
   is closed.
3. **Start a team on an issue.** Select an issue and press **Start**. By
   default the team is a taskmaster that leads it and can bring in a planner,
   a worker that makes the change and opens a pull request, a reviewer that
   reviews it, and a librarian that writes what the issue taught in the
   project's wiki. **Clarify** first starts a planner that asks you about the
   issue. Each agent runs in a terminal in the window, and Hecaton tells you
   when one needs you.
4. **Merge.** Once the pull request is approved and its checks pass, press
   **Merge**, or turn on auto-merge in the project's settings.

One team runs at a time by default, and the rest wait in a queue: **Teams at
once** in the project's settings allows up to 8. **Auto queue**, at the top
of the issue list, queues every open issue a team can take, new ones too.

## Status

Hecaton builds itself: the beta was reached on 2026-12-12 (#27). Progress is in
the issues.

## Documents

- [`docs/wiki/index.md`](docs/wiki/index.md): the wiki, what the app does and why
- [`docs/design.md`](docs/design.md): leads from each section of the old design to the wiki pages that hold it
- [`CLAUDE.md`](CLAUDE.md): conventions and checks for working in this repo

## Requirements

- macOS, or Windows
- [Claude Code](https://claude.com/claude-code), signed in. Every agent is a
  Claude Code background session.
- The GitHub CLI `gh`, signed in, and set up as git's login for GitHub with
  `gh auth setup-git`, so the agents can push their branches
- git
- Node 26, 26.15.1 or later, to build Hecaton (the version is in
  `.tool-versions`)

A project's repos must be on GitHub, and your `gh` account must be able to
push to them ([How you use it](#how-you-use-it)).

## Install

### With Claude Code

Claude Code can install Hecaton for you. Start `claude` in a terminal and ask:

```text
Install Hecaton for me: follow the steps for Claude in https://github.com/jacobfredsoee/hecaton#steps-for-claude
```

#### Steps for Claude

Go through these in order. Check each step first, and skip what is already
done. Signing in happens in a browser, so only the person can do it: ask them
to run the sign-in command themselves (in Claude Code, typed after `!`, such
as `! gh auth login`) and wait until they have.

1. **The system.** Hecaton installs on macOS and on Windows only. On any
   other system, stop and say so. On Windows, run the commands in
   PowerShell.
2. **git.** Check with `git --version`. If it is missing, install it: on a
   Mac with `xcode-select --install` (the person confirms a dialog) or
   `brew install git`, on Windows with `winget install --id Git.Git -e`.
3. **gh.** Check with `gh --version`. If it is missing, install it: on a Mac
   with `brew install gh` or the installer from https://cli.github.com, on
   Windows with `winget install --id GitHub.cli -e`.
4. **gh signed in.** `gh auth status` must show an account signed in to
   github.com. If it does not, the person runs `gh auth login`. Then run
   `gh auth setup-git`, so that `git push` uses the same sign-in.
5. **Claude Code.** `claude --version` must work, and `claude auth status`
   must show that it is signed in. If it is not, the person runs
   `claude auth login`. On Windows, `where.exe claude` must list a
   `claude.exe`. A `claude.cmd`, from an install with npm, is one Hecaton
   cannot run: install Claude Code with its native installer,
   `irm https://claude.ai/install.ps1 | iex`.
6. **Node 26.** `node --version` must print 26.15.1 or a later 26. If it
   does not, install Node 26 with the version manager the person already
   uses, such as mise, asdf, nvm, fnm or Volta, or with the Node 26 installer
   from https://nodejs.org. Node is needed only to build Hecaton.
7. **The code.** Use a clone of this repo if the person has one. If not,
   ask where to put it and run
   `git clone https://github.com/jacobfredsoee/hecaton.git` there.
8. **Build and install.** In the clone, on a Mac run `scripts/install-mac.sh`,
   on Windows run
   `powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1`.
   Never with `sudo` or as administrator. The build takes a few minutes.
9. **Check.** On a Mac, `/Applications/Hecaton.app` and
   `~/.local/bin/hecaton` must exist; if `~/.local/bin` is not on the PATH,
   tell the person, since the `hecaton` command needs it. On Windows,
   `%LOCALAPPDATA%\Programs\hecaton\Hecaton.exe` must exist.
10. **Hand over.** Open Hecaton (`open /Applications/Hecaton.app` on a Mac)
    and tell the person to add a project with **+**: a clone of a GitHub
    repo they can push to, or a folder whose direct subfolders are such
    clones. Point them to "How you use it" above for what comes next. When a
    project is first selected, Hecaton checks
    `claude`, `gh` and `git` itself and names anything missing at the top of
    the agents pane. To update Hecaton later, run the same script again.

### On a Mac

Hecaton is built on your own Mac, for its own processor. It is not signed
with a developer identity yet. Install Node 26 first (the version is in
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
only, so it needs no admin rights. The installer is not signed yet. Hecaton
1.2.5 was checked by hand on a Windows 11 PC (#464).

Install these first, in this order:

1. Git for Windows. Claude Code on Windows needs its Git Bash.
2. The GitHub CLI `gh`, and sign in. Then run `gh auth setup-git`, so that
   `git push` uses the same sign-in.
3. Claude Code, from its native installer, and sign in. Not from npm: that
   gives a `claude.cmd`, which Hecaton cannot run.
4. Node 26 (the version is in `.tool-versions`).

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
