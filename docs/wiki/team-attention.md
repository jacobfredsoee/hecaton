---
title: A team's attention
summary: The one reason a running team needs you that its record keeps, `PairAttention`: every kind with the page that holds it, which one shows when several hold, how it is stored and compared, its `agent`, and why a wait an attention needs is timed on every run.
updated: 2026-12-22
---

## What it does

A team that needs you for a reason its phase does not show, such as a
missing review token or a hand-off that waits on a stopped session, keeps
that reason on its record as its attention ([[glossary]]): a
`PairAttention` with a `kind` and a `message`. The strip shows the message
under the terminal ([[terminal-pane]]), a running team keeps its place under
"Teams at once" ([[queue]]), and it is an item in what needs you
([[notifications]]). A team has at most one attention at a time, and a team
with one never counts as stuck ([[stuck]]).

A question that comes to you, a failed agent, a permission prompt and a
gone session need you through the team's phase instead, not as an attention
([[questions]], [[agent-session-state]]).

## Where the code is

- `src/shared/pairs.ts`: `PairAttention`, its kinds and its optional
  `agent`.
- `src/main/pairs/record.ts`: the attention's schema in the team's record.
- `src/main/pairs/team.ts`: `TeamDecision.attention`, the first that holds
  of `decideTeam`'s own.
- `src/main/pairs/service.ts`, on `PairService`: `advance`, which picks the
  attention of a running team's run and stores it; `retryStart`, which
  gives `start-failed`; `busyHandoff` (#517); `cleanUp`, which gives
  `cleanup-failed`; and `sameAttention`, which compares two.
- `src/main/notifications/needs.ts`: `listNeeds`, its item for each kind.
- Tests: `src/main/pairs/team.test.ts`, `service.test.ts`, `record.test.ts`
  and `src/main/notifications/needs.test.ts`.

## How it works

**Every kind.**

| Kind | When | Page |
| --- | --- | --- |
| `review-token-missing` | The review token file is missing, so the agents at review are not started | [[approval]] |
| `pull-request-mismatch` | The reported pull request is not the open one from the team's branch, so the review step waits | [[team-run]] |
| `round-limit` | At the round limit, with no role at before to begin a planning round | [[round-limit]] |
| `checks-limit` | At the checks limit | [[fixes-and-conflicts]] |
| `session-stopped` | A hand-off waits for a stopped or gone session, or a planning round for a stopped or gone planner | [[hand-offs]] |
| `start-failed` | The build step, the review step, the after step or a planning round could not be started | [[team-agent-starts]] |
| `lead-silent` | The taskmaster stays silent at its decision (#212) | [[led-teams]] |
| `did-not-continue` | An agent stopped before it reported, and did not go on after the app told it to continue (#518) | [[interrupted-agents]] |
| `session-busy` | A hand-off has waited ten minutes on a session that stays busy after its agent said it rests (#517) | [[busy-hand-offs]] |
| `cleanup-failed` | A merged team's clean-up failed, set by `cleanUp`, not `advance` | [[reconciler]] |

A stuck team is not an attention: its stuck gate is kept on the merge view
([[stuck]]).

**Which one shows.** `advance` picks one per run, in this order:

1. `decideTeam`'s own, the first that holds of: `review-token-missing` or
   `pull-request-mismatch`, when the review step waits to start;
   `round-limit`; `session-stopped` for a planning round's planner;
   `checks-limit`; `session-stopped` for a hand-off to a stopped session,
   then to a gone one; and `did-not-continue`.
2. A start that failed. When `advance` starts the build step, the review
   step, the after step or a planning round and it fails, `start-failed`
   takes the place of `decideTeam`'s attention, and stays while the start
   waits a minute to be tried again (`retryStart`).
3. With none of these, `lead-silent`, from `decideSilentLead`.
4. With none of these, `session-busy`, from `busyHandoff`.

Only that one is stored on the team's record, and only when it differs
from the stored one: `sameAttention` compares `kind`, `message` and
`agent`. So the strip and what needs you show the one that won, and another
that holds shows in the first run after it goes.

**Its agent.** `agent` names the agent the attention is about, set for
`did-not-continue` (#518) and `session-busy` (#517), so its item in what
needs you opens that agent's terminal ([[notifications]]). Both issues added
the same field, and the merge of #518 into #517 kept one.

## Decisions

Nothing yet.

## Gotchas

- **A wait an attention needs over time is timed on every run**, not only
  on a run where that attention would win. A decision can sit behind
  `attention ??=` only when it is pure, as `decideSilentLead` is. One that
  also keeps state is called first, and `??=` only chooses its answer, as
  `busyHandoff` is (#517). Behind `??=`, its wait would neither start nor
  end while another attention shows, and would be stale once that one goes.
- A new kind is added in four places: `PairAttention`, the record schema in
  `record.ts`, `NeedKind` in `src/shared/notifications.ts`, and its item in
  `listNeeds`, one call to `attentionNeed` when its item says "needs you"
  ([[notifications]]).

## Known debt

Nothing yet. That a second attention waits until the first goes is debt on
[[busy-hand-offs]].
