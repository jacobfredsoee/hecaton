---
title: A hand-off that waits on a busy session
summary: A hand-off due to an agent whose session stays busy after it said it rests, such as one that left a background task running: the rule in the briefs, the `session-busy` attention after ten minutes, how the wait is timed on every run, and what it leaves out.
updated: 2026-12-22
---

## What it does

Claude Code lists a session as `busy` while a background task it started
still runs, also after its turn has ended ([[claude-code-sessions]]). The
app types a hand-off only into an idle session ([[typing-into-sessions]]).
So an agent that leaves a dev server, an emulator, a watcher or a
`gh event listen` running is never handed anything. Its badge says
"working", and its team never counts as stuck, since a busy agent is at
work ([[stuck]]). Seen on memini #442, where a team waited 51 minutes for a
reviewer that had left a stand-in API and an Android emulator running
(#517).

Two things guard against it:

- **A rule in the briefs.** The worker, reviewer, librarian and planner
  briefs say in `## Rules`: before the report that ends your turn, stop
  every background task you started, and never wait for the pull request
  yourself, `gh event listen` included, because the app types to you only
  when your session is idle.
- **A safety net in the app.** When a hand-off has waited ten minutes on a
  session listed `busy` on every run in that time, and its agent's latest
  accepted report is one after which it rests, the team needs you with the
  attention `session-busy` ([[team-attention]]):

  ```
  A hand-off to the reviewer has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.
  ```

  Nothing is typed. The attention goes once the hand-off is delivered or
  the agent reports again.

## Where the code is

- `src/main/pairs/busy.ts`, pure: `BUSY_HANDOFF_MS`, ten minutes;
  `RESTING`, the reports after which an agent rests; `BusyHandoffInput`; and
  `decideBusyHandoff`, the attention.
- `src/main/pairs/team.ts`: `TeamDecision.busy`, filled by the hand-off
  loop of `decideTeam`.
- `src/main/pairs/service.ts`, on `PairService`: `busySince`, per team since
  when each such hand-off has waited, and `busyHandoff`, which times the
  wait and calls `decideBusyHandoff`, from `advance`.
- `src/main/pairs/lead.ts`: `latestLine`, the agent's latest accepted line.
- `src/shared/pairs.ts`: `PairAttention`'s `session-busy`, with its
  `agent`. `src/main/pairs/record.ts`: the attention's schema.
  `src/shared/notifications.ts`: `NeedKind`'s `session-busy`.
  `src/main/notifications/needs.ts`: its item in `listNeeds`.
- `resources/roles/worker.md`, `reviewer.md`, `librarian.md` and
  `planner.md`: the rule, in `## Rules`.
- Tests: `src/main/pairs/busy.test.ts`; the #517 tests in
  `src/main/pairs/team.test.ts`, `service.test.ts`, `record.test.ts` and
  `src/main/notifications/needs.test.ts`; in
  `src/main/roles/builtin.test.ts`, one per brief, with `rulesOf` and
  `BACKGROUND_TASKS`; end to end, the #517 test in `e2e/recover.spec.ts`.

## How it works

**The rule in the briefs.** Each brief names its own reports that end the
turn: the worker's `waiting`, the reviewer's a verdict or `waiting`, the
librarian's `waiting` or `nothing-to-file`, and the planner's `planned` or a
question. The rest is the same in all four:

```
stop every background task you started: dev servers, emulators, watchers. Never wait for the pull request yourself, `gh event listen` included: the app hands you what comes next. The app types to you only when your session is idle, and a background task that runs keeps it busy.
```

It names `gh event listen` because every `gh pr` command in these sessions
prints a hint to wait with it instead of polling, and an agent that follows
the hint in the background locks its team up the same way. The worker's
rule does not name `signed-off`: a worker brief with no Sign-off section
must not contain the word, and a test in `builtin.test.ts` checks it
([[sign-off]]).

**Which agents wait.** In the hand-off loop of `decideTeam`, a due hand-off
whose target's session is listed `busy` puts the target in `busy`, next to
`deliver` for an idle one and the alert for a stopped or gone one
([[hand-offs]]). Only `busy` counts: a session on a permission prompt
(`waiting`) already needs you through the team's phase
([[agent-session-state]]).

**The wait.** `PairService.busyHandoff` keeps per team, in memory, since
when each agent in `busy` has waited: the first run that found it so. An
agent missing from `busy` on a run loses its entry, so its wait starts
afresh. That is a session found idle, on a permission prompt, stopped or not
listed, or no hand-off due to it any more. `busyHandoff` is called on every
run of the team, also one that needs you for another reason; only the
attention it returns waits its turn ([[team-attention]]).

**The attention.** `decideBusyHandoff` raises `session-busy` for the first
waiting agent whose latest accepted report is one of `RESTING` (`waiting`,
`pr-opened`, `pr-updated`, `verdict`, `signed-off` or `nothing-to-file`) and
who has waited `BUSY_HANDOFF_MS` since the later of the start of the wait
and that report. So a new report, even another `waiting`, starts the ten
minutes again, and a report of work, such as `reviewing`, raises nothing.
The message names the waiting agent's role, and `agent` names the agent, so
its item in what needs you, "a hand-off is waiting", opens that agent's
terminal ([[notifications]]). It goes once the hand-off is delivered, which
takes the agent out of `busy`, or once the agent reports again, which starts
the ten minutes over, or for a report of work raises nothing.

**Shorter in tests.** `stuckAfterMs`, which `HECATON_E2E_STUCK_MS` sets,
takes the place of the ten minutes in the end-to-end tests, as it does the
stuck check's five ([[end-to-end-tests]]). The message still says "10
minutes".

## Decisions

- 2026-12-22 (#517): two fixes together, a rule in the four briefs so an
  agent stops what it started, and an attention in the app for when one
  does not. Ruled out: typing into a busy session, which the app never does
  (`CLAUDE.md`); the app stopping the agent's background tasks, which the
  session list does not show and which are the agent's; and the taskmaster
  checking in on a timer, Jacob's first idea, which costs it a turn per
  check for every team, sees only what the app sees and cannot type into
  another agent either (decisions 24 and 25, [[decisions]]). A supervisor
  agent was ruled out on 2026-12-11 in favour of a timer over the event log,
  and this closes a blind spot of that timer.
- 2026-12-22 (#517): ten minutes, not five, because an agent can be busy for
  a while after `waiting` for good reasons, such as a line you typed to it.
  For the same reason the wait counts from the agent's latest report too.
- 2026-12-22 (#517): the executor keeps the wait in memory, as it keeps
  `closedSince` and `activeAt` for the stuck check ([[stuck]]), and the
  decision is pure. The log cannot hold the start of the wait, since a fix
  hand-off has no report time. After an app restart the ten minutes start
  afresh.
- 2026-12-22 (#517): only `busy` counts, since a session on a permission
  prompt already needs you. The resting reports are exactly the issue's
  list, so `planned` is left out.
- 2026-12-22 (#517): the message names the waiting agent's role, not always
  "the reviewer", as the issue's comment says: the same blind spot hits a
  worker, a librarian or a planner.
- 2026-12-22 (#517): the wait is timed on every run, and `??=` only chooses
  the attention. The first head called the timer behind `attention ??=`, as
  `decideSilentLead` is called, so on a run with another attention the wait
  neither started nor ended, and once that attention went a stale start
  raised `session-busy` too early. The review caught it. Ruled out: copying
  the call of `decideSilentLead`, which is pure ([[team-attention]]).

## Gotchas

- The planning round's own line at the round limit (`decidePlanning`,
  [[round-limit]]) is not a hand-off of `decideTeam`'s loop, so to a busy
  planner it still waits with no attention.
- An agent busy with a report of work as its latest raises nothing however
  long a hand-off waits: it is working, as far as the app can tell. An agent
  idle after a report of work gets the continue line instead
  ([[interrupted-agents]]). The latest report decides which safety net can
  apply, so the two never hold for one agent.
- A busy session with no hand-off due raises nothing: busy alone is not a
  problem.
- In an end-to-end test, a team agent's session starts busy and stays busy
  with no script step for it, which is how `e2e/recover.spec.ts` holds a
  hand-off on a busy session ([[fake-agents]]).

## Known debt

- 2026-12-22 (#529): two copies of the reports after which an agent rests:
  `RESTING` in `src/main/pairs/busy.ts`, and in `src/main/pairs/describe.ts`
  `WAITS` with `signed-off` and `nothing-to-file` in `reportedState`. Two
  copies, fine by the rule of three.
- 2026-12-22 (#529): the message in `decideBusyHandoff`
  (`src/main/pairs/busy.ts`) writes "10 minutes" literally, not from
  `BUSY_HANDOFF_MS`, so it goes stale if the constant changes.
- 2026-12-22 (#529): `busySince` on `PairService`
  (`src/main/pairs/service.ts`) is never cleared when a team ends, like
  `activeAt`, `closedSince` and `idleSince`. It is small, and this is the
  existing pattern.
- 2026-12-22 (#529): one attention at a time. When hand-offs wait on two
  busy sessions, only the first agent's `session-busy` shows, and the
  second once the first goes ([[team-attention]]). Its item in what needs
  you is keyed by the team alone, so when the second follows in the same
  run, no new notification comes ([[notifications]]).
