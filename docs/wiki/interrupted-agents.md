---
title: An agent whose turn broke off
summary: An agent whose turn ended before it reported, when Claude Code lost its connection or hit the usage limit: when it owes a report, its "interrupted" badge, the continue line the app types into it once, the wait and what it counts from, how a used-up usage window holds the line, and `did-not-continue` when it stops again.
updated: 2026-12-22
---

## What it does

An agent's turn can end before the agent reports, for example when Claude
Code loses its connection to the API or hits the usage limit. Its session is
then `idle`, but the agent still owes the app a report, and nothing else
would wake it (#518). So, for the agents at build, review and after:

- Its badge says **"interrupted"** while it is idle after a report of work
  ([[badges]]).
- Once it has sat idle the wait, five minutes, owing a report, the app types
  one fixed line into it, the **continue line** ([[glossary]]), as a hand-off
  ([[hand-offs]]):

  ```
  Your turn ended before you reported. Continue where you left off. Your brief has the steps.
  ```

- If it sits idle the wait again after the line with no report, nothing more
  is typed, and the team needs you with the attention `did-not-continue`:
  "The reviewer stopped before it reported, and did not go on after the app
  told it to continue. Look in its terminal." ([[notifications]]).

Seen on memini #474, where a reviewer said "working" for 4 hours 23 minutes
after its API calls failed, and on hecaton #498, where a reviewer hit the
usage limit before it reported `reviewing`.

## Where the code is

- `src/main/pairs/interrupted.ts`, pure: `WORKING`, the reports of work;
  `owesReports`, which steps owe reports this way; `owedReport`, what an
  agent owes, from the log; `isContinueSource`; and `decideContinue`, the
  lines due now and the attention.
- `src/main/pairs/team.ts`: `decideTeam` calls `decideContinue` after its
  other hand-offs; `TeamAgentFacts.idleSince`, `TeamState.usedUpUntil` and
  `TeamState.continueAfterMs`.
- `src/main/pairs/describe.ts`: `agentState`, which gives the
  `interrupted` badge, and `appText`, its words on the timeline.
- `src/main/pairs/service.ts`, on `PairService`: `noteIdle` and
  `idleSince`, since when each session has been idle; `agentFacts`, which
  passes it on; and `PairServiceOptions.usedUpUntil`.
- `src/main/pairs/lead.ts`: `silentSince`, which `decideContinue` reuses
  ([[agent-session-state]]).
- `src/main/roles/builtin.ts`: `continueLine`.
- `src/main/usage/view.ts`: `usedUpUntil`; `src/main/usage/service.ts`:
  `UsageService.usedUpUntil` ([[usage-bar]]). `src/main/index.ts` passes it
  to `PairService`.
- `src/shared/pairs.ts`: `AgentState`'s `interrupted`, and `PairAttention`'s
  `did-not-continue` with its `agent`. `src/main/pairs/record.ts`: the
  attention's schema. `src/main/notifications/needs.ts`: its item.
- Tests: "an agent whose turn broke off before it reported (#518)" in
  `src/main/pairs/team.test.ts`, the "#518" tests in `describe.test.ts` and
  `service.test.ts`, `usedUpUntil` in `src/main/usage/view.test.ts` and
  `service.test.ts`, and `src/main/notifications/needs.test.ts`; end to
  end, the #518 test in `e2e/recover.spec.ts`.

## How it works

**Who owes a report.** Only an agent at build, review or after
(`owesReports`). Not the planner, which reports `planning` and then waits
for your answers in its terminal on purpose; not the taskmaster, whose
waits are its own (#212, #213, #219, [[led-teams]]); and not a question
librarian, which is at no step and has its own wait ([[question-wait]]).
`owedReport` reads the team's log in time order. An agent owes a report
when:

- **(a) it began and broke off:** its latest accepted report is a report of
  work, one of `WORKING`: `implementing`, `checks`, `addressing-feedback`,
  `reviewing` or `filing` (and `planning`, which only the planner reports); or
- **(b) it never began:** a hand-off that asks it to act was delivered to it
  since its latest report. That is every hand-off but one that passes on a
  verdict that approves: after an approval, a worker or a librarian rightly
  stops with no report.

A rejected line counts for nothing, and a `request` says nothing of where
its agent stands, so neither changes what it owes. Any other report of its
own settles what it owed: after a report of work it owes one again, from
that report, and after any other it owes nothing.

**The badge.** `agentState` gives `interrupted` to an agent at build,
review or after whose session is listed idle and whose last report would
say "working". Busy, it says "working", as any busy agent. It does not by
itself need you, and it does not change the team's phase. An interrupted
agent is open but not working on the project's tab ([[project-activity]]).

**The continue line.** `decideContinue` hands an owing agent the line once
its session is listed idle and has been so for the wait (`silentSince`),
counted from the latest of three times:

- the report or hand-off it follows;
- the continue line, once it was typed;
- `idleSince`, which `PairService.noteIdle` keeps per session at the start
  of each team's run: the last run that saw it not idle, or else the first
  run of this app that saw it.

The wait is `stuckAfterMs`, five minutes (`STUCK_AFTER_MS`), which
`HECATON_E2E_STUCK_MS` shortens in the end-to-end tests
([[end-to-end-tests]]). The line is a hand-off like the others: its
`source` is `app continue <agent> <time>`, the time of the report or
hand-off it follows, so it is typed once per report or hand-off, only into
an idle session, with `handoff-delivered`, and never twice after a restart.
The timeline says "Told reviewer-1 to continue" ([[event-log]]). It is the
last hand-off of a run, so one already due to the agent goes first, and
nothing is handed off at the round limit ([[round-limit]]).

**Before the team counts as stuck.** `idleSince` is counted the way the
stuck check counts `activeAt`, so the line is due no later than the team
would be stuck, and it is typed first, in the same run. Typing it counts as
acting, which starts the stuck check's five minutes again ([[stuck]]). The
stuck check itself does not look for an agent that owes a report.

**The usage limit.** While the newest usage snapshot shows the five-hour or
the weekly window at 100% or more with its reset still ahead, the line
waits until that reset (`usedUpUntil`, [[usage-bar]]). Typed earlier, it
would fail on the limit again. With no figures, or with that window missing
from the snapshot, nothing counts as used up.

**If it stops again.** When the agent has sat idle the wait again after
the line, with no report since, `decideContinue` raises `did-not-continue`
on the team, with `agent` naming the agent. Nothing more is typed. It is listed in what needs you on that agent's terminal
([[notifications]]), and it goes away once the agent reports, since that
ends what it owed. The usage limit does not hold it back.

## Decisions

- 2026-12-22 (#518): the app types the continue line, as recommended to
  Jacob on 2026-12-21, who asked for the issue to be filed without picking
  the other option. It fixes the common case, a network blip or a limit
  that resets, with nobody at the screen. The risk: an agent you talk to in
  its terminal and leave idle five minutes, with a report of work as its
  latest, is nudged on. Ruled out: notifying only, which leaves the agent
  stopped until someone comes to the screen; and the taskmaster checking in
  on a timer, for the reasons on #517.
- 2026-12-22 (#518): the badge word is "interrupted", since the turn ended
  before the work it reported was done. Ruled out: "stopped", which already
  means a stopped session, and "working", which was false.
- 2026-12-22 (#518): the planner keeps "working" at rest after `planning`,
  though the issue's "Done when" said any idle agent: it waits for your
  answers on purpose. One rule, `owesReports(step)`, decides both the badge
  and the line, so they cannot drift apart.
- 2026-12-22 (#518): the wait counts from the last sighting at work, as the
  stuck check counts `activeAt`. Ruled out: the first sighting idle, which
  can be one poll later than the stuck check's own count, so "stuck" could
  show for a moment before the line was typed. A test in `service.test.ts`
  tells the two apart.
- 2026-12-22 (#518): `did-not-continue` waits the full wait after the line.
  Ruled out: raising it at the first idle sighting after the line, since the
  session list the reconciler reads can still show the session idle from
  before the line, and a short line can be handled between two polls.
- 2026-12-22 (#518): the usage limit holds only the line, not the
  attention: the attention is about an agent that was told and did not go
  on.
- 2026-12-22 (#518): the wait reuses `silentSince` from `lead.ts`, and
  `WORKING` moved from `describe.ts` to `interrupted.ts`, so the badge and
  the line share it. Ruled out: a second "idle for the wait since" rule.

## Gotchas

- An agent that breaks off before its first report after its **start**
  owes nothing: its first prompt is not a hand-off. Only the stuck check
  notices it, once a pull request is open ([[stuck]]). A reviewer started on
  a pull request that hits the limit at once is one.
- An agent that left a background task running is listed `busy`
  ([[claude-code-sessions]]), so it is "working" and is never told to
  continue. A worker running its checks in the background is not nudged for
  that reason. One that left a task running after a report after which it
  rests is the other safety net: a hand-off that waits on it needs you after
  ten minutes (#517, [[busy-hand-offs]]). The latest report decides which
  can apply, so the two never hold for one agent.
- A new hand-off source must fit case (b): `owedReport` counts every
  hand-off delivered to an agent, but one that passes on an approving
  verdict, as one that asks it to act ([[hand-offs]]).
- `did-not-continue` gives way to any other attention of `decideTeam`'s,
  and an attention keeps the team from counting as stuck
  ([[team-attention]]).
- `idleSince` is kept in memory only. After the app restarts it starts at
  the first run that sees the session, so the line is never typed the moment
  the app opens.
- In an end-to-end test that sets `HECATON_E2E_STUCK_MS`, a fake agent whose
  step stops with no report gets the continue line ([[fake-agents]]).

## Known debt

- 2026-12-22 (#527): `PairService.idleSince` in `src/main/pairs/service.ts`
  keeps an entry for every session the app saw in a run, and never drops
  one. It is small, but nothing prunes it.
- 2026-12-22 (#527): `noteIdle` in `src/main/pairs/service.ts` starts
  `idleSince` again for a session that is unlisted or stopped, which
  `updateStuck` does not count as at work. Just after a Restart, the stuck
  check could show before the line comes. It needs you then anyway.
- 2026-12-22 (#527): `owedReport` in `src/main/pairs/interrupted.ts` walks
  the whole log for each agent on every `decideTeam` call. Fine at today's
  log sizes.
