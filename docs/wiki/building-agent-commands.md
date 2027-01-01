---
title: Building and running the agent commands
summary: How the agent commands and the status line command are built from src/cli/ into entry files and shared chunks, shipped in the packaged app, run from the command lines the app writes with their allow rules, and tested as built.
updated: 2027-01-01
---

## What it does

The agent commands ([[agent-commands]]) and the status line command
([[claude-code-status-line]]) are TypeScript in `src/cli/`. Vite builds them
into `out/cli/`, and the packaged app keeps that folder as real files. The app
gives each session the command lines that run them, and an allow rule for
each, so a session runs them with no permission prompt
([[claude-code-permissions]]). The tests build them from the source and run
them.

## Where the code is

- `vite.cli.config.mts`: the build, one entry per command under
  `rollupOptions.input`, into `out/cli/`. `npm run build` runs it after
  `electron-vite build`.
- `electron-builder.yml`: `asarUnpack` keeps `out/cli/**` as real files in the
  packaged app.
- `src/main/index.ts`: where the app finds `report.cjs`, and how it runs it in
  development and when packaged (`ReportRuntime`).
- `src/main/events/command.ts`: the command lines and allow rules the app puts
  in the briefs. `siblingProgram(runtime, script)` is the program that runs a
  script next to `report.cjs`, and `allowRule(program)` is the allow rule for
  a program: a new command's program and rule are written with these two. Its
  unit test is `src/main/events/command.test.ts`.
- `test/report-cli.test.ts`, `test/request-cli.test.ts`,
  `test/team-status-cli.test.ts` and `test/guard-cli.test.ts`: build the
  commands, with `buildCommands` in `test/helpers/cli.ts` ([[test-helpers]]),
  and run them. `e2e/chat-name.spec.ts`: the fake `claude` runs the real
  chat-name command.

## How it works

- **The build.** Vite builds each command to an entry file,
  `out/cli/<name>.cjs`, as CommonJS for Node 22 (`target: 'node22'`), with
  every dependency bundled in. The target follows the Node of the Electron
  the app ships, not the pin in `.tool-versions`, since a packaged app runs
  the commands on Electron's Node ([[node-versions]]). Code that two or
  more commands import goes to a shared chunk in `out/cli/assets/`, which the
  entry files `require`:

  | Chunk | Holds | Loaded by |
  | --- | --- | --- |
  | `command-<hash>.js` | `src/cli/command.ts`, the opening (#258), `readFlags` (#386) and `appendLine` (#515) | all five agent commands, and the `report-args` chunk |
  | `report-args-<hash>.js` | `src/cli/report-args.ts` (#208) | the report and request commands |
  | `events-<hash>.js` | `src/shared/events.ts`, out of the `report-args` chunk since the guard imports `NAME` from it (#300) | the guard and the request command, and the `report-args` chunk, so the report command too |
  | `pairs-<hash>.js` | `src/shared/pairs.ts`, for `joinOr` | the request and status commands |
  | `agents-<hash>.js` | `src/shared/agents.ts`, the text helpers ([[architecture]], #325) | the status and chat-name commands |

  A command is its entry file and its chunks, and they ship and run together.
  The status line command loads no chunk.
- **The command lines the app gives.** Each is a program and its flags. The
  program runs a script in `out/cli/` the way `ReportRuntime` says:
  `node <script>` in development, with the `node` on the `PATH`, and
  `ELECTRON_RUN_AS_NODE=1 <app binary> <script>` when packaged. The report
  command's program is `reportProgram`, since `report.cjs` is
  `runtime.script` itself. Every other script, the status line command's too,
  is found next to it with `siblingProgram(runtime, '<name>.cjs')`, which
  replaces only the file name, so the folder keeps the separators it has in
  the report command (#582). A
  command's allow rule is `allowRule` of the same program,
  `Bash(<program> *)`, so it covers the command whatever flags follow. Which
  session gets which rule is on [[claude-code-permissions]].
- **The tests of the built commands** call `buildCommands()` from
  `test/helpers/cli.ts` in `beforeAll`: it calls Vite's `build` with
  `vite.cli.config.mts` and a temporary `outDir`, and returns that folder.
  They then run the scripts there. So they test the source as it is, with no
  `npm run build` first. `e2e/chat-name.spec.ts` runs the app, which runs
  `out/cli/`, so it needs `npm run build` first.

## Decisions

- 2026-12-15 (#262): the program that runs a script next to the report script,
  and the allow rule for a program, are each one private function in
  `src/main/events/command.ts`, `siblingProgram` and `allowRule`, with one job
  and no flags. Every command line and allow rule there uses them, so a change
  to Claude Code's Bash rule, or a move of the scripts out of the report
  script's folder, is made once. The exported functions kept their names and
  output. `reportProgram` stays its own: the report script is `runtime.script`,
  not a script next to it. Ruled out: a private `<name>Program` function per
  script, where two copies of the script's name, one in its command line and
  one in its rule, leave less to read than a third function.

## Gotchas

- **A command is more than its `.cjs` file.** `out/cli/report.cjs` alone does
  not run: it loads `./assets/command-*.js` and `./assets/report-args-*.js`,
  which loads `./assets/events-*.js`.
  Ship, copy or unpack `out/cli/` whole. The header comment of
  `vite.cli.config.mts` still says one file with no dependencies: see Known
  debt.
- **An import can add a chunk.** Vite splits the chunks itself: a file that
  one command imports is inlined in its entry file, and once a second command
  imports it, it moves to a new chunk that both load. So a command that starts
  to import a file from `src/shared/` can add a chunk, as the status command
  did with `agents-<hash>.js` (#325) and the guard with `events-<hash>.js`
  (#300), and a command that loads a chunk also
  runs what that file does when it loads. To see whether a change adds one,
  compare a build of `main` with a build of the change, not two builds of the
  change.
- A new command in `src/cli/` is built only once it has an entry under
  `rollupOptions.input` in `vite.cli.config.mts`. A session gets it only
  through a command line in `src/main/events/command.ts`, with an allow rule
  so it runs with no permission prompt: `siblingProgram` and `allowRule` write
  both. The guard has a command line and no rule: Claude Code runs a hook
  with no prompt.
- A command's command line and its allow rule each write the script's name,
  such as `'request.cjs'`. Rename a script in both, or the rule no longer
  matches the command and the session stops on a permission prompt.
  `report.cjs`, `request.cjs` and `status.cjs` are also named in
  `APP_PROTOCOL` in `test/helpers/skills.ts`, so that no shipped skill names
  them ([[skill-and-brief-tests]]): rename one there too. `chat-name.cjs`,
  which every team agent's brief also tells it to run (#532), is not in that
  list (Known debt on [[skill-and-brief-tests]]).

## Known debt

- 2026-12-17 (#441): the opening comment of `vite.cli.config.mts` says each
  command is "one CommonJS file that needs no node_modules", and then that
  shared chunks are loaded by the files. It is no longer wrong, but the two
  halves sit oddly together.
- 2026-12-16 (#345): the status command loads `src/shared/agents.ts`, through
  the `agents-<hash>.js` chunk, only for `capitalized`, so it also creates
  that file's `Intl.Segmenter` (`graphemes`) when it loads, which it never
  uses. The cost is negligible.
