---
title: The reconciler
summary: The run that moves every team from Start to a cleaned-up merge: the states a team goes through, the seven steps, when a run happens and in what order, where your requests are carried out, and the clean-up after a merge.
updated: 2026-12-22
---

## What it does

The reconciler is the app as controller (decision 6, see [[decisions]]): a
run reads what is true now, the teams' records, their event logs, the
session list and GitHub, and takes the next step for each team. Nothing
supervises the agents but this run over the log (decisions 7 and 8). A run
does nothing a run before it already did, so a run cut off halfway, or one
after a restart, simply goes on ([[restart-and-reload]]).

A team goes through these states:

```
(queued) -> start -> implementing -> in review -> approved -> merged -> cleaned up
                                        ^    |
                                        |    v
                                 changes requested (rounds, at most maxRounds)
```

A team with no role at review has no review and no rounds ([[teams]]). A
team with a role at after files what the issue taught before the merge
([[path]]). A team led by a taskmaster first decides whether its issue is
planned ([[led-teams]]).

Side states, each of which needs you: `needs you` (a question that comes to
you; in a led team only one the taskmaster passed on or could not take,
[[questions]]), `permission prompt` (from the session list), `round limit`,
`checks limit`, `stuck`, `failed` and `stopped`. With a role at `before` on,
the round limit is a `planning` round instead (#207), which needs you only
when its planner asks.

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`: `reconcile`, one run for
  a project; `runOnce`, the run in order; `handleRequests` and `carryOut`,
  your requests through `decide`; `acceptStart`, the one place a start
  `decide` accepted is carried out and answered, and `notListed`, its answer
  when the project or the issue is gone; `advance`, a running team's run
  ([[team-run]]);
  `advanceClarify` ([[teams]]); `advanceQueue` ([[queue]]); `cleanUp`, step
  7; `endTeam`, where a team ends ([[status-command]]).
- `src/main/pairs/service.ts`, on `PairService`: `agentsSource`, a team's facts
  for the agents pane and its status file, reads the rules the reconciler
  reads through the same private helpers: `approver()`, `beforeStepOn()`
  (also in `teamState`) and `questionWait()` (also in `describe`).
- `src/main/pairs/decide.ts`: `decide`, which starts, queues or refuses a
  team, stops one and removes one ([[queue]]).
- `src/main/pairs/assignment.ts`: `startingRoles`, the roles Start starts.
- `src/main/pairs/team.ts`: `decideTeam`, with `TeamState` and
  `TeamDecision`, steps 2 to 4.
- `src/main/pairs/rounds.ts`: `nextRounds`, the count of rounds.
- `src/main/pairs/cleanup.ts`: `decideCleanup`, the steps of the clean-up.
- `src/main/pairs/events.ts`: `PairEventFollower`, which reads each team's
  log.
- `src/main/index.ts`: `reconcileAll` on a 10-second timer, and the other
  places that start a run.
- Tests: `src/main/pairs/decide.test.ts`, `team.test.ts`,
  `cleanup.test.ts` and `service.test.ts`, and `e2e/flow.spec.ts`, the
  whole flow from adding a project to a cleaned-up merge
  ([[end-to-end-tests]]).

## How it works

**When a run happens.** For every project every 10 seconds and when the
session list changes, and for one project when the event follower has read
new lines of a team's log, when its issue list changes, when its "Teams at
once" changes, and when you start, clarify, stop, remove, merge or
restart, or change auto-merge or a model, when auto queue asks for a
start or a removal ([[auto-queue]]), and when an agent of a team has given
itself a new name ([[chat-names]]). Runs of one project never
overlap: each waits for the one before (`reconcile`).

**A run, in order** (`runOnce`): the names the agents of its teams gave
themselves (`'names'`, #532, [[chat-names]]); your requests (auto-merge
switches, Restart and a change of model first, then Start, Clarify, Stop
and Remove through `decide`, then Merge); then each team: a running team's run
(`advance`, [[team-run]]), a team that clarifies (`advanceClarify`), and a
merged team, whose requests are refused and which is cleaned up from the run
after its merge on; then the queue ([[queue]]); then the watch on the default branch
([[merging]]) and the status files ([[status-command]]).

**Requests sent together.** A run takes every request waiting when it
begins, and `decide` takes the starts in the order they were sent. So
requests sent at the same moment, as auto queue sends its own, land in one
run, in order. A start `decide` accepts in a run counts as worked on for a
later **Start when unblocked** in the same run, so a blocker queued first
lets the issue it blocks wait for it ([[blocked-by]]).

**An accepted start.** `carryOut` carries out what `decide` returned, in
order. A start it accepted, to start now (`start-pair`), to queue
(`queue-pair`) or to wait for its blockers (`wait-pair`), goes through
`acceptStart`, which is given only the call that differs, `startPair` or
`queuePair`. It looks the issue up, brings back an issue you took out of
auto queue when the start is yours ([[auto-queue]]), and answers with the
start, or with "`<issue>` is not in the issue list." (`notListed`) when the
project or the issue is gone. Clarify (`start-clarify`) gives the same
answer but does not go through `acceptStart`, since it brings nothing back.

**The seven steps for each team.**

1. **Start.** `decide` checks the cap and the issue ([[queue]]). The
   executor (`startPair`) builds the team's record ([[team-records]]), each
   agent with a fresh token ([[new-team-agent]]), prepares a checkout slot
   and the issue's branch ([[checkout-slots]]), writes `started`, and
   starts the roles `startingRoles` picks by step: the role at `lead`, the
   taskmaster, when the project has one on (#211), else the role at
   `build`, the worker ([[team-agent-starts]]). A start that fails at any
   point frees the slot and marks the team `failed` with the reason.
2. **Step starts.** The agents at `review` start once a `pr-opened` was
   reported and GitHub shows an open pull request from the team's branch
   with that number. A team with no role at review starts nobody and asks
   GitHub nothing ([[teams]]). The agents at `after` start once the pull
   request is approved and signed off ([[path]]); in a led team the
   taskmaster is asked instead (#219), and the agents at `build` start once
   it has settled the before step (#211, [[led-teams]]). A request of the
   taskmaster starts a step as well (#208, [[requests]]).
3. **Hand-offs.** When an agent reports what another must act on, the app
   types one fixed line into the other's session once it is idle
   ([[hand-offs]]).
4. **Round limit.** Once the rounds reach `maxRounds`
   ([[project-settings]]), the verdict that reached it is held back, and no
   push, verdict or fix is handed off. With a role at `before` on in the
   project, a planning round begins (#207, [[round-limit]]). Else the team
   needs you, with a limit of 3: "Changes were requested 3 times, the most
   this project allows. No more hand-offs are delivered. Read the pull
   request and decide how to go on."
5. **Gates.** The merge gates the project has on are gathered, from its
   settings as they are now (#197, [[merge-gates]]).
6. **Merge.** With auto-merge on, the team merges when its approval is not
   your click on Merge, every gate it has on is open, and the after step
   does not hold the merge ([[merging]], [[approval]]).
7. **After the merge.** The team is cleaned up from the next run on (below),
   and the default branch is watched ([[merging]]).

**Rounds** are the accepted `request-changes` verdicts of the whole team
since the start, or since the latest `planned` that ended a round at the
round limit. A planning round the taskmaster began below the limit does not
start the count over (#212). One pure `nextRounds` walks the log for
`decideTeam` and `describePair` alike, so the hand-offs and the strip agree.
A team with no review step has no rounds.

**The clean-up after a merge (step 7).** The pure `decideCleanup` returns
the steps still to do, from what is true now: stop the sessions still
running (stopped, not removed, so their conversations are kept), release
the slot if it is still held, write `cleaned` if it is not written, and mark
the team `done` (through `endTeam`). So a clean-up cut off halfway simply runs again. It starts
from the run after the merge, and does nothing while the session list has
not loaded. When a step fails, such as a main checkout that cannot be
switched, the team shows "Cleaning up after the merge failed: `<why>` Fix
it, and the app tries again.", which needs you, and the next run tries
again. A done team is listed under Done in the agents pane, a group that
starts collapsed ([[agents-pane]]), with its stopped sessions. Its last
status file is written, and the issue list is fetched again ([[merging]]).

## Decisions

The numbered decisions behind it are 6, 7, 8 and 19 ([[decisions]]).

- 2026-12-17 (#367): the agents pane and the status file get a team's facts
  from `PairService.agentsSource`, not from a copy in `src/main/index.ts`, so
  the pane and the reconciler read who approves, the before step and the
  question wait through one helper each and cannot drift apart. `approver()`
  takes `{ agents: { role }[] }` so a `PairView` fits as well as a record.
  `beforeStepOn` and `questionWait` are private methods, since both read
  `PairService`'s own options. Ruled out: returning a null source from
  `index.ts` while `services.pairs` is unset (the status writer's type does not
  allow it, and the case cannot happen); `agentsSourceOf` throws instead.
- 2026-12-21 (#494): the three accepted starts, `start-pair`, `queue-pair`
  and `wait-pair`, go through one private `acceptStart`, so what a Start by
  hand does, such as bringing an issue back to auto queue, is written once
  and not three times. Its callback takes `(project, issue)`, so each caller
  gets the project once it is known to be there. It sits next to
  `carryOut`, where the branches are. `notListed` moved to module level, so
  `acceptStart` and Clarify share one wording. Ruled out: a flag on
  `acceptStart` for `start-clarify`, which shares the look-up and the answer
  but not the bring-back.

## Gotchas

- A merged team keeps its place under "Teams at once" until the run after
  its merge has cleaned it up, so the next team never takes a checkout that
  is still being released ([[queue]]).

## Known debt

- 2026-12-17 (#441): the header comment of `src/main/pairs/decide.ts` has
  a line that runs past 100 characters. Prettier leaves comments alone.
- 2026-12-17 (#431): `src/main/pairs/service.ts` looks a role up by name inline
  in five places (in `agentsSource` and four more), each reading a different
  field. They are one-line `find`s, left as they are.
- 2026-12-18 (#465): `(this.options.now ?? Date.now)()` is written out in
  `advanceClarify`, `stopPair` and several other places in
  `src/main/pairs/service.ts`. Each is one expression, left as it is.
- 2026-12-21 (#496): `PairService.acceptStart` in `src/main/pairs/service.ts`
  takes six parameters, four of them `carryOut`'s context. Fine for a
  private helper, left as it is.
- 2026-12-21 (#496): the `project` parameter of the callback each branch of
  `carryOut` passes to `acceptStart` shadows `carryOut`'s own `project` on
  purpose, as the form known to be there. A reader may stop at it once.
