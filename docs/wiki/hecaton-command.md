---
title: The hecaton command
summary: The `hecaton` terminal command, with which `hecaton .` opens the app on the current folder's project as `code .` opens VS Code, how the macOS install script installs it, how the folder reaches the app whether it is open or not, and how `chooseOpen` picks the project, adds the folder or says it does not exist.
updated: 2027-01-01
---

## What it does

`hecaton <folder>` in a terminal opens Hecaton on the project that holds the
folder (#303). `hecaton .` is the current folder, and a relative folder is
read against the folder the command runs in.

- A folder that is a project's base folder, or inside one (a repo, any
  subfolder, a team's checkout), selects that project.
- Any other folder is added as a project and selected, as picking it with +
  does ([[projects-and-repos]]). A folder in a git repository is added as the
  repository's top folder.
- A folder that does not exist adds nothing, and the window says
  `Cannot open <folder>: the folder does not exist.`
- Plain `hecaton` opens Hecaton and changes nothing.

It works whether Hecaton is open or not, and only selects a project: it
starts no chat, talk or team. `scripts/install-mac.sh` installs it, on macOS
only.

## Where the code is

- `scripts/install-command.sh <app>`: installs the command for the
  `Hecaton.app` at `<app>`, in `~/.local/bin`, or in `HECATON_BIN_DIR` for a
  try. `scripts/install-mac.sh` runs it from `install_command`, after an
  install and on "Already installed".
- `src/main/projects/open-folder.ts`: `openRequestFrom` reads the folder
  from the app's command line, `parseOpenRequest` checks the one a second
  start sent, `requestedFolder` reads a relative folder against the folder
  the command ran in, `readFolderFacts` reads the folder's real path and
  git's top folder, `chooseOpen` decides, pure, and `openFolder` does it.
- `src/main/index.ts`: `folderRequest`, read before the single-instance lock
  and sent with it; `open`, which calls `openFolder` on `second-instance` and
  for this start's own folder once the projects are loaded.
- `src/renderer/src/projects/openFailures.ts`: the module-level subscription
  to `projects.openFailed`, and `onOpenFailed`, through which `ProjectTabs`
  shows its message.
- IPC: the event `projects.openFailed`, `{ message }`, in `src/shared/ipc.ts`.
- Tests: `src/main/projects/open-folder.test.ts`,
  `test/install-command.test.ts` ([[testing]]) and `e2e/open-folder.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**The command.** `install-command.sh` writes a bash script with the app's
path in it, quoted with `printf %q`, so a quote or a `$` in the path is
safe.

- Plain `hecaton` runs `open -a <app>`.
- `hecaton <folder>` makes the folder absolute against `$PWD` and runs
  `open -n -a <app> --args <folder>`. LaunchServices starts a new Hecaton,
  so the app is not the terminal's child, and closing the terminal leaves it
  running.
- `-h` and `--help` print `usage: hecaton [folder]`; more than one folder
  prints it to standard error and exits 2.

**Installing it.** The command has a marker line,
`# Installed by Hecaton's scripts/install-command.sh, which replaces it.`
The script replaces only a `hecaton` that has that line: it writes
`.hecaton.incoming` in the same folder and moves it into place. Any other
`hecaton` is left alone, and the script fails with why; `install-mac.sh`
then goes on without the command. The script says where it put the command,
and says to add the folder to the `PATH` when it is not on it.

**The folder reaches the app.** `openRequestFrom` reads it from
`process.argv` as `{ folder, cwd }`. It skips every argument that starts
with `-`, such as `--user-data-dir=...` and macOS's `-psn_...`. In a start
as `electron <app>` (`process.defaultApp`), such as a run from source or an
end-to-end test, the first argument left is the app's own folder, so the
folder is the one after it.

- **Hecaton is open:** the new start is a second start. It sends the
  request as the single-instance lock's `additionalData` and quits
  ([[stack-and-tooling]]). The open app gets it in `second-instance`, checks
  it with `parseOpenRequest`, since it comes from another process, comes to
  the front with `bringForward` and opens the folder.
- **Hecaton is closed:** the start opens the folder itself, after
  `store.load()` has loaded the projects and the window exists.

**Which project.** `openFolder` reads the facts with `readFolderFacts`, then
`chooseOpen` decides from them and the projects' base folders:

1. A folder that does not exist, or a file, is `missing`, with the message.
   The main process sends `projects.openFailed`, and the tab strip shows it
   in its alert, where the error of a failed + shows ([[project-tabs]]).
2. A folder whose real path is a project's base folder, or inside one, is
   `select` for the nearest: the project with the longest base folder that
   holds it. `holds` compares whole folder names, so `/x/memini-web` is not
   inside `/x/memini`. Base folders are kept as real paths, so a folder
   reached through a link finds its project too.
3. Any other folder is `add`, at git's top folder when it is in a
   repository (`git rev-parse --show-toplevel`, through `run` with an
   argument array, so the folder never reaches a shell).
   Git prints it with `/` on Windows too, so `gitTop` writes it the
   system's way with `resolve` before it is compared (#582).
   `ProjectStore.add` does the rest, as for +: discovery, the folders that
   cannot be used, and the selection.

"Inside a project" is decided on the real path before git's top folder is
used, so a subfolder of a repo in a folder of repos selects that project and
does not add the repo. On macOS `realpath` gives a folder's true letter
case, so a `cd` typed in another case still finds the project.

**The message before the window listens.** A first start given a missing
folder sends `projects.openFailed` while the page loads. The main process
holds it until the page has loaded, but the project tabs subscribe in a
React effect, which may come later ([[restart-and-reload]]). So
`openFailures.ts` subscribes when the page's scripts run, keeps the latest
message, and hands it to `onOpenFailed` when `ProjectTabs` subscribes.

## Decisions

- 2026-12-21 (#303): `hecaton <folder>` selects the nearest project that
  holds the folder, or adds the folder as + would, at git's top folder in a
  repository, and a folder that does not exist adds nothing and says so. It
  only selects: Jacob wants to land on the folder's project, as with
  `code .`. Ruled out: Windows and Linux, a menu item that installs the
  command as VS Code has, and opening a file, an issue or a team from the
  command line.
- 2026-12-21 (#303): the command starts the app with `open -n`, not the
  app's binary. Run from a shell, the binary is the shell's child and gets
  the terminal's environment. A plain `open` without `-n` drops `--args`
  when the app is running. Ruled out: the binary; and macOS's `open-file`
  event through `open -a App <path>`, since `open` refuses a path that does
  not exist before the app hears of it, so the missing-folder message could
  never show.
- 2026-12-21 (#303): a second start sends the folder as the lock's
  `additionalData`, read from its own `process.argv`, with the folder it ran
  in. Ruled out: `second-instance`'s `argv`, which Electron's docs say may be
  reordered and have switches added.
- 2026-12-21 (#303): the installer replaces only a `hecaton` that has its
  marker line, as the issue asks: one it did not install may be someone
  else's.
- 2026-12-21 (#303): the missing-folder message is an event the window keeps
  at module level, not a view the main process keeps. It is a one-off note,
  like +'s error, with nothing for the main process to keep or clear. Ruled
  out: putting it in `ProjectsState`, since the rescans at start save the
  store and would clear it at once, or it would need clearing by hand.
- 2026-12-21 (#303): a file counts as no folder. Opening files is out of
  scope, and a file added as a project would only list "The folder does not
  exist".

## Gotchas

- A check by hand of the command must not start `/Applications/Hecaton.app`
  or a packaged build: they share the installed app's data folder and lock,
  so a second start would hand the folder to the Hecaton you are using. #303
  checked that the app is not tied to the terminal with a build from source,
  on a data folder of its own, its window never shown and the fakes on the
  `PATH`, started from a shell that then exited:
  `open -n -g -a node_modules/electron/dist/Electron.app --env HECATON_E2E=1 --env SHELL=<fake login shell> --env PATH=<fakes>:/usr/bin:/bin --args <repo root> --user-data-dir=<temp folder> <folder>`.
  The app kept running with parent PID 1 and no tty.
- Any argument after the app folder that does not start with `-` is read as
  a folder to open, also in an end-to-end launch ([[end-to-end-helpers]]).

## Known debt

- 2026-12-21 (#521): the missing-folder message stays in the tab strip after
  a later `hecaton <folder>` that works, until the next +, remove or move
  (`ProjectTabs` in `src/renderer/src/projects/ProjectTabs.tsx`). The error
  of a failed + does the same.
- 2026-12-21 (#521): when `ProjectStore.add` throws for a folder from the
  command line, such as a failed discovery or save, `open` in
  `src/main/index.ts` only logs it to the console. A failed + shows its error
  in the tab strip. Rare.
- 2026-12-21 (#521): `install_command` in `scripts/install-mac.sh` runs the
  `install-command.sh` of the checkout the script runs in, not the one in the
  build copy of `main` (`$src`) that it builds the app from. No harm while
  both come from the same checkout.
- 2026-12-21 (#521): two copies, fine at two: the directory check of
  `readFolderFacts` in `src/main/projects/open-folder.ts` repeats
  `isDirectory` in `src/main/projects/discovery.ts`, and its `gitTop` repeats
  the `git` helper there. A third makes a `tech-debt` issue.
