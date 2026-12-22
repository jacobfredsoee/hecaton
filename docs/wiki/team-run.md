---
title: A team's run
summary: A running team's part of each reconciler run: how `advance` builds its `TeamState` and works out `decideTeam`, its twelve parts in order, where it picks the team's attention, and why a run does not see the lines it writes.
updated: 2026-12-22
---

## What it does

In each run of the reconciler ([[reconciler]]), every running team gets a
run of its own, `advance`. It carries out steps 2 to 4 of the seven, the
step starts, the hand-offs and the round limit, with the taskmaster's
requests, the gates, the status file and auto-merge around them. It reads
what is true for the team now, the pure `decideTeam` says what to do, and
the executor does it.

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`: `advance`, a running team's
  run; `PULL_REQUEST_RECHECK_MS`, how often a team's pull request is asked
  for while a start waits for it.
- `src/main/pairs/team.ts`: `decideTeam`, with `TeamState` and
  `TeamDecision`.
- `src/main/pairs/events.ts`: `PairEventFollower`, which reads each team's
  log.
- Tests: `src/main/pairs/team.test.ts` and `service.test.ts`
  ([[pair-service-tests]]).

## How it works

`advance` builds the team's `TeamState`: its log, the sessions of its
agents, the pull request and its head as the gates last read them, the gate
switches, the wiki folder and more. `decideTeam` says what to do, and the
executor does it. `decideTeam` is worked out again after each read that adds
to what it knows. A team's run, in order:

1. The taskmaster's requests (#208), before GitHub is asked anything, so the
   request command's wait is short ([[requests]]). `decideTeam` runs again
   only when a start changed the team's record: a skip, a bring-back or an
   answer does not run it again in that run.
2. The pull request, when a start waits for GitHub to confirm it: asked at
   most every 15 seconds per team (`PULL_REQUEST_RECHECK_MS`). A failed look
   keeps the last answer, so its alert does not come and go.
3. The gates (step 5), before any hand-off, so a hand-off to fix the head
   reads the pull request as GitHub shows it after the team's latest report
   ([[merge-gates]]).
4. The trial merge of the head, when a conflict's hand-off waits for it
   (#218, [[checkout-slots]]).
5. The step starts: build, review, after ([[team-agent-starts]]).
6. The team's status file (#210), so an agent a line wakes reads the state
   that woke it.
7. A planning round at the round limit ([[round-limit]]).
8. The hand-offs ([[hand-offs]]).
9. A question librarian that has answered or failed is stopped (#220,
   [[question-librarian]]).
10. A silent taskmaster (#212, [[led-teams]]), then a hand-off that waits on
    a busy session (#517, [[busy-hand-offs]]), each shown only when nothing
    else about the team needs you. The one attention the run picked is
    stored on the team's record ([[team-attention]]).
11. Stuck (#88, [[stuck]]), and whether a question's standing changed
    ([[question-wait]]).
12. Auto-merge (step 6, [[merging]]).

**A run does not see its own lines.** `PairEventFollower` reads each team's
log asynchronously and starts a run when it has read new lines. A line the
app writes during a run, such as a `request-done`, is not in that run's
`TeamState`; the next run sees it. So reading the team's state again in the
same run does not help. A skip of the after step reaches the gates at once
because the merge hold is one of their inputs (#219, [[merge-gates]]).

## Decisions

Nothing yet.

## Gotchas

- `advance` does nothing for a team with no branch or slot, so a team that
  clarifies goes through `advanceClarify` instead ([[teams]]).
- A run answers a skip and does not run `decideTeam` again, so a stale
  session list can start a step the skip left out in the same run (Known
  debt on [[team-agent-starts]]).

## Known debt

Nothing yet.
