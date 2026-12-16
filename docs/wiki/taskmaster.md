---
title: The taskmaster
summary: The built-in role that leads a team: its session, its two first prompts and the tools it starts with, and the dated decisions about it.
updated: 2026-12-16
---

## What it does

The taskmaster is the built-in role at the lead step (#211, [[glossary]]).
In a project that has it on, Start begins with it alone: it reads the issue,
decides whether it is planned first, and asks the app to start or skip the
steps of the path (decisions 25, 27 and 34, see [[decisions]]).

This page holds its session for now. What it does while the team works, its
brief and its steps are in [`docs/design.md`](../design.md): "Built for
teams" and "Requests" in section 11 until #269 and #270 move them, "The
taskmaster" in section 13 until #273, and section 22 until #276. Those parts
fill this page in. How it asks a librarian is on [[asking-a-librarian]], and
where its team's questions stand on [[questions]].

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`: `startPair` starts its
  session at Start, `restartAgent` starts it again through `startFromBrief`
  after its session was removed, and `allowedTools` gives it its allow
  rules.
- `src/main/pairs/assignment.ts`: `startingRoles`, which gives Start the role
  at lead alone when the project has one on.
- `src/main/roles/builtin.ts`: `leadKickoff` and `leadRestartKickoff`, its
  two first prompts, and `leadValues`, its brief's values ([[agent-start]]).
- `resources/roles/taskmaster.md`: its role file and brief.
- Tests: `src/main/pairs/service.test.ts` and `e2e/taskmaster.spec.ts`.

## How it works

**Its session.** In a led team, Start starts the taskmaster's session alone.
The other agents are in the team's record from Start, with no session
([[team-records]]). It is named `hecaton-<project>-<number>-taskmaster`
([[session-names]]) and runs in the base folder, as every agent of a team does,
on the model and effort the project gives the role ([[models-and-effort]]).
It starts with its brief and a fixed first prompt with only the issue's key
filled in, `leadKickoff`:

```
Lead issue <key>. Read it and decide whether it is planned first. Your brief has the steps.
```

It starts with the allow rules for the report, request and status commands
and for reading its team's messages folder ([[sessions]]).

**Started again.** When its session was removed, Restart starts it again
with a first prompt of its own, `leadRestartKickoff`:

```
You were started again. Run the status command and continue from what is there. Your brief has the steps.
```

It has no branch or pull request of its own to read again, so it does not
get `restartKickoff`, which the other agents of a team get
([[team-agent-starts]], and the decision of #211 on [[agent-start]]).
Restart of a stopped session attaches to it, as for any agent.

## Decisions

- 2026-12-15 (#211): a team led by the taskmaster gets its checkout at
  Start, as any team, so the checkout is held while the issue is planned.
  The issue chose this as the default, and Jacob may change it. Ruled out,
  for now: preparing the checkout when the worker starts.
- 2026-12-15 (#211): the taskmaster reports only `needs-you` and `failed`,
  and a request of its closes a question or a failure it reported before.
  `describePair` words "waiting for" from whose approval counts, so a
  `waiting` of its would read "waiting for reviewer"; and without the close
  its badge would stay "needs you" after it went on, which holds
  auto-merge. Ruled out: a `waiting` report for the taskmaster.
- 2026-12-15 (#211): the strip says "deciding" until the taskmaster's
  request is carried out, then "planning" while the planner it brought in
  plans, as for Clarify and the round limit. The issue said "deciding"
  until the before step is settled, "then what it says today"; "planning"
  is what the strip says while a planner works. Ruled out: "deciding" until
  the planner is done, since the decision has been made by then.
- 2026-12-15 (#212): when another agent of a led team fails, you are
  notified as before and the taskmaster is woken too. The issue chose
  this as the default, and Jacob may change it so that a failure goes to
  the taskmaster first, as a question does in #213. Ruled out, for now:
  the failure going to the taskmaster alone.
- 2026-12-15 (#212): a silent taskmaster needs you after five minutes
  from its session's start, only while the before step is still
  deciding, and nothing is typed into it. A refused request does not end
  the silence, since it still has to decide. The wait reuses the
  service's `stuckAfterMs`, so `HECATON_E2E_STUCK_MS` shortens both.
  Ruled out: a test variable of its own.
- 2026-12-15 (#212): a failed worker during a planning round still shows
  the team as `failed`, which ranks above `planning`, and still needs you,
  as the issue said to leave it.
- 2026-12-16 (#219): in a led team the taskmaster decides whether the
  after step runs (decision 25). One pure `afterStepCall` says `ask`,
  `waiting`, `skipped` or `undecided`, and `mergeHold` reads the same
  skip; the skip is read from the log each time, as the before step's
  is. Ruled out: keeping it in the team's record, which the issue left
  open.
- 2026-12-16 (#219): a taskmaster stopped, gone or failed lets the
  librarian run at once, and is not handed the line, so no "A hand-off is
  waiting" shows. Ruled out: the line waiting for a Restart, which would
  hold the issue up (decision 25).
- 2026-12-16 (#219): the wait after the line is #212's five minutes
  through `silentSince`, counted only while the taskmaster is idle, and
  only an accepted request ends it. This follows the issue's rule over its
  summary ("five minutes at the most"), as #212 and #213 do. Ruled out: a
  wait of its own.
- 2026-12-16 (#219): the line is worded from the role at `after`, "signed
  off" alone when no approval counts. Ruled out: "librarian" written into
  it, since the decisions read a role's step, never its name.
- 2026-12-16 (#219): the skill's rule, as the issue words it: skip the
  filing only when every part of every sign-off says "Nothing."; in doubt
  it runs. Ruled out: a skip decided at the start of the issue, before
  there are sign-offs to read.

## Gotchas

Nothing yet.

## Known debt

Nothing yet.
