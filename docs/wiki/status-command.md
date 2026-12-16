---
title: The status command
summary: The team's status file, which the app writes for the status command to read, what it holds and when it is written.
updated: 2026-12-16
---

## What it does

An agent of a team can read where its issue stands with the status command
(#210). The command runs as its own program and cannot see the app's state:
the merge gates live in the main process, and the session states come from
its session list. So the app writes each team's status file,
`teams/<project-id>/<pair-id>/status.json` in its data folder
([[data-on-disk]]), and the command reads it.

The file is built from the view the window gets for the team, so the two
never disagree. The command itself, what it prints and its allowed tool are
in [`docs/design.md`](../design.md#12-event-log-and-the-report-command),
section 12, until #271 moves them here.

## Where the code is

- `src/main/pairs/team-status.ts`: the pure `teamStatus`, what the file
  says, and `statusWriteDue`, whether it is written now. `TeamStatusWriter`
  writes it, and `STATUS_REWRITE_MS` is the minute.
- `src/shared/team-status.ts`: the type `TeamStatus`, `TEAM_STATUS_VERSION`,
  `parseTeamStatus`, and how the command prints it. Shared, so the command
  bundles it.
- `src/main/index.ts`: the one `TeamStatusWriter`, over every team of the
  project that is not queued, built from `pairSource` and the agents view.
- `src/main/pairs/service.ts`: `PairService` calls `writeStatus` where the
  file is due (below).
- `src/main/platform/paths.ts`: `teamStatusFile(projectId, pairId)`.
- Tests: `src/main/pairs/team-status.test.ts`,
  `src/shared/team-status.test.ts`, `e2e/status.spec.ts`.

## How it works

**What it holds.** Version 2 (#213):

```json
{
  "version": 2,
  "writtenAt": 1797331715571,
  "issue": { "key": "fredsoe-io/app#12", "title": "Mirror figure" },
  "team": { "id": "pair-7", "status": "running", "standing": "in review",
            "round": { "current": 1, "max": 3 } },
  "agents": [{ "id": "worker-1", "role": "worker", "step": "build",
               "state": "asked the taskmaster" }],
  "questions": [{ "agent": "worker-1", "text": "Include archived rows?",
                  "state": "with the taskmaster" }],
  "attention": null,
  "stuck": null,
  "pullRequest": { "number": 571, "url": "https://github.com/fredsoe-io/app/pull/571",
                   "checks": "running", "conflicts": "none" },
  "gates": [{ "name": "checks", "label": "Checks", "open": false,
              "reason": "2 checks are still running." }],
  "hold": null,
  "events": [{ "time": "...", "agent": "worker-1", "text": "opened PR #571" }]
}
```

- `standing` is the strip's line, or `done` for a done team. `round` is
  `null` for a team with no review step (#198).
- `step` is the agent's role's step, or `null` for a question librarian,
  which is at no step (#220, `agentStep`, [[question-librarian]]). `state` is its label in the team's block.
- `questions` is every open question, the oldest first: the agent that
  asked it, so the taskmaster knows whom to answer, its text, and where it
  stands as the strip's Questions list says it, such as "with the
  taskmaster", "with a librarian" or "passed to you" ([[questions]]). The command prints them
  under "Open questions", one line each, or "Open questions: none".
- `attention` is what the reconciler found that needs you.
- `stuck` is set while the team runs and is stuck: the gate that holds it,
  why, and since when nobody acted.
- `gates` are the gates the project has on, in the merge view's order, or
  `null` before they are read. `hold` is the after step that holds the merge
  (#217), or in a led team the wait for the taskmaster's decision about it
  (#219). `checks` and `conflicts` are `null` until read.
- `events` is the team's whole timeline.

**When it is written.** The reconciler writes it in each run, for each team
that has started:

- first, before it types any line, so an agent that a hand-off wakes reads
  what woke it;
- then at the end of the run;
- once more for a team that is stopped, marked done after a merge, or done
  clarifying its issue, before the change that lets its event log go.

`statusWriteDue` decides: while the team runs, when what the file says
changed, and at least once a minute, so `writtenAt` shows the app is alive.
A team that has ended gets its file once more and never again, and a team
that ended before the app started is not written. The file is written whole,
to a temporary file renamed over it, readable by you only (`0600`). The
folder is never emptied. A file that cannot be written is logged and tried
again in the next run.

## Decisions

- 2026-12-16 (#213): version 2 holds every open question, each with where
  it stands, in place of version 1's one `question`, since a team can have
  several open at once and the taskmaster answers each by the asker's id.
  Ruled out: keeping `question` next to the list.

## Gotchas

- `parseTeamStatus` refuses a file of any other version than
  `TEAM_STATUS_VERSION`, and one whose fields do not have their shape.
- Queued teams have no file: they have not started.

## Known debt

- 2026-12-15 (#289): the opening comments run past their width. Line 2 of
  `src/shared/team-status.ts` is 110 characters, past Prettier's
  `printWidth` of 100, which Prettier does not wrap in comments, and line 2
  of `src/main/pairs/team-status.ts` is 85, past the 80 it wraps at.
