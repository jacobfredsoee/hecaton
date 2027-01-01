---
title: Stack and tooling
summary: The tools the app is built with, the React Compiler lint rules in the window and the way through them, one Hecaton at a time and what a second start hands the open one, how its version, the base in `package.json` plus a count of merges, is worked out from git, and its MIT licence, with `"private": true` kept.
updated: 2027-01-01
---

## What it does

Hecaton is an Electron app in TypeScript (decision 16, see [[decisions]]),
built with electron-vite and packaged with electron-builder for the system
that builds it, a Mac or Windows ([[packaging-and-installing]]). Its version
goes up by one on every merge to `main`, so you can tell which build you are
running. It is MIT licensed. Which Node runs what is on [[node-versions]].

## Where the code is

- `package.json`: the scripts, the dependencies, the Node version range
  (`engines`), the base version, the licence (`"license": "MIT"`) and
  `"private": true`. `package-lock.json` is committed.
- `LICENSE`: the MIT licence. `README.md` ends with a Licence section that
  links it.
- `.tool-versions`: the pinned Node ([[node-versions]]). `.npmrc`: peer
  dependencies are installed and locked.
- `tsconfig.base.json`, `tsconfig.node.json`, `tsconfig.web.json`:
  TypeScript, strict.
- `eslint.config.mjs`, `.prettierrc.yaml`, `.prettierignore`,
  `.editorconfig`: lint and format. For `src/renderer/`, ESLint has
  `eslint-plugin-react-hooks` 7 with its recommended rules, which include
  the React Compiler's (see Gotchas).
- `.gitattributes`: every text file LF on every system, images binary, so
  `format:check` passes on a Windows PC too ([[checks-on-windows]]).
- `electron.vite.config.ts`: the build of the main process, the preload
  script and the window, with the Content Security Policy ([[security]]) and
  the version.
- `vite.cli.config.mts`: the build of the agent commands ([[building-agent-commands]]).
- `vitest.config.mts`, `playwright.config.ts`: the tests ([[testing]]).
- `electron-builder.yml`, `scripts/package.mjs` and the install scripts:
  packaging and installing, on [[packaging-and-installing]].
- `src/main/index.ts`: the single-instance lock, `requestSingleInstanceLock`,
  and `second-instance`.
- `scripts/version.mjs`: works out the version. `scripts/version.d.mts`: its
  types. `test/version.test.ts`: its tests, against temporary repositories.
- `src/main/env.d.ts`: declares `__APP_VERSION__`.
- `.github/workflows/ci.yml`: runs only when started by hand (#158), on
  Linux ([[checks-on-linux]]).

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
| Packages | npm with a committed lockfile, Node pinned in `.tool-versions` ([[node-versions]]) |
| Packaging | electron-builder: an app for a Mac, ad hoc signed, or an installer for Windows, not signed ([[packaging-and-installing]]) |
| Licence | MIT, never published to npm (`"private": true`) |
| CI | None on GitHub (#158): the worker runs the pre-PR checks in `CLAUDE.md` before every push ([[testing]]) |
| Git | 2.38 or later, for the trial merge ([[checkout-slots]]) |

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

**The version (#142)** is the base in `package.json` with a count added to
its last number. The base is `1.2.0` since #572, so `main` builds as
`1.2.<n>`. `<n>` counts the commits on `main`'s first-parent history since
the commit that last changed the version in `package.json`. `main` takes only
squash merges, so each merge is one commit: the merge that set `1.2.0` is
`1.2.0`, the next merge `1.2.1`.

- **To change the base**, to `1.3.0` or `2.0.0`, change the version in
  `package.json`, and the two root `"version"` fields of `package-lock.json`
  with it (the top one and the one under `packages[""]`), as `npm version`
  keeps them in step. The count starts again from the merge that lands it.
  Only the top-level `"version"` line of `package.json` counts, indented by
  two spaces as Prettier writes it, so a `"version"` key nested deeper never
  resets the count, and the lockfile's fields never touch it.
- **A commit on `main`**, with no changes to the files git tracks, gets the
  base plus `<n>`, such as `1.2.12`. `main` is `origin/main`, or the local
  `main` in a repo without an origin.
- **A build off `main`**, such as a branch, a worktree or a run from source
  with changes to tracked files, gets the version of the newest commit on
  `main` in its history, then `-dev`: `1.2.12-dev`. The base is read at that
  commit too, so a branch that changes the base still shows `main`'s version
  until it is merged.
- **No history**, such as a shallow checkout, a folder that is not a repo or
  no `main`: the base from `package.json` with `-dev`, such as `1.2.0-dev`.
  The build does not fail.

`scripts/version.mjs` prints the version and nothing else. It runs in the
build tooling, never in the app, so it runs `git` itself, with an argument
array. `electron.vite.config.ts` gives the version to the main process as the
build constant `__APP_VERSION__`, which `app.getInfo` returns instead of
`app.getVersion()`, so a run from source and the end-to-end tests have it
too. `npm run package` passes it to electron-builder through
`scripts/package.mjs` (`-c.extraMetadata.version=...`,
[[packaging-and-installing]]), so the installed app's version in Finder, in
`Info.plist` (`CFBundleShortVersionString`), in the Windows installer's name
and from `app.getVersion()` is the same number.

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
- 2026-12-16 (#336): the base became `1.1.0`, for the roles round: teams with
  a taskmaster, a planner and a librarian, the wiki, and the skills that ship
  with the app (#211, #212, #213, #219, #220). The two root `"version"`
  fields of `package-lock.json` move with the base, as `npm version` would
  move them. Ruled out: leaving the lockfile at the old base. The count would
  not change, but the lockfile would be the one file that disagrees with
  `package.json`.
- 2027-01-01 (#572): the base is `1.2.0`, because Hecaton now also builds and
  installs on Windows (#459 to #463, #563). Ruled out: waiting for the
  Windows hand check (#464). With the bump first, the build checked there was
  a 1.2.x, 1.2.5, and what a check finds is fixed in 1.2.x.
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
- **Do not run `npm run lint` while `npm run build` runs.** The build writes a
  temporary `electron.vite.config.ts.*.mjs` in the repo's top folder, and
  ESLint crashed with `ENOENT` when it vanished (#581).
- A shallow checkout, as CI makes, has no history to count, so its build is
  the base with `-dev`, such as `1.2.0-dev`, whatever `main` is.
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
