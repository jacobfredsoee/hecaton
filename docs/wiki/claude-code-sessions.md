---
title: Claude Code sessions
summary: What was checked by hand about Claude Code background sessions: starting, listing, attaching, stopping, resuming, a session's transcript and job state, names, the trust prompt and the environment.
updated: 2027-01-02
---

## What it does

Every agent and chat in the app is a Claude Code background session: the app
starts it with `claude --bg`, follows it with `claude agents --json`, shows it
with `claude attach`, and stops and removes it with `claude stop` and
`claude rm`. This page holds what was checked by hand against the real Claude
Code about those sessions. What the app builds on it is on [[sessions]] and
the pages it links.

The hand checks are on seven pages: this one,
[[claude-code-failed-sessions]], [[claude-code-terminal]],
[[claude-code-models-and-effort]], [[claude-code-status-line]],
[[claude-code-permissions]] and [[claude-code-plugins]]. A new hand check
records what it found on the page it belongs to, with the Claude Code version
and the date, as `CLAUDE.md` says under "Checking against the real Claude
Code"; how one is set up and read is on [[hand-checks]]. Each fact ends
with the version, the date and the issue, such as
`(2.1.332, 2026-12-12, #115)`. A page that gives each check a block of its
own, like [[claude-code-plugins]], says them once at the top of the block.

## Where the code is

- `src/main/sessions/claude.ts`: `ClaudeBackgroundRunner`, the one
  `SessionRunner` that runs `claude`: `start` (`claude --bg`, its command line
  from `startArgs`), `list` (`claude agents --json --all`), `stop`, `remove`
  (`claude rm`), `logs` (`claude logs`, for an explainer, [[explainers]]),
  `attachCommand` (`claude attach`), and `conversationToResume`, which reads
  a session's transcript and job state ([[restart-on-model]]).
  `transcriptFile` builds a transcript's path by the folder rule below.
- `src/main/sessions/parse.ts`: `parseStartOutput`, `parseNotTrusted` and
  `parseAgentsJson` read what `claude` prints, and `parseCopiedFrom` a job
  state. `parse.test.ts` holds what Claude Code 2.1.332 and 2.1.352 printed
  and wrote in the checks below.
- `src/main/sessions/runner.ts`: `SessionInfo`, a session as the list gives
  it; `SESSION_PREFIX`, `hecaton-`; `isSessionMarker` and `sessionEnv`, which
  take the markers out of every `claude` the app runs.
- `src/main/sessions/agents.ts`: `badgeFor` turns a session's values into the
  word the window shows, unknown values as they are. `askToTrust`, for
  `startInBaseFolder` and `startTeamAgent`, opens the interactive `claude`
  that asks you to trust a folder ([[untrusted-folder]]). `resumeSession`
  attaches to a stopped session.
- `src/main/pairs/describe.ts`: `UNLISTED_GRACE_MS`, how long a session just
  started may be missing from the list, and `pastGrace`, the one place that
  decides when a missing session counts as gone. Who asks it is on
  [[agent-session-state]].
