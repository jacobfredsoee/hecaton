---
title: The taskmaster
summary: The built-in role that leads a team: its session, its two first prompts, the tools it starts with, what it asks the app for, and the dated decisions about the role itself. How its team runs is on led-teams.
updated: 2026-12-16
---

## What it does

The taskmaster is the built-in role at the lead step (#211, [[glossary]]).
In a project that has it on, Start begins with it alone: it reads the issue,
decides whether it is planned first, and asks the app to start or skip the
steps of the path (decisions 25, 27 and 34, see [[decisions]]).

This page holds its session and what it asks the app for, for now. How
its team runs, from the before decision to the after step, is on
[[led-teams]]. Its brief and its steps are "The taskmaster" in section 13
of [`docs/design.md`](../design.md#13-roles) until #273, and section 22
until #276. Those parts fill this page in. Where its team's questions stand
is on [[questions]].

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

**What it asks the app for.** It is the one agent of a team that makes
requests ([[requests]]): to start or skip the before step, and later the
after step; to send the issue back to planning, which begins a planning
round ([[round-limit]]); to answer another agent's question ([[answers]]);
and to ask a librarian one ([[asking-a-librarian]]). It reports only
`needs-you` and `failed`, so a request of its closes a question or a
failure it reported before: the request is what it did next. It is never
asked to rule between the worker and the reviewer: at the round limit the
planner settles it with you (decision 33).

## Decisions

- 2026-12-15 (#211): the taskmaster reports only `needs-you` and `failed`,
  and a request of its closes a question or a failure it reported before.
  `describePair` words "waiting for" from whose approval counts, so a
  `waiting` of its would read "waiting for reviewer"; and without the close
  its badge would stay "needs you" after it went on, which holds
  auto-merge. Ruled out: a `waiting` report for the taskmaster.
- 2026-12-16 (#219): the skill's rule, as the issue words it: skip the
  filing only when every part of every sign-off says "Nothing."; in doubt
  it runs. Ruled out: a skip decided at the start of the issue, before
  there are sign-offs to read.

The decisions about how its team runs are on [[led-teams]].

## Gotchas

Nothing yet.

## Known debt

Nothing yet.
