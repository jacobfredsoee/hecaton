---
title: The round limit and planning rounds
summary: How the rounds of requested changes are counted, what happens at the round limit, how the planner is brought in for a planning round and what the team does while it runs and after, and how a planning round the taskmaster began differs.
updated: 2026-12-23
---

## What it does

A worker and a reviewer that disagree `maxRounds` times
([[project-settings]]) mean the issue was not clear (decision 33, see
[[decisions]]). So in a project with a role at `before` on, the planner, the
verdict that reaches the round limit starts a planning round instead of
needing you (#207): the planner joins the team, settles the issue with you,
and once it reports `planned` the worker reads the issue again and the count
of rounds starts over. The taskmaster is not asked to rule. With the planner
off, the team stops at the round limit and needs you (decision 14).

In a led team, the taskmaster's request to start the before step begins a
planning round too (#212). It runs the same way, but the count of rounds
goes on after it, unless it reaches the limit.

## Where the code is

- `src/main/pairs/rounds.ts`: `nextRounds`, the one rule for the rounds,
  with `Rounds`, `NO_ROUNDS`, `PlanningRoundReason` and `bringsInBefore`.
- `src/main/pairs/planning.ts`: `decidePlanning`, what a round at the limit
  needs now (`PlanningStep`).
- `src/main/pairs/team.ts`: `decideTeam`, which holds hand-offs back at the
  limit, gives `plan`, hands off the planned lines and sets the
  `round-limit` attention.
- `src/main/pairs/describe.ts`: `describePair`, the phase, the round and the
  "waiting for planner" badges.
- `src/main/pairs/service.ts`, on `PairService`: `startPlanning`, with
  `addStepAgent`, which start the planner with `TeamAgentStarts.planner`, through `retryStart` in
  `advance`. The planner added is the role `teamStepRole` gives at
  `before`: the one the taskmaster picked there, else the one on
  ([[lead-pick]]).
- `src/main/roles/builtin.ts`: `PlanningReason`, `planningKickoff`,
  `planningLine` and `plannedLine`; `roundLimitSentence`, what the worker's
  and the reviewer's briefs say of the limit.
- Tests: "the round limit", "a planning round at the round limit (#207)"
  and "a planning round a request of the lead began" in
  `src/main/pairs/team.test.ts`, the #207 and #212 cases in
  `describe.test.ts` and `service.test.ts`, and `e2e/round-limit.spec.ts`
  and `e2e/taskmaster.spec.ts` ([[end-to-end-tests]]).

## How it works

**The count.** `nextRounds` reads the rounds from the log, given the team's
`maxRounds`: `count`, the accepted `request-changes` verdicts since the
count last started over, and `planning`, the round that runs, with its
reason (`round-limit` or `request`) and `since`, the time of the line that
began it. `decideTeam`, which hands off, and `describePair`, which shows the
round, both walk the log with it, so they always agree. A fix is no round
([[fixes-and-conflicts]]).

**At the round limit.** The verdict that brings the count to `maxRounds` is
held back, and from then on no push, verdict or fix is handed off, and no
agent at review or after is started. With a role at `before` on in the
project, a planning round begins. The switches as they are at each run
decide: switching the planner on while a team stands at the limit starts
one. With none on, the team needs you: "Changes were requested 3 times, the
most this project allows. No more hand-offs are delivered. Read the pull
request and decide how to go on."

**It starts.** The planner joins the team as one more agent, `planner-1`
with a fresh token, in the record before its session starts
([[new-team-agent]]). Its session, `hecaton-<project>-<number>-planner`
([[session-names]]), runs in the base folder, as every agent of a team does
([[agent-start]]), with its brief for an issue (#205), which names the
repo's own folder, and the first prompt `planningKickoff`:

```
Changes were requested <N> times on pull request #<n> for issue <key>. Read the issue and the pull request, find what the worker and the reviewer disagree about, and settle it with the human. Your brief has the steps.
```

The app then writes `planning-started` with the `reason` `round-limit`, the
verdict as `source`, the pull request, the count as `rounds`, and the
agent, stamped with the time before the start, so every report of the round
comes after it. A start that fails shows "Could not start the planning
round: `<why>`. Trying again in a minute." and is tried again after a minute
([[team-agent-starts]]).

**While it runs,** the strip says "planning" and never "round limit", and
no round-limit alert or notification is raised. The badges of the agents at
rest, but the planner's and the taskmaster's, say "waiting for planner". The
planner's questions make the issue need you, as any agent's: you answer in
its terminal. If its session stops or is removed, the team needs you, "The
planning round waits for the planner, but its session is stopped. Restart it
to go on.", or "... is gone. Restart it to start it again.", and Restart
brings it back ([[stuck]]).

**When it reports `planned`,** the round is over and the count starts again
at zero, so the strip says "round 1 of 3" again. The agent that reported the
pull request is typed, once, when it is idle, `plannedLine` with the review:

```
The planner updated issue <key>. Read it again, then the latest review on PR #<n>, and continue.
```

It is a hand-off, recorded with `handoff-delivered`, so it is never typed
again after a restart ([[hand-offs]]). From then on hand-offs run as before,
a fix for failed checks included.

**The next time.** The planner's session stays, idle, until the team is
cleaned up. When `maxRounds` more changes are requested, the same planner is
brought back with `planningLine` typed into it once it is idle, and the app
writes `planning-started` again:

```
Changes were requested <N> more times on PR #<n>. Read the issue and the pull request again, and settle it with the human.
```

A round that has begun runs to its `planned`, also if the planner is
switched off meanwhile.

**Once.** `decidePlanning` says what is due: start the planner, type its
line, wait, or say its session stopped or is gone. `decideTeam` gives a
start or a line as `plan`, and `advance` carries it out with
`startPlanning`, once per verdict that reached the limit: a
`planning-started` in the log means the round has begun, and `startPlanning`
keeps the ones it did in this run of the app. A line to type goes ahead at
once, also within the minute after a failed start.

**A planning round the taskmaster began (#212).** A request of the
taskmaster's that starts the before step or brings its planner back
([[requests]]) begins a round: the app's answer, `request-done` with the
step `before` and the outcome `started` or `brought-back`
(`bringsInBefore`). The app writes no `planning-started`. Its first decision
does this when it has the issue planned first, and later on it sends the
issue back to planning ([[led-teams]]).

- **While it runs**, the team shows it as a round at the round limit: the
  strip says "planning", and the badges of the agents at rest say "waiting
  for planner". A verdict that does not reach the limit is still handed
  off, and so are a push and a fix.
- **When the planner reports `planned`**, every agent at build that was
  started at or before the round began, by its step and its `startedAt`, is
  typed once, when it is idle, `plannedLine` without the review: "The
  planner updated issue `<key>`. Read it again, and continue." That covers a
  worker that failed before it opened a pull request. One started after the
  round began, as at the first decision, reads the planned issue anyway.
  Each agent whose question the taskmaster sent to planning in the round
  (#213, [[questions]]) gets the same line, once, whatever its step, such
  as a reviewer; one at build is not typed it twice. The count goes on, and
  a push that follows is reviewed as usual.
- **The round limit in it.** Once the count reaches `maxRounds`, during the
  round or already when it begins, the round is one at the round limit:
  the verdict that reached it is held back, nothing more is handed off, and
  at `planned` the agent that reported the pull request gets the line with
  the review, and the count starts over. The planner is not typed the
  round-limit line: it is planning already.

## Decisions

- 2026-12-15 (#212): after a planning round the taskmaster began, every
  agent at build that was started before the round began reads the issue
  again, chosen by the `step` fact and its `startedAt`
  ([[team-agent-starts]]). Ruled out: #207's rule, the agent that reported
  the pull request, which would leave a worker that failed before opening
  one waiting for ever.
- 2026-12-15 (#212): the line it gets is #207's `plannedLine` without the
  review, which #207 left for this issue; its signature became
  `plannedLine(issueKey, fromRole, reviewOn)`, since there may be no pull
  request. Ruled out: a new line, and a change to the worker's brief.
- 2026-12-15 (#212): after such a round the count of rounds goes on, as
  the issue said, unless the count reaches the round limit during the
  round or already when it begins: the round is then one at the round
  limit, so the review held back at the limit reaches the worker, the
  count starts over, and `describePair` agrees with `decideTeam`
  (`nextRounds` takes `maxRounds`). Found in review: the first version
  kept the round's `request` reason to its end and lost the held-back
  review. Ruled out: writing `planning-started` when the limit is reached
  during the round, which would have typed the round-limit line into a
  planner that is already planning.
- 2026-12-15 (#212): a round at the round limit stays one when the
  taskmaster asks for planning during it, so the held-back review is never
  lost.

## Gotchas

- Only a `planned` that ends a round at the round limit starts the count
  over. One that ends a round the taskmaster began below the limit does
  not.
- Only a round at the round limit holds fixes back. In a round the
  taskmaster began below it, a fix goes to the worker while the planner
  sits idle asking you ([[fixes-and-conflicts]]).

## Known debt

- 2026-12-21 (#506): `planningLine` in `src/main/roles/builtin.ts` calls
  `counted(reason.rounds, 'more time', 'more times')`, with the plural that
  `counted` makes by default; `counted(reason.rounds, 'more time')` says the
  same.
