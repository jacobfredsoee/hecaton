---
title: Claude Code failed sessions
summary: What was checked by hand about a background session Claude Code could not start: how it is listed, its job state and the reason in it, and what attach, logs and rm do with it.
updated: 2026-12-29
---

## What it does

Claude Code can list a background session it could not start as `failed`.
Such a session is rare: `ffd9494b` in #573, started on a conversation that
was gone, was the only one among 1,505 listed on one computer. A
`--resume` of a session that has no transcript fails the same way
([[claude-code-models-and-effort]]). Its listing gives no reason, and only
its job state ([[glossary]]) says why. This page
holds what was checked by hand about such a session. What the app shows
for one is on [[chats-and-talks]], and the rest of the hand checks on
sessions on [[claude-code-sessions]].

## Where the code is

- `src/main/sessions/claude.ts`: `ClaudeBackgroundRunner.list` reads the job
  state of a session listed as `failed`, and of no other, in its private
  `failure`. `jobStateFile` gives the file's path under the runner's private
  `claudeDir()`: the `claudeDir` of `ClaudeRunnerOptions`, or your
  `~/.claude` when it is left out. The id is checked against `SESSION_ID`
  before it names a folder.
- `src/main/sessions/parse.ts`: `parseFailure`, pure, reads the reason from
  a job state's text.
- `src/main/sessions/runner.ts`: `SessionInfo.failure`, the reason, null for
  every session that has not failed and for one whose reason could not be
  read.
- `src/main/sessions/agents.ts`: `badgeFor`, "failed" for a session with no
  `status` and `state: "failed"`.
- Tests: `parse.test.ts` holds the listing and the job state of the check
  below; `claude.test.ts` runs `list` against the fake `claude`, whose job
  states are kept as Claude Code keeps them ([[testing]]).

## How it works

Checked with a throwaway `hecaton-probe-failed` started on a conversation
that does not exist, in a folder under the git-ignored `test-results/` of a
checkout, with the session markers removed ([[hand-checks]]). (2.1.352,
2026-12-29, #574)

- `claude --bg --name <name> --resume <a random UUID>`, with no prompt,
  prints `backgrounded · <id> · <name> (idle — send a prompt to start)` and
  exits 0. The new session's `id` is the first 8 characters of that UUID,
  and its `sessionId` is the UUID.
- `claude agents --json --all` lists it at first with no `status` and
  `state: "blocked"`. About 11 seconds after the start it is listed as
  `{"id": "<id>", "kind": "background", "state": "failed", ...}`, with no
  `status` and no reason.
- The reason is in the session's job state,
  `~/.claude/jobs/<id>/state.json`, which every listed session has
  ([[claude-code-sessions]]). Failed, it said `"state": "failed"`,
  `"tempo": "idle"` and `"detail": "source session <uuid> not found"`.
- `detail` holds a note for a session that has not failed too. Before it
  failed, the same file said `"state": "working"`, `"tempo": "blocked"` and
  `"detail": "(idle — send a prompt to start)"`.
- `claude attach <id>` on it prints `Session <id> can't start — <detail>`
  and exits 1 at once. It is still listed as `failed` afterwards: attaching
  does not bring it back.
- `claude logs <id>` prints
  `Couldn't read logs for <id> — session not found — it may have already ended`
  and exits 1.
- `claude rm <id>` prints `removed <id>` and exits 0. A failed session is
  removed as any other, its job state with it ([[claude-code-sessions]]).

So the app shows such a session as "failed", with the job state's `detail`
as its reason, and offers **Remove**, not **Restart** ([[chats-and-talks]]).

## Decisions

- 2026-12-29 (#574): the job state is read only for a session listed as
  `failed`, so a poll every 3 seconds opens no file per session. Ruled out:
  reading every session's job state.
- 2026-12-29 (#574): `parseFailure` takes `detail` only when the file's own
  `state` is `failed`, since a session that has not failed keeps a note of
  its own there. A missing file, one that is not JSON, or one with no
  `detail` gives no reason, and the session still counts as failed.

## Gotchas

- The listing gives no reason for a failed session, and `claude logs`
  cannot read one: the job state is the only place that says why.
- A session about to fail is listed for about 11 seconds with no `status`
  and `state: "blocked"`, so it reads as stopped until it is listed as
  `failed`.
- Only `sessions/` knows Claude Code's folder layout. A test points the app
  at the fake's job states with `HECATON_E2E_CLAUDE_DIR`
  ([[end-to-end-tests]]), never at your `~/.claude`.

## Known debt

- 2026-12-29 (#576): `join(homedir(), '.claude')` is written twice, in
  `src/cli/guard.ts` and in `ClaudeBackgroundRunner`'s private `claudeDir`
  in `src/main/sessions/claude.ts`. A third copy makes it a `tech-debt`
  issue.
- 2026-12-29 (#576): the job state's path is written twice: `jobStateFile`
  in `src/main/sessions/claude.ts`, and a function of the same name in
  `test/fakes/fake-claude.cjs`, which cannot import TypeScript.
