---
title: Stack and tooling
summary: The tools the app is built with, the React Compiler lint rules in the window and the way through them, how the macOS app is packaged and installed, one Hecaton at a time and what a second start hands the open one, how its version, the base in `package.json` plus a count of merges, is worked out from git, and its MIT licence, with `"private": true` kept.
updated: 2026-12-27
---

## What it does

Hecaton is an Electron app in TypeScript (decision 16, see [[decisions]]),
built with electron-vite and packaged with electron-builder as an app for
the Mac that builds it. Its version goes up by one on every merge to `main`,
so you can tell which build you are running. It is MIT licensed.

## Where the code is

- `package.json`: the scripts, the dependencies, the Node version range
  (`engines`), the base version, the licence (`"license": "MIT"`) and
  `"private": true`. `package-lock.json` is committed.
- `LICENSE`: the MIT licence. `README.md` ends with a Licence section that
  links it.
- `.tool-versions`: the Node version. `.npmrc`: peer dependencies are
  installed and locked.
- `tsconfig.base.json`, `tsconfig.node.json`, `tsconfig.web.json`:
  TypeScript, strict.
- `eslint.config.mjs`, `.prettierrc.yaml`, `.prettierignore`,
  `.editorconfig`: lint and format. For `src/renderer/`, ESLint has
  `eslint-plugin-react-hooks` 7 with its recommended rules, which include
  the React Compiler's (see Gotchas).
- `electron.vite.config.ts`: the build of the main process, the preload
  script and the window, with the Content Security Policy ([[security]]) and
  the version.
- `vite.cli.config.mts`: the build of the agent commands ([[building-agent-commands]]).
- `vitest.config.mts`, `playwright.config.ts`: the tests ([[testing]]).
- `electron-builder.yml`: the macOS app. `build/icon.png`: its icon.
- `scripts/install-mac.sh`: builds the latest `main` and installs it, then
  the `hecaton` command with `scripts/install-command.sh`
  ([[hecaton-command]]).
- `src/main/index.ts`: the single-instance lock, `requestSingleInstanceLock`,
  and `second-instance`.
- `scripts/version.mjs`: works out the version. `scripts/version.d.mts`: its
  types. `test/version.test.ts`: its tests, against temporary repositories.