- `test/fakes/fake-claude.cjs`: the fake `claude` of the tests, which copies
  these behaviours as far as the app asks for them (#598). Its
  `agents --json` lists every session, stopped ones too, as the real one
  does with `--all`, the only way the app lists. It knows only the flags
  with a value that `startArgs` passes, `optionsWithValues` in
  `fakeSessions`: a flag with a value that `startArgs` gains goes there
  too, or the fake takes its value for the prompt.

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The checks ran on macOS, with throwaway `hecaton-probe-*` sessions,
most of them in a trusted folder that is not a git repository.

**Starting**

- `claude --bg --name <name> "<prompt>"` starts a background session in the
  current folder and prints `backgrounded · <id> · <name>`. `<id>` is 8 hex
  characters. (2.1.332, 2026-12-11, #1)
- The first `--bg` of a run prints `Starting background service…` before that
  line. Every start then prints a few help lines (`claude agents`,
  `claude attach <id>`, ...). (2.1.332, 2026-12-11, #7)
- `--bg` needs no prompt. Without one it prints
  `backgrounded · <id> · <name> (idle — send a prompt to start)`, and the
  session reports `status: "idle"`, `state: "blocked"` until you type. The app
  starts its chats this way. (2.1.332, 2026-12-11, #10)
- A kickoff prompt of 8,072 characters on the command line works. (2.1.332,
  2026-12-11, #7)
- `--append-system-prompt-file` works together with `--bg`: a session whose
  brief file held a marker word repeated it when asked, and the word was in no
  prompt. (2.1.332, 2026-12-11, #7)
- `--bg` works in a folder that is not a git repository. (2.1.332, 2026-12-11, #7)

**Listing**

- `claude agents --json` prints a JSON array, one object per session. A
  background session has `id`, `name`, `kind` (`background`), `status`,
  `state`, `sessionId`, `pid`, `cwd`, `startedAt`, and `waitingFor` when it
  waits. `startedAt` is milliseconds since the epoch, and `sessionId` is a UUID
  that starts with the id. Interactive sessions are listed too, with no `id`
  and no `state`. (2.1.332, 2026-12-11, #1 and #7)
- The values seen: working is `status: "busy"`, but see the next point;
  done with its turn is `status: "idle"`, `state: "done"`; stopped on a permission prompt is
  `status: "waiting"`, `state: "blocked"`,
  `waitingFor: "permission prompt"`. (2.1.332, 2026-12-11, #1) A dialog open is
  `waitingFor: "dialog open"`, see [[claude-code-models-and-effort]].
- A session whose turn ended with a background task still running is listed
  `status: "busy"`, `state: "done"`, and `idle` within seconds of the task
  ending. One seen with tasks left after its turn was `busy`, `state:
  "working"`, so `state` does not tell it either. (2.1.352, 2026-12-21, #517)
  So neither `status` nor `state` tells a turn under way from a background
  task left running. The app reads both as at work, and a hand-off that
  waits on such a session needs you after ten minutes ([[busy-hand-offs]]).
- A stopped session is not in `claude agents --json`. With `--all` it is
  listed with no `status` and `state: "done"`. (2.1.332, 2026-12-11, #7) One
  stopped after a `/rename` was listed with `state: "stopped"`. (2.1.332,
  2026-12-12, #115) A session Claude Code could not start has no `status`
  either, and `state: "failed"`, with its reason only in its job state
  ([[claude-code-failed-sessions]]). (2.1.352, 2026-12-29, #574) So a
  missing `status` means stopped or failed: the app tells them apart by
  `state: "failed"`, and reads any other `state` as stopped.
- A session just started can be listed for a moment with no `status`, so it
  reads as stopped until the next poll. (2.1.332, 2026-12-11, #10)

So the app lists with `--all` ([[sessions]]).

**Attaching, stopping and removing**

- `claude attach <id>` run inside a pseudo-terminal shows the session's
  screen. Killing the `claude attach` process leaves the session running.
  (2.1.332, 2026-12-11, #1) What typing there does is on [[claude-code-terminal]].
- `claude stop <id>` stops a session, keeps its conversation, and prints
  `stopped <id>`. `claude rm <id>` removes it and prints `removed <id>`.
  `claude logs <id>` prints its recent terminal output, escape codes included.
  (2.1.332, 2026-12-11, #1 and #7) Not checked yet: how much it prints, and
  how a line redrawn in place looks, which `logsText` turns into one line per
  carriage return (#305).
- What a session did, each tool call and its result, is in its transcript,
  `~/.claude/projects/<folder>/<sessionId>.jsonl`, where `<sessionId>` is the
  UUID `claude agents --json --all` lists. A hand check reads it to see what
  a tool was answered, which `claude logs` does not show whole. (2.1.352,
  2026-12-21, #300)
- `<folder>` is the session's `cwd` with every character that is not a
  letter or a digit as `-`, not only `/` and `.`: a session in
  `…/test-results/probe_573 a.b` wrote to `…-test-results-probe-573-a-b`.
  (2.1.352, 2026-12-29, #573) A path on Windows follows the same rule:
  `C:\Users\...` becomes `C--Users-...`. (2.1.358, 2027-01-01, #586) Not
  checked: the folder of a very long `cwd`.
- The transcript is written with the session's first message. A session
  started with no prompt, idle, has none until you write to it, and a copy
  started with `--resume` has none of its own until its own first message
  ([[claude-code-models-and-effort]]). (2.1.352, 2026-12-29, #573)
- Every listed background session has a job state,
  `~/.claude/jobs/<id>/state.json`, also one that was never written to. It
  holds the session's state, the `detail` of a failure, and for a copy the
  session it was copied from ([[claude-code-models-and-effort]],
  [[claude-code-failed-sessions]]). (2.1.352, 2026-12-29, #573)
- `claude rm <id>` keeps the session's transcript and deletes its job state,
  the folder `~/.claude/jobs/<id>/`. (2.1.352, 2026-12-29, #573)
- `claude attach <id>` on a stopped session resumes it, with its conversation.
  It keeps running after the attaching process ends. (2.1.332, 2026-12-11, #7)

**After the app quits**

- A chat started from the app, answered, and left running is listed again
  after the app quits and starts, and its terminal attaches with the
  conversation. (2.1.332, 2026-12-11, #10)
- With the built app and a chat it started with no prompt: after the app quit,
  the session stayed listed as `idle` with no terminal attached, checked every
  minute for 10 minutes. No idle timeout stopped it in that time. Reopened, the
  app listed the chat as idle and its terminal attached with the conversation.
  (2.1.332, 2026-12-11, #24)

**Names**

- Typing `/rename probe-renamed` into a background session, through
  `claude attach`, answers "Session renamed to: probe-renamed" and changes the
  session's own name at once: `claude agents --json --all` lists it as
  `probe-renamed`, and still does after `claude stop`. (2.1.332, 2026-12-12,
  #115)
- `claude agents --json` has no title or summary of a session. Every session
  the app starts is given `--name`, so Claude Code has no other name for the
  app to show instead of "Chat N". (2.1.332, 2026-12-12, #115)

So the app renames a chat with **Rename**, which leaves the session's name
alone: after a `/rename` a chat would no longer match
`hecaton-<project>-chat-<n>` and would drop out of the app ([[chat-names]]).

**The trust prompt**

- In a folder that has never been trusted, `claude --bg` refuses and prints
  ``Workspace not trusted. Run `claude` in <folder> once and accept the trust
  prompt, then retry.`` (2.1.332, 2026-12-11, #1)
- There the interactive `claude` asks the trust question, and "No, exit" is
  chosen by default: Enter takes it and `claude` ends. Choosing "Yes, I trust
  this folder" does not end it: `claude` goes on as an interactive session.
  (2.1.332, 2026-12-11, #5 and #10)
- A folder inside a trusted folder is trusted too, but a git repo inside it
  is not: `claude --bg` started inside one is refused with the same line.
  (2.1.352, 2026-12-22, #533)

So the app does not wait for that `claude` to end: starting again tries once
more, and closes its terminal once the session runs. If the prompt ends
without trusting, the app tries once and then says so ([[untrusted-folder]]).

**The environment**

- A `claude` started by an app that was itself launched from inside a Claude
  Code session inherits that session's markers, such as
  `CLAUDE_CODE_CHILD_SESSION` and `CLAUDECODE`, and shows "Transcript saving
  is off". An app started from the Dock does not have them. (2.1.332,
  2026-12-11, #5)
- The markers change between versions. Inside a session the environment held
  `CLAUDECODE`, `CLAUDE_PID`, `AI_AGENT` and nine `CLAUDE_CODE_*` variables,
  among them `CLAUDE_CODE_HOST_SHORT_TEMP_DIRS`, which the app's fixed list of
  the time did not have. A background session also had `CLAUDE_JOB_DIR` and
  `CLAUDE_EFFORT`. (2.1.332, 2026-12-12, #84)
- A background session gets its environment from Claude Code's background
  service, not from the `claude --bg` command: a variable set only on that
  command (`HECATON_PROBE_VAR`) did not reach the session. Its commands saw
  its own folder, `~/.claude/jobs/<id>`, as `CLAUDE_JOB_DIR`, and nothing was
  written to the one set on the command. (2.1.332, 2026-12-12, #99)
- A plain `claude` in a terminal, as the app runs it to ask you to trust a
  folder, keeps an inherited `CLAUDE_JOB_DIR` and passes it to its commands
  unchanged. They would see the host job's folder, which is deleted along with
  the host job. Claude Code itself wrote nothing there in one turn. (2.1.332,
  2026-12-12, #99)

So the app removes the markers, matched by name, and `CLAUDE_JOB_DIR` before
it runs `claude` (`sessionEnv`, [[sessions]]). What `CLAUDE_EFFORT` does is
on [[claude-code-models-and-effort]].

## Decisions

- 2026-12-15 (#264): the version, date and issue of a hand check go at the
  end of each fact, since the facts of one check land on several of the six
  pages. Ruled out: a heading per check, as `docs/design.md` had, which does
  not survive a split by topic.

## Gotchas

- **Not verified:** whether a session that has an attached terminal is exempt
  from the idle stop of unattached background sessions, after about an hour.
  The 10-minute check above did not reach it. The first issue that depends on
  it checks it.
- **Not verified:** the full set of `status`, `state` and `waitingFor` values.
  Unknown values must be shown as they are, never hidden: `parseAgentsJson`
  keeps them and `badgeFor` shows them. The first issue that depends on it
  checks it. `state: "failed"` was first seen on a session that failed in
  use (#574).
- A session just started can read as stopped, or be missing, for a poll or
  two. Do not take that as its end: a missing session counts as gone only
  after the grace, and `pastGrace` decides it (see [[agent-session-state]]).
  One about to fail reads as stopped for about 11 seconds before it is
  listed as `failed` ([[claude-code-failed-sessions]]).
- A start with `--resume` and flags is a copy: a new session with a new `id`.
  See [[claude-code-models-and-effort]].
- How a hand check is set up and read, in a trusted folder that no test run
  empties, is on [[hand-checks]].

## Known debt

Nothing yet.
