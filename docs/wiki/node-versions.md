---
title: Node versions
summary: Which Node runs the checks and the build, which runs the app and the agent commands in it, what the agent commands are built for, which Node each Electron embeds, and how to move the pin.
updated: 2027-01-01
---

## What it does

Hecaton has three Nodes, and they are not the same version. The checks and
the build run on the Node pinned in `.tool-versions`, on the Mac and on a
Windows PC alike ([[checks-on-windows]]). The app runs on the Node built
into Electron, whatever Node is on the `PATH`. The agent commands are built
for a Node older than both, so they run on either.

## Where the code is

- `.tool-versions`: the pin, `nodejs 26.15.1`, which mise reads on the Mac.
- `package.json`: the same pin as `engines.node` (`>=26.15.1 <27`), its
  types as `@types/node` (`^26.6.12`), and `electron`, whose version in
  `package-lock.json` decides the app's own Node.
- `.npmrc`: sets no `engine-strict` (Gotchas).
- `vite.cli.config.mts`: `target: 'node22'`, what the agent commands are
  built for ([[building-agent-commands]]).
- `src/main/index.ts`: `reportRuntime`, which runs the agent commands with
  `node` in development and with the app's own binary in Node mode when
  packaged ([[report-command]]).
- `tsconfig.node.json`: `"types": ["node"]`, so `src/main/`, `src/cli/` and
  the tests type-check against the top-level `@types/node`.
- `README.md`: "Install Node 26" in the Mac steps and "Node 26" in the
  Windows list.

## How it works

**Which Node runs what.**

| Node | Runs | Set by |
| --- | --- | --- |
| The pin, 26.15.1 | The pre-PR checks, `npm ci` and the build. In development also the agent commands, with the `node` on the `PATH`, which is the pin where mise put it there | `.tool-versions` and `engines.node` |
| Electron's own, 24.23.0 in Electron 45.7.0 | The app's main process, and in a packaged app the agent commands, as `ELECTRON_RUN_AS_NODE=1 <app binary> <script>` | The `electron` version in the lockfile |
| `node22` | Not a Node that runs: what the agent commands are built for, the oldest Node they may meet | `target` in `vite.cli.config.mts` |

The installed app never uses the Node on the `PATH`. Which Node each
Electron embeds, on 2027-01-01 (#584):

| Electron | Node inside | Status |
| --- | --- | --- |
| 45.7.0, in the lockfile | 24.23.0 | stable |
| 45.8.3 | 24.24.0 | latest stable |
| 46.0.0-beta.9 | 26.15.1 | beta only |

So the app moves to Node 26 when it moves to Electron 46. The build target of
the agent commands moves with Electron, not with the pin: it stays at or
below the Node of the Electron the app ships.

**To move the pin**, change `.tool-versions`, `engines.node` and
`@types/node` in `package.json`, and the README's Node version in its Mac and
Windows install steps. Then, on the new Node, run
`npm install --package-lock-only --ignore-scripts`, so the lockfile moves
only `@types/node` and its `undici-types` (#584). Electron keeps its own
`@types/node`, nested under `node_modules/electron/`, for the Node it embeds.
Run the full pre-PR checks on the new Node, since a new `@types/node` can
break the typecheck, as 26 did with `PlatformPath` ([[full-paths]]).

## Decisions

- 2027-01-01 (#584): the checks and the build run on Node 26.15.1, the newest
  26 and the one Electron 46 embeds, because Jacob's Windows PC runs Node 26
  and the Mac and the PC should build and test on the same major version.
  The pin need not move again when the app moves to Electron 46. Ruled out:
  the PC's 26.13.0, since the PC moves to the pin by hand.
- 2027-01-01 (#584): the app's own Node stays on Electron 45's Node 24 for
  now. Node 26 needs Electron 46, still a beta, and Jacob builds this repo
  with the installed app, so the move waits for a stable Electron 46, in an
  issue of its own that moves the agent commands' target to `node26` in the
  same pull request. Ruled out: moving the target with the pin, since a
  packaged app runs the commands on Electron's Node, older than the pin.

## Gotchas

- **A Node outside `engines.node` only warns.** `.npmrc` sets no
  `engine-strict`, so `npm ci` on such a Node, as on the PC's 26.13.0,
  prints `EBADENGINE` and goes on, and the checks still run. Look for the
  warning before you trust a run.
- **The types are the pin's, the app's Node is Electron's.** `@types/node`
  26 lets `src/main/` and `src/cli/` type-check a Node API that a packaged
  app, on Electron 45's Node 24, does not have. A new Node API there must be
  in the Node of the Electron the app ships. The typecheck does not catch
  it, and in an agent command it even works in development, where the
  command runs on the pin.
- **The target only lowers syntax.** `target: 'node22'` makes Vite write
  syntax Node 22 reads; it adds no missing API.

## Known debt

Nothing yet.
