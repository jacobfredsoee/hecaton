---
title: Claude Code models and effort
summary: What was checked by hand about `--model`, `/model`, a restart on the same conversation, a restart of a session with no conversation and of a copy, `--effort` and `CLAUDE_EFFORT`.
updated: 2026-12-29
---

## What it does

The app runs each agent on a model and an effort you choose, or on your own
Claude Code default, and changes them by starting the session again on the
conversation it holds, if it holds one. This page holds what was checked by
hand against the real Claude Code about `--model`, `/model`, a restart on the
same conversation, a restart of a session that has no conversation yet and of
a copy, `--effort` and `CLAUDE_EFFORT`. How the app offers the choices is on
[[models-and-effort]], and how it restarts an agent on [[restart-on-model]].

The sessions themselves are on [[claude-code-sessions]]. The other hand checks
are listed there.

## Where the code is

- `src/main/sessions/claude.ts`: `startArgs` adds `--model`, `--effort` and
  `--resume` only when they are given.
- `src/shared/models.ts`: `MODEL_ALIASES` and `MODEL_NAME`, what the app
  accepts as a model. `src/shared/effort.ts`: `EFFORT_LEVELS`, the levels of
  `claude --effort`.
- `src/main/sessions/agents.ts`: `changeModel` and `restartOnModel` start an
  agent again on another model or effort; `whenToRestart` says when.
