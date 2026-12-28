---
title: Running commands
summary: How `run` fails with a `CommandError`, its five kinds, the one wording of a command that is missing or could not start, and `firstLine` for a message.
updated: 2026-12-28
---

## What it does

Every command the main process runs goes through `src/main/platform/exec.ts`
([[architecture]]). When one does not succeed, `run` rejects with a
`CommandError`, and its `kind` says which way it failed:

| `kind` | When |
| --- | --- |
| `not-found` | The command is not installed or not on the PATH. |
| `failed-to-start` | The system could not start it: arguments too long (`E2BIG`), a folder that is not there, or another spawn error. |
| `exited` | It ran and exited with a code other than 0. |
| `timed-out` | It ran past its timeout and was killed. |
| `output-too-large` | It wrote more than the allowed output and was killed. |

A caller reads `kind` to decide what to do, and `message` is the words you may
see in the window, a log or a notification.

`run` runs a command with the command environment and no shell, and
passes its name as it is to `spawn`, so Node looks the program up on that
environment's `PATH`. On Windows Node tries the name with `.com` and `.exe`
only. The app's own lookup, `which`, is for terminals, `caffeinate` and the
environment check. Both, and the environment, are on [[finding-programs]].

## Where the code is

- `src/main/platform/exec.ts`: `CommandError` and `CommandErrorKind`, the
  factories `CommandError.notFound` and `CommandError.couldNotStart`, and
  `firstLine`.
- `src/main/platform/keep-awake.ts` (`caffeinateStarter`,
  `startAwakeProcess`) and `src/main/platform/pty.ts` (`spawnPty`): they spawn
  without `run`. `keep-awake.ts` makes both errors with the factories;
  `pty.ts` makes only the not-found one.
- Callers of `firstLine`: `forge/gh.ts`, `projects/discovery.ts`,
  `sessions/claude.ts`, `checkouts/slots.ts` (`gitCommand`),
  `checkouts/trial-merge.ts` and `platform/tools.ts` (`parseVersion`).

## How it works

- `CommandError.notFound(command, args)` is `Command not found: <command>`,
  by the command alone.
- `CommandError.couldNotStart(command, args, reason)` is
  `<command> <args> could not start: <reason>`: the command with its
  arguments, then why.
- `firstLine(text)` is the first line of a command's output, trimmed at both
  ends, and empty when there is none. It is what a message takes from a
  command's standard error: `git status failed in <folder>: <first line>`.
- The three other kinds are built with `new CommandError(...)` in `run` where
  they happen, as is the one `gh` error in `forge/gh.ts`. Their words differ
  by kind and are not repeated anywhere.

## Decisions

- 2026-12-17 (#385): how a command that is missing or could not start is
  worded, and the first line of its output, is written once, in
  `platform/exec.ts`: `CommandError.notFound`, `CommandError.couldNotStart`
  and `firstLine`. Eight error sites and six first-line sites had each spelled
  it out, and the message in `run`'s thrown spawn failure had drifted to the
  command alone, where the others named it with its arguments. The factories
  are static methods on `CommandError`, as the issue chose, so the wording
  lives with the error type. `firstLine` keeps the trim at both ends of the three private copies,
  so the sites that only trimmed the start now trim both, with the same
  result for real output. There is no factory for the `exited`, `timed-out`
  and `output-too-large` errors, since no two sites word them alike.

## Gotchas

- `couldNotStart` takes the reason as text. A caller turns an `Error` into
  one first (`errorMessage` in `src/shared/errors.ts`, [[architecture]]),
  since a spawn can throw a value that is not an `Error`.
- An `ENOENT` is `not-found` only when the working folder exists. When the
  folder is missing, `run` words it as `could not start: folder not found:
  <folder>`.

## Known debt

- 2026-12-17 (#450): tests still build the "not found" error by hand, as
  `new CommandError('not-found', 'x', [], 'Command not found: x')`, in
  `src/main/ipc/handlers.test.ts`, `src/main/forge/gh.test.ts` and
  `src/main/keep-awake/service.test.ts`. They assert on what they built, so
  they do not drift with the wording, but `CommandError.notFound('x', [])`
  would be shorter.
