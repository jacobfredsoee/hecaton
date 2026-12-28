---
title: Agent commands
summary: The commands an agent or a chat runs, and the edit guard Claude Code runs for a team's agent, where the rules of a request are, and the opening, the flag reader and the append to the team's log they share in src/cli/command.ts.
updated: 2026-12-28
---

## What it does

The app gives its sessions small Node commands to run, built from `src/cli/`.
These are the agent commands ([[glossary]]):

- the report command, `hecaton-report`: appends a report to the team's event
  log;
- the request command, `hecaton-request` (#208): asks the app to start a
  step or skip one (the before step, or the after step once the pull
  request is approved and signed off, #219), to give another agent its
  answer (#209), to ask a librarian a question (`ask-librarian`, #220,
  [[asking-a-librarian]]), to choose the model and effort of the agent at
  a step (`choose`, #432, [[lead-choice]]), or to pick the role that runs a
  step (`pick`, #222, [[lead-pick]]), then waits for the app's answer.
  An answer and a question come on standard input, checked by one function,
  `answerTextProblem(text, what)` in `src/shared/events.ts`;
- the status command, `hecaton-status` (#210): reads where the team's issue
  stands, from the team's status file ([[status-command]]);
- the chat-name command, `hecaton-chat-name` (#144, #532): a session names
  itself, a chat or any other session the app starts;
- the edit guard, `hecaton-guard` (#300): refuses an edit of a team's agent
  outside its checkout. Claude Code runs it as a hook before each Edit,
  Write and NotebookEdit, not the agent, so it needs no allow rule.

What each one does, its flags and what it writes are on [[report-command]],
[[request-command]], [[status-command]], [[chat-name-command]] and [[edit-guard]],
and the log on [[event-log]]. The rules by which the app accepts or refuses a
request are on [[requests]], [[answers]] and [[asking-a-librarian]]. How the
commands are built, shipped, given to a session with an allow rule, and
tested as built is on [[building-agent-commands]].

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

Three of them add a line to the team's event log, and all three do it with
one function, `appendLine` (#515): the report command its report, the
request command its request, and the guard, for a refusal, its
`edit-blocked` line. Each decides what a failed write means.

After the opening each does its own work: its line (report, request), a
write and a rename (chat-name), a read (status), the request command's wait
for its answer, and the guard's decision, its answer on standard output and,
for a refusal, its line.

## Where the code is

- `src/cli/command.ts`: what the commands share. `parseOrExit(argv, { name,
  usage, parse })` does steps 1 and 2; `folderExists(file, { name, flag,
  what })` does step 3. `readFlags(argv, flags)` reads the flags of all five
  commands and returns `{ values, positionals }` or `{ error }`; `splitFlag`
  is its private helper. `appendLine(log, line, name)` appends a line to the
  team's log for the report, the request and the guard. Its unit test is
  `src/cli/command.test.ts`, against a temporary folder.
- `src/cli/report.ts`, `request.ts`, `team-status.ts`, `chat-name.ts` and
  `guard.ts`: each command's `main`. `team-status.ts` is built to
  `status.cjs`. `src/cli/guard-decision.ts`: the guard's decision.
- `src/cli/*-args.ts`: each command's usage text and its parser, which returns
  the arguments or `{ error }`. Their tests, the `*-args.test.ts` files next
  to them, read a parser's result with `parsed` and `parseError` from
  `test/helpers/cli.ts` ([[test-helpers]]). `src/cli/request-answer.ts`: the
  request command's wait.
- `src/cli/statusline.ts`: the status line command.
- The build, the command lines and allow rules the app writes, and the tests
  that run the built commands: [[building-agent-commands]].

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
- **A line to the team's log.** `appendLine(log, line, name)` opens `log`
  with `O_WRONLY | O_APPEND | O_CREAT`, so a new log is created readable by
  you only (`0o600`), reads its size with `fstatSync` on the open file,
  writes `line` with one `writeSync`, so lines written at the same moment
  land whole, and closes it. It returns the size before the line, or `null`
  once it has printed `<name>: could not write to <log>: <error>` on
  standard error. It has no flag or mode: the report command exits 1 on
  `null`; the request command exits 1, and otherwise reads the app's answer
  from the size it got back ([[request-command]]); the guard ignores it and
  refuses the edit either way ([[edit-guard]]). It never makes the log's
  folder: a missing folder is a failed write.

## Decisions

- 2026-12-15 (#258): the four agent commands share one opening: two functions
  in `src/cli/command.ts`, each with one job and no flags, with what differs
  between the commands passed in as data. What a command does after the
  opening stays its own. So a change to an exit code, to the text an agent
  reads, or to the rule that a command never makes folders is made once and
  cannot miss a command. The output, its streams and the exit codes stayed
  byte for byte what they were. Ruled out: a copy of the opening in each
  command's `main`, four copies that had to change together.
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
- 2026-12-22 (#515): the report command, the request command and the guard
  append their line to the team's log with one function, `appendLine` in
  `src/cli/command.ts`, the file they all import, which returns the log's
  size before the line or `null`. Each had its own copy of the open, the
  one write, the mode and the message, which had to change together. Each
  caller decides what a failed write means, so the function has no flag or
  mode. The size is read with `fstatSync` on the open file; the request
  command used to read it with `statSync` on the path after the open, the
  same file, so its `from` means what it did, and it needs no second open.
  Ruled out: folding in `appendPrivateFile` in `src/main/platform/files.ts`,
  the main process's append, which is async, makes the folder and goes
  through `platform/`, and `readFrom` in `src/cli/request.ts`, a read: they
  are not the same logic.

## Gotchas

- What a command prints is what an agent reads to correct itself, so a change
  to a message changes what every agent sees. The tests of the built commands
  pin the text down ([[building-agent-commands]]).
- A failed write to the log means something different to each command, so
  `appendLine` only says so and returns `null`. A new command that appends a
  line decides for itself what `null` means; the guard, for one, must still
  refuse the edit.

## Known debt

- 2026-12-28 (#562): `checkIdentity` in `src/cli/report-args.ts`, which the
  report and request commands share, takes a `--log` only if it starts with
  `/`, so both refuse every Windows log path, and no team gets past its first
  report there. Filed as #563, which also asks whether the edit guard's
  `resolvedPath` in `src/cli/guard-decision.ts`, which splits a path on `/`,
  holds on Windows. The commands do not import `platform/`, so they cannot
  call `isFullPath` ([[full-paths]]).
- 2026-12-22 (#526): the header comment of `src/cli/command.ts` calls the
  file the opening every command shares, and lists the usage, a mistake of
  shape and the folder. It names neither reading flags, `readFlags` (noted
  first in #451), nor the append to the log, `appendLine`.
- 2026-12-22 (#526): `0o600` in `appendLine` and `PRIVATE_FILE_MODE` in
  `src/main/platform/files.ts` give the same mode in two places. The agent
  commands do not import from `platform/`, and #515 kept them apart.
- 2026-12-22 (#526): the test of `appendLine` for a log it cannot write, in
  `src/cli/command.test.ts`, makes the log read-only with `chmod 0o400`,
  which does not refuse the write when the tests run as root. It holds on
  the macOS runs this project uses.
- 2026-12-22 (#526): `main` in `src/cli/chat-name.ts` and in
  `src/cli/statusline.ts` each write a private file whole to a temporary
  file and rename it over the old one. Two copies, which differ in what a
  failure means, so two is fine; a third is a `tech-debt` issue.
- 2026-12-17 (#451): `parseTeamStatusArgs` reads all flags before it checks
  the positional words, so `x --foo` says "Unknown flag --foo." where it used
  to say `Unexpected argument "x"`. Both are right, and the chat-name command
  already worked this way.
- 2026-12-16 (#332): `parseRequestArgs` in `src/cli/request-args.ts` looks
  up the hint for a request given with more than one word in the plain
  object `ON_STANDARD_INPUT`, so a word such as `toString` adds the
  function's source to the error message. `Object.hasOwn` or a `Map` would
  fix it.
- 2026-12-15 (#291): the test of `folderExists` in `src/cli/command.test.ts`
  "is true and prints nothing when the folder is there, whether or not the
  file is" only checks a folder whose file is not there.
