---
title: The status command
summary: The status command, with which an agent of a team reads where its issue stands, what it prints and when it fails, and the team's status file the app writes for it, what it holds and when it is written.
updated: 2026-12-22
---

## What it does

An agent of a team can read where its issue stands with the status command,
`hecaton-status` (#210). The command runs as its own program and cannot see
the app's state: the merge gates live in the main process, and the session
states come from its session list. So the app writes each team's status
file, `teams/<project-id>/<pair-id>/status.json` in its data folder
([[data-on-disk]]), and the command reads it and prints it as plain text. It
only reads, so it works whether or not the app is running.

The file is built from the view the window gets for the team, so the two
never disagree. The command shares its opening and its build with the other
agent commands ([[agent-commands]], [[building-agent-commands]]).

## Where the code is

- `src/main/pairs/team-status.ts`: the pure `teamStatus`, what the file
  says, and `statusWriteDue`, whether it is written now. `TeamStatusWriter`
  writes it, and `STATUS_REWRITE_MS` is the minute.
- `src/shared/team-status.ts`: the type `TeamStatus`, `TEAM_STATUS_VERSION`,
  `parseTeamStatus`, and `formatTeamStatus`, which prints it, with `oneLine`,
  `ago`, `STATUS_EVENTS` and `STATUS_OLD_MS`. Shared, so the command bundles
  it. It imports `statusRuns` from `src/shared/pairs.ts`, where the rule
  "starting, running or merged" lives ([[team-records]]).
- `src/cli/team-status.ts`: the command's `main`, built to `status.cjs`.
  `src/cli/team-status-args.ts`: `TEAM_STATUS_USAGE` and
  `parseTeamStatusArgs`.
- `src/main/events/command.ts`: `teamStatusCommandLine` and
  `teamStatusAllowRule`.
- `src/main/index.ts`: the one `TeamStatusWriter`, over every team of the
  project that is not queued, built from `agentsSourceOf`, that is `PairService.agentsSource`, and the agents view.
- `src/main/pairs/service.ts`: `PairService` calls `writeStatus` where the
  file is due (below). The private `endTeam` is where a team ends: it saves
  the team's latest record with how it ended, writes the last file, then
  calls `onChange`. `stopPair`, `cleanUp` (step `mark-done`) and
  `advanceClarify` all end a team through it.
- `src/main/platform/paths.ts`: `teamStatusFile(projectId, pairId)`.
- Tests: `src/main/pairs/team-status.test.ts`,
  `src/shared/team-status.test.ts`, `src/cli/team-status-args.test.ts`,
  `test/team-status-cli.test.ts`, `e2e/status.spec.ts`.

## How it works

**The command.**

```
hecaton-status --file <the team's status file> [--all]
```

It is built to `out/cli/status.cjs`, next to `report.cjs`, and run the same
way ([[report-command]]). `status.cjs` is not `statusline.cjs`, the status
line command. Every brief of a team gets the command line with `--file`
filled in as `{{status}}` ([[brief-values]]), and a
session whose brief uses it starts with its allow rule ([[sessions]]). It
has no token: it writes nothing, and the file is readable by you only.

**What it prints.**

```
Issue fredsoe-io/app#12: Mirror figure
Team pair-7: running. In review, round 1 of 3.
As of 2026-12-14 10:32:05, 4 seconds ago.

Agents
  worker-1    worker    build   waiting for reviewer
  reviewer-1  reviewer  review  working

Open questions: none
Needs you: nothing

Pull request
  #571 https://github.com/fredsoe-io/app/pull/571
  Checks: running. Conflicts: none.

Gates
  open    Approved: reviewer-1 approved abc1234.
  closed  Checks: 2 checks are still running.
  open    Blockers: No open blockers.
  open    Main healthy: The latest run on main passed.

Events (the latest 40 of 52, oldest first)
  10:14:03  worker-1    opened PR #571
  ...
```

- The team line adds where the team stands when that says more than its
  status, and the round while there are rounds.
- An agent at no step, a question librarian, shows `-` as its step.
- `Open questions` has one line per open question, the oldest first, such
  as `worker-1 asks (with the taskmaster): Include archived rows?`.
- "Needs you" is what the reconciler found and a stuck gate, as the strip
  shows them.
- Before a pull request it prints `Pull request: none yet`, and before the
  gates are read `Gates: not read yet`. A gate the project has off is not
  printed, and the after step that holds the merge (#217) is one more closed
  row. With every gate off and no such hold it prints `Gates: none`.
- It prints the latest 40 events (`STATUS_EVENTS`), and every event with
  `--all`; with none yet, `Events: none yet`. The app's own events show as
  `app`.
- When the file of a team that still runs, up to its clean-up after a
  merge (`statusRuns`), is more than two minutes old, it adds `This is old.
  The app may not be running.` under the time. A team that has ended keeps
  its last file, so its age says nothing.
- Every text from outside, such as the issue's title or a question, is
  printed as one line with no control characters (`oneLine`).

**When it fails.** It exits 0 when it printed. With no file yet in the
team's folder it prints `No status yet. The app writes it within a few
seconds. Try again.` and exits 1. With no such folder, or a file that is not
a status file of this version, it says to check `--file` against the brief
and exits 1; a file it cannot read it names with the error, and exits 1. A
mistake of shape exits 2 and says what to fix ([[agent-commands]]): no
`--file`, one given twice or with no value, an unknown flag, any other
argument, or a `--file` that is not an absolute path to `status.json` in a
team's folder, `teams/<project>/<pair>/`.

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
  taskmaster", "with a librarian" or "passed to you" ([[questions]]).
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
  clarifying its issue, before the change that lets its event log go: the
  one `PairService.endTeam` does for all three.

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
- 2026-12-18 (#393): the three places that end a team (stopped, done after a
  merge, done clarifying) call one private `PairService.endTeam`, so the
  order of #210 (record saved, last status file written, then the window
  told, which lets the event log go) is written once and cannot drift
  between them. `ending` is `Partial<PairRecord>` with `status` required, so
  each caller passes only the fields it sets (`attention`, `endedAt`), and
  its own hook (`onPlanned`, `onRepoHealth`, none for a stop) stays with the
  caller. `stopPair` now saves the latest record from the store, not the one
  it read first, as the other two always did. Ruled out: a flag or a branch
  per caller in the helper.

## Gotchas

- `parseTeamStatus` refuses a file of any other version than
  `TEAM_STATUS_VERSION`, and one whose fields do not have their shape.
- Queued teams have no file: they have not started.

## Known debt

- 2026-12-15 (#289): a line of the opening comment of
  `src/main/pairs/team-status.ts` is 85 characters, past the 80 it wraps
  at. Prettier does not wrap comments.