- `src/main/env.d.ts`: declares `__APP_VERSION__`.
- `.github/workflows/ci.yml`: runs only when started by hand (#158).

## How it works

| Area | Choice |
| --- | --- |
| App shell | Electron |
| Language | TypeScript, strict |
| Build | electron-vite, and Vite for the agent commands |
| Window | React. Each part keeps its state in React hooks, from the main process's events and requests ([[architecture]]). |
| Terminal | `@xterm/xterm` in the window, `node-pty` in the main process |
| Markdown | `mdast-util-from-markdown` with GFM, drawn by the app's own renderer ([[security]]) |
| Validation | zod, for what the app reads: requests from the window, its own files, the event log and `gh`'s output |
| Tests | Vitest for unit and integration, Playwright for end-to-end ([[testing]]) |
| Lint and format | ESLint, Prettier |
| Packages | npm with a committed lockfile, Node pinned in `.tool-versions` |
| Packaging | electron-builder, an app for this Mac, ad hoc signed |
| Licence | MIT, never published to npm (`"private": true`) |
| CI | None on GitHub (#158): the worker runs the pre-PR checks in `CLAUDE.md` before every push ([[testing]]) |
| Git | 2.38 or later, for the trial merge ([[checkout-slots]]) |

**The macOS app.** `npm run package` builds `Hecaton.app` for the Mac's own
processor into `dist/`: `dist/mac-arm64/` on Apple silicon, `dist/mac/` on
Intel. It is ad hoc signed, not signed with a developer identity or
notarised, so it runs on the Mac that built it. Four things are unpacked next
to the app archive, `app.asar.unpacked`, so they are real files. In
`src/main/index.ts` one local function, `unpacked(path)`, turns the path of
the first three into its unpacked form, and leaves a path that is not inside
the archive as it is, so a run from the source folder reads the checkout's
own files (#399):

- `out/cli/`, the agent commands. A brief's report command line runs
  `ELECTRON_RUN_AS_NODE=1 <app>/Contents/MacOS/Hecaton <app>/Contents/Resources/app.asar.unpacked/out/cli/report.cjs`.
- `resources/roles/`, the built-in roles, read and watched as files.
- `resources/skills/`, the skills that ship with the app. A session with a
  role gets
  `--plugin-dir <app>/Contents/Resources/app.asar.unpacked/resources/skills`
  ([[claude-code-plugins]], #202). A run from the source folder gets the
  checkout's own `resources/skills/`.
- `node-pty`, whose `spawn-helper` must be a real executable. Its prebuilt
  binaries work in Electron as they are, so nothing is rebuilt.

**One Hecaton at a time.** `app.requestSingleInstanceLock` in
`src/main/index.ts` takes a lock per data folder, so a run from source, on
`Hecaton Dev/` or its own `--user-data-dir`, never takes the installed app's
([[data-on-disk]]). A second start on the same data folder sends what it was
given as the lock's `additionalData`, the folder of `hecaton <folder>` and
the folder it ran in, or nothing, and quits. It returns at
`if (!primary) return` in `app.whenReady` before it makes a store, a service
or a window, so it touches no project. The open app gets the data in
`second-instance`, brings its window to the front with `bringForward`, and
opens the folder ([[hecaton-command]]).

**Installing.** The README says how to install the app. `scripts/install-mac.sh`
does it in one step: it builds a detached `origin/main` in a full clone of
its own, in `~/Library/Caches/hecaton-build`, and swaps the app into
`/Applications`, closing Hecaton for the swap if it is open and opening it
again afterwards. Its sessions keep running. It does nothing when that commit
is already installed. After an install, and when it was installed already, it
installs the `hecaton` command in `~/.local/bin` ([[hecaton-command]]);
`HECATON_BIN_DIR` moves it for a try, as `HECATON_INSTALL_DIR` and
`HECATON_BUILD_DIR` move the app and the build copy.

**The version (#142)** is the base in `package.json` with a count added to
its last number. The base is `1.1.0` since #336, so `main` builds as
`1.1.<n>`. `<n>` counts the commits on `main`'s first-parent history since
the commit that last changed the version in `package.json`. `main` takes only
squash merges, so each merge is one commit: the merge that set `1.1.0` is
`1.1.0`, the next merge `1.1.1`.

- **To change the base**, to `1.2.0` or `2.0.0`, change the version in
  `package.json`, and the two root `"version"` fields of `package-lock.json`
  with it (the top one and the one under `packages[""]`), as `npm version`
  keeps them in step. The count starts again from the merge that lands it.
  Only the top-level `"version"` line of `package.json` counts, indented by
  two spaces as Prettier writes it, so a `"version"` key nested deeper never
  resets the count, and the lockfile's fields never touch it.
- **A commit on `main`**, with no changes to the files git tracks, gets the
  base plus `<n>`, such as `1.1.12`. `main` is `origin/main`, or the local
  `main` in a repo without an origin.
- **A build off `main`**, such as a branch, a worktree or a run from source
  with changes to tracked files, gets the version of the newest commit on
  `main` in its history, then `-dev`: `1.1.12-dev`. The base is read at that
  commit too, so a branch that changes the base still shows `main`'s version
  until it is merged.
- **No history**, such as a shallow checkout, a folder that is not a repo or
  no `main`: the base from `package.json` with `-dev`, such as `1.1.0-dev`.
  The build does not fail.

`scripts/version.mjs` prints the version and nothing else. It runs in the
build tooling, never in the app, so it runs `git` itself, with an argument
array. `electron.vite.config.ts` gives the version to the main process as the
build constant `__APP_VERSION__`, which `app.getInfo` returns instead of
`app.getVersion()`, so a run from source and the end-to-end tests have it
too. `npm run package` passes it to electron-builder
(`-c.extraMetadata.version=...`), so the installed app's version in Finder,
in `Info.plist` (`CFBundleShortVersionString`) and from `app.getVersion()` is
the same number.

**The licence (#549)** is MIT, in three places: `LICENSE` holds the MIT text
with the line `Copyright (c) 2026 Jacob Fredsøe`, `package.json` says
`"license": "MIT"`, and the README's last section, "Licence", links the file.
npm writes the same field into the root entry of `package-lock.json`, the one
under `packages[""]`. `package.json` keeps `"private": true`, so `npm publish`
refuses the package: the repo can be public on GitHub without the app being
on npm.

## Decisions

- Electron with TypeScript throughout (decision 16). See [[decisions]].
- 2026-12-11 (#1): npm, not Bun, because `node-pty` is a native module that
  must work in Electron, and the Electron tooling assumes npm.
- 2026-12-12 (#142): the version is worked out from git when the app is
  built, so nothing but a change of the base in `package.json` is needed.
  Ruled out: tags, and a bot that pushes to `main`.
- 2026-12-13 (#158): no CI on GitHub. The pre-PR checks run before every
  push, and running them again on GitHub only used up Actions minutes. The
  workflow stays, started by hand, and runs on Linux.
- 2026-12-16 (#336): the base is `1.1.0`, for the roles round: teams with
  a taskmaster, a planner and a librarian, the wiki, and the skills that ship
  with the app (#211, #212, #213, #219, #220). The two root `"version"`
  fields of `package-lock.json` move with the base, as `npm version` would
  move them. Ruled out: leaving the lockfile at the old base. The count would
  not change, but the lockfile would be the one file that disagrees with
  `package.json`.
- 2026-12-27 (#549): Hecaton is MIT licensed, so its code is not all rights
  reserved once the repo is made public. The switch itself is Jacob's. The
  copyright line is the one of the MIT licences of fredsoe-io/memini and
  fredsoe-io/math-runner, and `LICENSE` is copied from memini's. Ruled out:
  removing `"private": true` with it, since making the repo public is not
  publishing it to npm.

## Gotchas

- **The React Compiler lint rules** (`eslint-plugin-react-hooks` 7, in
  `src/renderer/`) are errors, so `npm run lint` (`eslint .`) fails on some
  code that runs fine; a warning does not fail it. Checked with 7.1.1 on
  2026-12-20 (#485), by linting small hooks from standard input with
  `npx eslint --stdin --stdin-filename src/renderer/src/projects/probe.tsx`,
  which writes no file:
  - `react-hooks/immutability` refuses a write to a DOM element a hook is
    given as an argument: `function useReveal(row: HTMLDivElement | null)`
    with `row.scrollLeft = to` gives "This value cannot be modified". A
    write through a ref passes, whether the hook is given the ref or makes
    it with its own `useRef`, as `useTabScroll` does ([[project-tabs]]).
  - `react-hooks/set-state-in-effect` refuses a `setState` called straight
    in an effect with a value that is not read from the page, such as
    `setWidth(1)`, with or without dependencies. A value measured from a
    ref, such as `setWidth(ref.current.scrollWidth)`, is let through, and so
    is a `setState` in an observer's callback, such as a `ResizeObserver`'s.
  - A `setState` in an effect with no dependencies gets the
    `react-hooks/exhaustive-deps` warning, which does not fail the lint.
- `scripts/install-mac.sh` builds `origin/main` in its own clone, so it
  never builds what you have in a checkout, and the installed app gets a
  clean number, not `-dev`.
- A shallow checkout, as CI makes, has no history to count, so its build is
  the base with `-dev`, such as `1.1.0-dev`, whatever `main` is.
- The comments in `scripts/version.mjs` keep `1.0.0` as their worked
  example (#336). It still describes the rule, and is not the base: the base
  is only in `package.json`.
- **A change of licence** changes every place in "The licence" above, the
  lockfile's field too. `npm install --package-lock-only` brings the
  lockfile in step, so `npm ci` agrees with `package.json`.

## Known debt

- 2026-12-27 (#551): the README's heading says "Licence", the British
  spelling the wiki uses, and the file is `LICENSE`, as the MIT template
  names it. The reviewer found that fine as it is.
- 2026-12-21 (#512): `npm run build` in a step of `git bisect run` still
  runs `scripts/version.mjs` with `GIT_DIR` set, since only the tests drop
  it ([[testing]]). The script only reads, and it reads the same repository,
  so it does no harm.
