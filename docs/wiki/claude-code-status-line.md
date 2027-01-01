---
title: Claude Code status line
summary: What was checked by hand about the status line command every session gets, the JSON Claude Code pipes to it, the shell it runs in on Windows, and the rate limits in it.
updated: 2027-01-01
---

## What it does

Every session the app starts gets the app's status line command. Claude Code
runs it and pipes it JSON about the session, and the command keeps what the
app needs: the subscription's rate limits for the usage bars, and the model
and effort the session really runs. This page holds what was checked by hand
against the real Claude Code about that command, its JSON and the rate
limits. How the usage bars show them is on [[usage-bar]].

The sessions themselves are on [[claude-code-sessions]]. The other hand checks
are listed there.

## Where the code is

- `src/cli/statusline.ts`: the status line command. It reads the JSON on
  standard input, writes `capturedAt`, `fiveHour`, `sevenDay`, `model` and
  `effort` to `<dir>/<session_id>.json`, prints one short line, and always
  exits 0. Nothing else from the JSON is kept.
- `src/main/events/command.ts`: `statusLineCommandLine`, its command line,
  with the app's usage folder as `--dir`.
- `src/main/sessions/claude.ts`: `startArgs` gives it to every session as
  `--settings '{"statusLine":{"type":"command","command":"..."}}'`, so your own
  settings files are not touched. `src/main/index.ts` hands it to the runner.
- `src/main/usage/`: `UsageService` reads the snapshots; `view.ts` turns the
  newest into what the usage bars show.

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The check of #28 ran on a Max plan.

**The command**

- A status line command given with
  `--settings '{"statusLine":{"type":"command","command":"<path>"}}'` works
  together with `--bg`, and runs for a background session that has no terminal
  attached. Claude Code pipes JSON to it. (2.1.332, 2026-12-11, #28)
- On Windows, Claude Code runs the command in Git Bash: a probe's command
  printed `$0` as `/usr/bin/bash`, `$BASH_VERSION` as `5.3.15(2)-release` and
  `$MSYSTEM` as `UCRT64`. So the app's POSIX command line, with its
  single-quoted `C:\...` paths, works there as it is. A chat in a build from
  the source folder wrote its snapshot, the line "Hecaton · session 39% · week
  78%" showed under its prompt, and the usage bars showed the same numbers.
  The installed app's command also wrote snapshots for its sessions. Not
  checked: a PC without Git for Windows. (2.1.358, 2027-01-01, #464)

**The rate limits**

- After the session's first API response the JSON holds
  `rate_limits.five_hour` and `rate_limits.seven_day`, each with
  `used_percentage` (0 to 100) and `resets_at` (Unix time in seconds). The
  numbers matched the claude.ai usage page at the time. (2.1.332, 2026-12-11,
  #28)
- Before the first API response `rate_limits` is absent. Each window can be
  absent, and a window is dropped once its reset time passes. (2.1.332,
  2026-12-11, #28)
- There is no per-model limit and no separate "Claude Code" figure in the
  data, and no other documented source for them. (2.1.332, 2026-12-11, #28)
- Checked again with the app: a probe chat started by the app answered, its
  status line wrote the snapshot, and the bars read "33%, resets at 10:00" and
  "49%, resets Monday 12:00". Claude Code's own `/usage` in the same session,
  moments later, showed 34% (resets 9:59) and 49% (resets Monday at 11:59).
  (2.1.332, 2026-12-12, #28)

**The model and the effort**

- The JSON names the model the session really runs, as `model.id` and
  `model.display_name`, for example `claude-sonnet-5-5` and "Sonnet 5.5". It
  is there from the first run of the status line, before any answer. (2.1.332,
  2026-12-12, #39)
- It holds the effort as `effort.level`, for example
  `{"effort": {"level": "high"}}`, also from the first run, before any answer.
  (2.1.332, 2026-12-12, #103)

What `--model` and `--effort` do is on [[claude-code-models-and-effort]].

## Decisions

Nothing yet.

## Gotchas

- A session that has not had an answer yet has no `rate_limits`, and a window
  can be missing or dropped at any time. The limits belong to the account, so
  the usage bars use the newest snapshot of any session.
- The status line runs for every session, often. It must never disturb one:
  it prints a line and exits 0 whatever the JSON holds.

## Known debt

Nothing yet.
