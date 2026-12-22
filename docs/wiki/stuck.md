---
title: Stuck, and Restart
summary: When a running team counts as stuck, the other reasons a running team needs you, Explain, which has a running team explained, and how Restart brings back an agent whose session stopped or is gone.
updated: 2026-12-22
---

## What it does

A running team is stuck when its pull request is open, every agent's session
that was started is idle, nothing else about it needs you, and the first
closed merge gate the project has on has been closed for five minutes with
nobody acting on it (#88). Then it needs you, and the strip names the gate
and its reason. A team that waits on something under way, such as CI, gets
30 minutes instead.

This page also holds what else makes a running team need you, and Restart,
which brings back an agent whose session stopped or is gone.

To learn why a running team does not move, stuck or not, **Explain** on
its heading starts an explainer (#305): a chat that reads the team, tells
you where it stands and what holds it up, and only reads ([[explainers]]).

## Where the code is

- `src/main/pairs/stuck.ts`: `decideStuck`, pure, with `StuckInput`,
  `STUCK_AFTER_MS`, `STUCK_IN_PROGRESS_MS` and `AFTER_STEP_LABEL`.
- `src/main/pairs/service.ts`, on `PairService`: `updateStuck`, which builds
  the input in each team's run and keeps the answer on the merge view;
  `closedSince`, set in `gatherGates`, when each closed gate and the hold
  were first seen; `activeAt`, when a hand-off was last typed or an agent
  seen at work; and `restart` and `restartAgent`.
- `src/main/pairs/gates.ts`: the gates marked `inProgress`.
- `src/main/sessions/agents.ts`: `runningMerge`, called from `pairView`,
  which keeps `stuck` on a team's merge view only while the team runs
  (#381).
- `src/shared/pairs.ts`: `PairStuck`, `MergeView.stuck` and
  `PairAttention`. `src/shared/ipc.ts`: `pairs.restartAgent`.
- The readers of `merge.stuck`, none of which checks the team's status:
  `src/main/notifications/needs.ts`: `listNeeds`, the stuck item;
  `src/main/pairs/team-status.ts`: `teamStatus`;
  `src/renderer/src/agents/PairStrip.tsx`: `PairStrip`;
  `src/renderer/src/agents/AgentsPane.tsx`: `PairGroup`, the "stuck" tag;
  and `src/main/sessions/main-failures.ts`: `mainFailures`, which groups
  the default branch's failure said once for the project, for `listNeeds`
  and for the agents pane (`AgentsView.mainFailures`, [[agents-pane]]).
- `src/main/index.ts`: `stuckAfterMs`, read from `HECATON_E2E_STUCK_MS`.
- `src/main/roles/builtin.ts`: `restartKickoff`.
- `src/main/sessions/agents.ts`: `AgentView.canRestart`, set where the
  team's agents are built.
- Tests: `src/main/pairs/stuck.test.ts`, `gates.test.ts`,
  `src/main/sessions/main-failures.test.ts`,
  "PairService.restart" in `service.test.ts`, and `e2e/stuck.spec.ts` and
  `e2e/recover.spec.ts` ([[end-to-end-tests]]).

## How it works

**When a team is stuck.** `decideStuck` decides, from times the executor
keeps per team in memory. All of these hold:

- Every started agent's session is listed and idle, with at least one
  started, and the session list has loaded once. A question librarian is
  left out, since the app stops it once it is done
  ([[question-librarian]]). An agent not started yet, such as a librarian
  waiting for its start, is not at work.
- Nothing else about the team needs you: no attention, and no phase that
  does.
- The pull request is open.
- The first closed gate the project has on, in order, has been closed for
  `STUCK_AFTER_MS`, five minutes, counted from when it was first seen
  closed or from the last time anyone acted, whichever is later: a line in
  the log, a hand-off typed, or an agent seen at work. With every gate
  open, the after step's hold counts as a closed gate, named "After step",
  so a librarian that never reports is noticed (#217, [[merge-gates]]).

An agent whose turn broke off before it reported is told to continue before
that, which starts the five minutes again (#518, [[interrupted-agents]]).

**Only while the team runs.** `PairService` keeps the stuck gate on the
merge view as long as it holds, and `pairView` is the one place that drops
it: `runningMerge` sends a team that is stopped, merged or done with its
merge view but without `stuck` (#381). The strip, the agents pane, the team
status file ([[status-command]]) and `listNeeds` all get their team from
`pairView`, through `AgentService.view` or `teamView`, and read
`merge.stuck` as it is. A new reader of a team's view must not check the
status again.

Then the strip says so, with the gate's reason, the team's heading in the
agents pane says "stuck", and it needs you: "Nobody is acting on it.
`<gate>`: `<reason>`" ([[notifications]]).

- A gate that something under way will settle counts only after
  `STUCK_IN_PROGRESS_MS`, 30 minutes, so CI that never finishes is still
  noticed: checks or the default branch's run still running, failed checks
  while others still run, GitHub still working out conflicts, no checks
  registered yet on a new head, or every open blocker worked on by a running
  team of the project. `computeGates` marks these `inProgress`.
- A gate the project has off is not in the list, so a team is never stuck
  on it (#197). Switched off and on again, its five minutes start afresh.
- When Main healthy holds a team back because the default branch's latest
  run failed, it is said once for the project per failed run, with a link to
  the run on GitHub, not once per waiting team. No hand-off goes to the team:
  no one in it can fix it. The pure `mainFailures` groups them, for the
  notification and for the pane alike (#380).

**The wait in tests.** `PairService` takes `stuckAfterMs` in place of the
five minutes, and uses it for a silent taskmaster (#212, [[led-teams]]), a
question's wait (#213, [[question-wait]]) and the wait before an agent that
owes a report is told to continue (#518, [[interrupted-agents]]) too. Only the end-to-end tests
set it, through `HECATON_E2E_STUCK_MS`, which `src/main/index.ts` reads once
and gives to the window's agents view too (`questionWaitMs`), so the strip
and the reconciler say the same ([[end-to-end-tests]]). The taskmaster's
five minutes at the after step (#219) are not shortened by it.

**What else makes a running team need you.** It keeps its place under
"Teams at once" ([[queue]]) and shows why under the terminal, as its
`PairAttention`:

- the review token file is missing (`review-token-missing`, [[approval]]);
- the reported pull request is not the open one from the team's branch
  (`pull-request-mismatch`);
- the round limit (`round-limit`, [[round-limit]]) or the checks limit
  (`checks-limit`, [[fixes-and-conflicts]]);
- a hand-off waits for a stopped or gone session, or a planning round for a
  stopped or gone planner (`session-stopped`, [[hand-offs]]);
- the build step, the review step, the after step or a planning round could
  not be started (`start-failed`, [[team-agent-starts]]);
- its taskmaster stays silent at its decision (`lead-silent`, #212,
  [[led-teams]]);
- an agent stopped before it reported, and did not go on after the app told
  it to continue (`did-not-continue`, #518, [[interrupted-agents]]);
- or it is stuck, which is kept on the merge view, not as an attention.

A question that comes to you, a failed agent, a permission prompt and a
gone session need you through the team's phase instead ([[questions]],
[[agent-session-state]]). A merged team whose clean-up fails needs you too
(`cleanup-failed`, [[reconciler]]).

**Restart.** A stopped or gone session of a team's agent is shown as such,
with a Restart action. The main process decides when it is offered, as
`AgentView.canRestart`: a running team, and a session that is stopped or
badged `session gone`. It is false for chats and role agents, which Done
restarts. The window only reads the flag (#380). `restartAgent` looks at the session list again, and
touches only a session the team's record names. For a stopped session it
attaches, which resumes the session with its conversation. For one that was
removed, it starts a fresh session with the same name and brief and the
first prompt `restartKickoff`:

```
You were started again. Re-read issue <key> and pull request #<n>, and continue from what is there. Your brief has the steps.
```

Before a pull request is reported, it says "issue `<key>` and your branch"
instead. A taskmaster gets its own ([[taskmaster]]), a planner that
clarifies its issue its own ([[teams]]), and a question librarian starts
again on its question ([[question-librarian]]). A fresh start writes
`restarted`, which the timeline shows as "An agent was restarted". Restart
is refused for a team that is not running, an agent never started ("This
agent has not been started yet.") and a session that runs ("Its session is
running."). Which method starts what is on [[team-agent-starts]], and why a
session missing from the list counts as gone after 45 seconds on
[[agent-session-state]].

## Decisions

- 2026-12-21 (#305): **Explain** is on every running team, not only on a
  stuck one, as Jacob asked: a team counts as stuck only once its pull
  request is open, and a team can stall before that (#299). Ruled out: the
  old design's "Explain why this is stuck" on stuck teams only, and an
  explanation the app starts by itself when a team turns stuck.
- 2026-12-17 (#381): "a stuck gate only while the team runs" is applied
  once, where the view is built (`runningMerge` in `pairView`), and the five
  readers (the strip, two places in the agents pane, the team status file
  and the needs list) read `merge.stuck` as it comes. Before, each had its
  own copy, three of them in the window, which holds no truth. Ruled out: a
  helper the readers call, since each reader would still receive a stuck
  gate it had to throw away.

## Gotchas

- `canRestart` copies the rule the window used, not everything
  `restartAgent` refuses (a missing branch or slot), so the button may be
  offered and the restart then refused with its reason.
- The 30 minutes of a gate in progress are not shortened by
  `HECATON_E2E_STUCK_MS`: `decideStuck` takes the longer of the two.
- `closedSince` and `activeAt` are kept in memory only, so after the app
  restarts every gate's five minutes start afresh.
- A Restart that resumes a stopped session writes no `restarted`: only a
  fresh start does.

## Known debt

- 2026-12-17 (#448): `restartAgent` in `src/main/pairs/service.ts` reads a
  question librarian's events with `record.id` and passes `pairId` to
  `restarted`; both are the same id, but one name would read better.
- 2026-12-17 (#448): `restarted` swallows a failed append of the
  `restarted` event (`.catch(() => {})`), so a restart can leave no line in
  the timeline. Not new; the restart itself has happened.
- 2026-12-17 (#381): `src/main/notifications/needs.test.ts`, the assertion
  under "Not for a pair that is no longer running", gives `listNeeds` a
  merged team with a stuck gate, which `pairView` no longer sends. It still
  passes, but because `listNeeds` skips merged teams at an earlier step, not
  because of the stuck check, and its comment no longer says so.
- A taskmaster stopped by hand keeps its team from ever counting as stuck:
  that debt is on [[agent-session-state]].
- 2026-12-21 (#509): `decideStuck` in `src/main/pairs/stuck.ts` takes
  `needsYou` from `needsYouPhase` of the team's phase (`PairService`). Past
  its before step, the taskmaster's own open question no longer sets that
  phase ([[question-holds]]), so a team whose only open question is the
  taskmaster's own can be shown as stuck when a gate stays closed and every
  agent is idle, though the taskmaster's badge already says it needs you.
  #507 left `decideStuck` as it is.