- `src/main/sessions/claude.ts`: `ClaudeBackgroundRunner.conversationToResume`
  reads which conversation a restart continues from Claude Code's own files,
  with `transcriptFile` for the transcript's path. `src/main/sessions/parse.ts`:
  `parseCopiedFrom` reads `copiedFromSessionId` from a job state (#573).
- `src/main/usage/service.ts`: `runningModel` and `runningEffort`, what each
  session really runs, read from its status line ([[claude-code-status-line]]).

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The checks used throwaway `hecaton-probe-*` sessions. Those of #99
and #103 were started with the session markers removed, as the app does, and
those of #103 ran on macOS in a trusted folder that is not a git repository.

**`--model`**

- `--model <alias or full name>` works together with `--bg`. The status line
  names the model the session really runs from its first run, before any
  answer ([[claude-code-status-line]]). (2.1.332, 2026-12-12, #39)

**`/model` in a running session**

- Typing `/model opus` into an idle session that has a conversation does
  **not** switch it. It opens a dialog: "Switch model? ... Switching to Opus
  5.5 means the full history gets re-read. 1. Yes, switch to Opus 5.5 2. No, go
  back". The session is then `waiting` with `waitingFor: "dialog open"`, and
  the status line still names the old model. (2.1.332, 2026-12-12, #39)

Answering would mean typing into a `waiting` session, which the app never
does, so it does not switch a running session this way ([[restart-on-model]]).

**A restart on the same conversation**

- Stop the session, then run
  `claude --bg --name <same name> --resume <sessionId> --model <model>`, where
  `<sessionId>` is the full id from `claude agents --json`. With no prompt the
  new session is `idle` at once, its status line names the new model within a
  second, and it remembers the conversation: asked afterwards, it gave the word
  it had answered before the restart. It is a new session, with a new `id` and
  `sessionId`. (2.1.332, 2026-12-12, #39)
- `--append-system-prompt-file` is not part of the conversation, so a brief is
  passed again on the restart. (2.1.332, 2026-12-12, #39)
- `claude rm <id>` of the old session leaves its transcript in place, and the
  restarted session keeps working after it. (2.1.332, 2026-12-12, #39) What
  `claude rm` keeps and deletes is on [[claude-code-sessions]].
- With flags, Claude Code first prints "note: background session <id> keeps
  its own saved options, so the flags you passed started a copy as <new id>",
  then the usual `backgrounded · <new id> · <name>` line: a new session.
  (2.1.332, 2026-12-12, #103)

**A restart of a session with no conversation, and of a copy**

Claude Code writes a session's transcript only with its first message
([[claude-code-sessions]]). The facts below were seen on a chat changed
before its first message, and checked with `hecaton-probe-573` sessions in a
folder named `probe_573 a.b`.

- `--resume` of a session that has no transcript fails. The new session
  fails about 10 seconds after `claude --bg` returns: `claude agents --json
  --all` lists it with `"state": "failed"` and no `status`, as a stopped
  one has none ([[claude-code-failed-sessions]]), and its job state,
  `~/.claude/jobs/<id>/state.json`, says
  `"state": "failed"` and `"detail": "source session <sessionId> not
  found"`. (2.1.352, 2026-12-29, #573)
- A copy started with `--resume` and flags has no transcript of its own until
  its own first message. Started with `--resume <sessionId> --effort low` and
  no prompt, the copy was idle with a new `sessionId`, and no
  `<new sessionId>.jsonl` was written. Its job state names the session it was
  started from: `"copiedFromSessionId": "<sessionId>"`. (2.1.352, 2026-12-29,
  #573)
- So a second restart in a row, with no message in between, fails the same
  way: `--resume` of the copy's own `sessionId` failed with
  `source session <copy's sessionId> not found`. (2.1.352, 2026-12-29, #573)
- Once a copy has its first message, it writes its own transcript, which
  holds the whole conversation, the prompts from before the restart too, and
  its job state no longer has `copiedFromSessionId`. Asked, the copy answered
  with the word from before the restart. (2.1.352, 2026-12-29, #573)
- `--resume` of a session that was removed with `claude rm` brings it back as
  itself: `claude --bg --name <name> --resume <sessionId> --effort low`
  printed `backgrounded · <same id>`, with no note about a copy. It is listed
  with the same `id` and `sessionId`, idle, on the new effort, its screen shows
  the prompt from before, and its job state has no
  `copiedFromSessionId`. (2.1.352, 2026-12-29, #573)

So the chain of copies does not grow. The app removes the old session after
each restart. A second restart of a copy with no message resumes the copy's
source, which was removed after the first restart, and that comes back as
itself. How the app picks the conversation is on [[restart-on-model]].

**`--effort`**

- `--effort <level>` works together with `--bg`. The status line holds the
  effort from its first run, before any answer, as it does the model
  ([[claude-code-status-line]]). (2.1.332, 2026-12-12, #103)
- Started with no `--effort`, a session runs at your own setting
  (`effortLevel` in your Claude Code settings), and the status line says so:
  `xhigh` on the computer checked. (2.1.332, 2026-12-12, #103)
- `--effort` works together with `--resume`. A stopped session started again
  with `--resume <sessionId> --effort low` ran at low and remembered its
  conversation. (2.1.332, 2026-12-12, #103)
- Such a copy started with no `--effort` runs at your own setting, not at the
  effort of the session it continues. (2.1.332, 2026-12-12, #103)
- `claude --help` lists the levels low, medium, high, xhigh and max.
  (2.1.345, 2026-12-15, #264)

**`CLAUDE_EFFORT`**

- It does not reach a background session, whose process is started by Claude
  Code's background service, not by the `claude --bg` command
  ([[claude-code-sessions]]). Started from a shell with `CLAUDE_EFFORT=low`
  and no `--effort`, a session ran at `xhigh`, your own setting; with
  `CLAUDE_EFFORT=low` and `--effort max` it ran at `max`. So `--effort` always
  wins. (2.1.332, 2026-12-12, #103)
- Every session sets its own. Two background sessions, one started with
  `CLAUDE_EFFORT=low` and one without, both ran at `xhigh`, your own setting,
  by the status line's `effort.level` and the session's screen, and their
  commands saw `CLAUDE_EFFORT=xhigh`. A plain `claude` in a terminal also ran
  at `xhigh` and set its own `CLAUDE_EFFORT` for its commands. (2.1.332,
  2026-12-12, #99)

So a restart passes the effort again, the app leaves `CLAUDE_EFFORT` alone,
and "default" means your own setting ([[models-and-effort]]).

## Decisions

Nothing yet.

## Gotchas

- A start with `--resume` and any flag, while the session is listed, is a
  copy, with a new `id` and `sessionId`. It keeps the conversation but none
  of the old start's options: pass the brief, the effort and the app's skills
  folder again ([[claude-code-plugins]]), and remove the old session, which is
  still listed under the same name.
- A `sessionId` is no conversation to resume until its session has had a
  message. `--resume` of a chat never written to fails, and so does
  `--resume` of a copy's own `sessionId` before its first message: the copy's
  conversation is still in the transcript of the session it was copied from,
  which its job state names. The failure comes after `claude --bg` has
  returned, so nothing tells the app at the start.
- Typing `/model` into a session leaves it `waiting` on a dialog, so nothing
  may be typed into it after that.

## Known debt

Nothing yet.
