---
title: Agent commands
summary: The commands an agent or a chat runs, and the edit guard Claude Code runs for a team's agent, where the rules of a request are, the opening and the flag reader they share in src/cli/command.ts, how the app writes their command lines and allow rules, and how they are built, shipped and tested.
updated: 2026-12-21
---

## What it does

The app gives its sessions small Node commands to run, built from `src/cli/`.
These are the agent commands ([[glossary]]):

- the report command, `hecaton-report`: appends a report to the team's event
  log;
- the request command, `hecaton-request` (#208): asks the app to start a
  step or skip one (the before step, or the after step once the pull
  request is approved and signed off, #219), to give another agent its
  answer (#209), or to ask a librarian a question (`ask-librarian`, #220,
  [[asking-a-librarian]]), then waits for the app's answer. An answer and a
  question come on standard input, checked by one function,
  `answerTextProblem(text, what)` in `src/shared/events.ts`;
- the status command, `hecaton-status` (#210): reads where the team's issue
  stands, from the team's status file ([[status-command]]);
- the chat-name command, `hecaton-chat-name` (#144): a chat names itself;
- the edit guard, `hecaton-guard` (#300): refuses an edit of a team's agent
  outside its checkout. Claude Code runs it as a hook before each Edit,
  Write and NotebookEdit, not the agent, so it needs no allow rule.

What each one does, its flags and what it writes are on [[report-command]],
[[request-command]], [[status-command]], [[chat-names]] and [[edit-guard]],
and the log on [[event-log]]. The rules by which the app accepts or refuses a request are
on [[requests]], [[answers]] and [[asking-a-librarian]].

The status line command, `statusline.cjs`, is built with
them but is not an agent command: Claude Code runs it, see
[[claude-code-status-line]].

The five agent commands open the same way, from one place:

1. With no arguments a command prints its usage on standard output and exits
   2. With `--help` anywhere it prints its usage and exits 0, before it
   checks anything else.
2. On a mistake of shape ([[glossary]]) it prints `<name>: <what to fix>`, a
   blank line and its usage on standard error, writes nothing, and exits 2.
3. The folder of the file it reads or writes must exist. If it does not, or
   is a file, the command prints
   `<name>: the <log's|file's|team's> folder does not exist: <folder>` and
   `Check <flag> against your brief.` on standard error, and exits 1. It never
   makes the folder. The guard skips this step: it must answer whether or not
   it can write its log line, so a missing folder only loses the line.

Each also reads its flags with the same function, `readFlags` (#386): `--flag
value` and `--flag=value` both work, and a flag that is unknown, has no value
or is given twice gets the same message from all five commands. The status
command takes `--all`, a flag with no value, out of the arguments first, and
reads the rest.

After the opening each does its own work: one append (report, request), a
write and a rename (chat-name), a read (status), the request command's wait
for its answer, and the guard's decision, its answer on standard output and,
for a refusal, one append.

## Where the code is

- `src/cli/command.ts`: the opening. `parseOrExit(argv, { name, usage, parse })`
  does steps 1 and 2; `folderExists(file, { name, flag, what })` does step 3.
  `readFlags(argv, flags)` reads the flags of all five commands and returns
  `{ values, positionals }` or `{ error }`; `splitFlag` is its private helper.
  Its unit test is `src/cli/command.test.ts`.
- `src/cli/report.ts`, `request.ts`, `team-status.ts`, `chat-name.ts` and
  `guard.ts`: each command's `main`. `team-status.ts` is built to
  `status.cjs`. `src/cli/guard-decision.ts`: the guard's decision.
- `src/cli/*-args.ts`: each command's usage text and its parser, which returns
  the arguments or `{ error }`. `src/cli/request-answer.ts`: the request
  command's wait.
- `src/cli/statusline.ts`: the status line command.
- `vite.cli.config.mts`: the build, one entry per command, into `out/cli/`.
  `npm run build` runs it after `electron-vite build`.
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
  commands, with `buildCommands` in
  `test/helpers/cli.ts`, and run them. The `*-args.test.ts` files in
  `src/cli/` read a parser's result with `parsed` and `parseError` from the
  same file ([[test-helpers]]).
  `e2e/chat-name.spec.ts`: the fake `claude` runs the real chat-name command.

## How it works

- **A command's opening** is three lines:

  ```ts
  const parsed = parseOrExit(argv, { name: 'hecaton-report', usage: USAGE, parse: parseReportArgs })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.log, { name: 'hecaton-report', flag: '--log', what: "log's" })) return 1
  ```

  `parseOrExit` returns the parsed arguments, or the exit code once it has
  printed. `folderExists` returns whether the folder is there, once it has
  printed when it is not. `name` and `flag` are the text that is printed, and
  `what` is the word before "folder".
- `parseOrExit` tells a mistake from the arguments by `'error' in parsed`, so
  the arguments a parser returns must have no `error` field.
- A parser that needs more than `argv` is wrapped. The request command passes
  `(args) => parseRequestArgs(args, readStandardInput)`, so it reads standard
  input only after the `--help` check.
- **The build.** Vite builds each command to an entry file,
  `out/cli/<name>.cjs`, as CommonJS for Node 22, with every dependency bundled
  in. Code that two or more commands import goes to a shared chunk in
  `out/cli/assets/`, which the entry files `require`:

  | Chunk | Holds | Loaded by |
  | --- | --- | --- |
  | `command-<hash>.js` | `src/cli/command.ts`, the opening (#258) | all five agent commands, and the `report-args` chunk |
  | `report-args-<hash>.js` | `src/cli/report-args.ts` (#208) | the report and request commands |
  | `events-<hash>.js` | `src/shared/events.ts`, out of the `report-args` chunk since the guard imports `NAME` from it (#300) | the guard and the request command, and the `report-args` chunk, so the report command too |
  | `pairs-<hash>.js` | `src/shared/pairs.ts`, for `joinOr` | the request and status commands |
  | `agents-<hash>.js` | `src/shared/agents.ts`, the text helpers ([[architecture]], #325) | the status and chat-name commands |

  A command is its entry file and its chunks, and they ship and run together.
  The status line command loads no chunk.
- **The command lines the app gives.** Each is a program and its flags. The
  program runs a script in `out/cli/` the way `ReportRuntime` says:
  `node <script>` in development,
  `ELECTRON_RUN_AS_NODE=1 <app binary> <script>` when packaged. The report
  command's program is `reportProgram`, since `report.cjs` is
  `runtime.script` itself. Every other script, the status line command's too,
  is found next to it with `siblingProgram(runtime, '<name>.cjs')`. A
  command's allow rule is `allowRule` of the same program,
  `Bash(<program> *)`, so it covers the command whatever flags follow. Which
  session gets which rule is on [[claude-code-permissions]].
- **The tests of the built commands** call `buildCommands()` from
  `test/helpers/cli.ts` in `beforeAll`: it calls Vite's `build` with
  `vite.cli.config.mts` and a temporary `outDir`, and returns that folder.
  They then run the scripts there. So they test the source as it is, with no `npm run build`
  first. `e2e/chat-name.spec.ts` runs the app, which runs `out/cli/`, so it
  needs `npm run build` first.

## Decisions

- 2026-12-15 (#258): the four agent commands share one opening: two functions
  in `src/cli/command.ts`, each with one job and no flags, with what differs
  between the commands passed in as data. What a command does after the
  opening stays its own. So a change to an exit code, to the text an agent
  reads, or to the rule that a command never makes folders is made once and
  cannot miss a command. The output, its streams and the exit codes stayed
  byte for byte what they were. Ruled out: a copy of the opening in each
  command's `main`, four copies that had to change together.
- 2026-12-17 (#386): the four commands read their flags with one function,
  `readFlags`, which moved from `src/cli/report-args.ts` to
  `src/cli/command.ts`, the file they all share. The status and chat-name
  commands had each kept their own `--file` loop. So an agent gets one way to
  write a flag and one set of messages when it gets one wrong. The one change
  an agent sees: `--file a --file` says "--file needs a value", not "given
  twice". `readFlags` has no option for a flag with no value: the status
  command takes `--all` out first, so `--file --all` now says "--file needs a
  value" where `--all` used to be read as the file. Ruled out: an option on
  `readFlags` for flags with no value, which every other command would carry
  for one flag.
- 2026-12-15 (#258): `name` and `flag` are passed as the whole text that is
  printed, such as `hecaton-report` and `--log`, and each call writes them
  out, so a search for a command's name finds every message it prints. Each
  command writes its name twice, once for each function, and that is on
  purpose. Ruled out: `<name>` and `<flag>` pieces joined in the functions,
  and a `NAME` constant in each command, which the rest of each file does not
  use and which already means something else in `src/shared/events.ts`.
- 2026-12-15 (#258): the status line command does not share the opening. It
  has no usage, always exits 0 and has no shape to check, so a status line
  never disturbs a session.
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
- What a command prints is what an agent reads to correct itself, so a change
  to a message changes what every agent sees. The tests of the built commands
  pin the text down.

## Known debt

- 2026-12-21 (#514): the guard's `blocked` in `src/cli/guard.ts` opens the
  log, appends one line with mode 0600 and closes it, as `src/cli/report.ts`
  and `src/cli/request.ts` do: a third copy, filed as #515 (`tech-debt`, the
  rule of three).

- 2026-12-17 (#451): `parseTeamStatusArgs` reads all flags before it checks
  the positional words, so `x --foo` says "Unknown flag --foo." where it used
  to say `Unexpected argument "x"`. Both are right, and the chat-name command
  already worked this way.
- 2026-12-17 (#451): the header comment of `src/cli/command.ts` lists the
  usage, a mistake of shape and the folder, and does not name reading flags.
- 2026-12-17 (#441): the opening comment of `vite.cli.config.mts` says each
  command is "one CommonJS file that needs no node_modules", and then that
  shared chunks are loaded by the files. It is no longer wrong, but the two
  halves sit oddly together.
- 2026-12-16 (#345): the status command loads `src/shared/agents.ts`, through
  the `agents-<hash>.js` chunk, only for `capitalized`, so it also creates
  that file's `Intl.Segmenter` (`graphemes`) when it loads, which it never
  uses. The cost is negligible.
- 2026-12-16 (#332): `parseRequestArgs` in `src/cli/request-args.ts` looks
  up the hint for a request given with more than one word in the plain
  object `ON_STANDARD_INPUT`, so a word such as `toString` adds the
  function's source to the error message. `Object.hasOwn` or a `Map` would
  fix it.
- 2026-12-15 (#291): `src/cli/command.test.ts:75`, the test "is true and
  prints nothing when the folder is there, whether or not the file is", only
  checks a folder whose file is not there.
