---
title: An agent's session state
summary: The states a team agent's session can be in for the decisions in `src/main/pairs/`, what `busy` does and does not mean, when an unlisted one counts as gone, what a stopped one does to the team, which decision reads which state, and why a lead's five-minute waits, and the wait before an agent is told to continue, count only while it is idle.
updated: 2026-12-22
---

## What it does

On every run the app reads the session list, and the pure decisions in
`src/main/pairs/` see each agent's session in one of these states:

- **Never started** (`null`): the agent has no session id.
- **Unlisted** (`'unlisted'`): the agent has a session id, but the session
  list does not have it.
- **Stopped**: listed with no `status`.
- **Listed with a status**: `busy`, `idle`, `waiting`, or a value not seen
  before.

`describePair` and `teamQuestions` have one more, **unknown** (`'unknown'`),
for before the session list has loaded once. The other decisions take a
`sessionsKnown` flag instead, and `decideTeam` hands `teamQuestions` its
sessions as `unknown` until the list has loaded.
Until the list has loaded, no session counts as stopped or gone.

**Busy is not always at work.** A session is also listed `busy` while a
background task it started runs after its turn ([[claude-code-sessions]]).
The app reads `busy` as at work everywhere: the badge says "working", no
hand-off is typed, the team is never stuck, and no continue line comes. Only
a hand-off that waits on a session busy on every run, after its agent said
it rests, needs you after ten minutes; a session found not busy ends that
wait (#517, [[busy-hand-offs]]).

The session list includes stopped sessions, so an unlisted session was
removed, has died, or was started a moment ago and is not listed yet. It counts
as just started for the grace, `UNLISTED_GRACE_MS` (45 seconds), after its
start, and as gone after that. One function, `pastGrace`, decides which (#255).
Each caller still decides what to do with the answer. The grace is there
because a session just started can take a poll or two to be listed. What
Claude Code was seen to do is on [[claude-code-sessions]].

## Where the code is

- `src/main/pairs/describe.ts`: `UNLISTED_GRACE_MS`, and
  `pastGrace(startedAt, now)`, true when the session counts as gone. Also
  `DescribeAgent.session`, the states with `unknown`, and `agentState`.
- `src/main/pairs/team.ts`: `TeamAgentFacts.session`, the states every other
  decision reads. Also the hand-off loop of `decideTeam`, and `atRest`.
- `src/main/pairs/planning.ts`: `decidePlanning`.
- `src/main/pairs/requests.ts`: `atWork`, the request command's check.
- `src/main/pairs/lead.ts`: `decideSilentLead`, a lead that sits idle
  without deciding (#212), `silentSince`, whether a lead's session has
  sat idle for the wait, which it shares with `teamQuestions`,
  `afterStepCall` and `decideContinue` (#518), and `latestLine`, the one
  reader of an agent's latest accepted line (#401), which the first three
  decisions read for the lead.
- `src/main/pairs/interrupted.ts`: `decideContinue`, whether an agent that
  owes a report has sat idle long enough to be told to continue (#518,
  [[interrupted-agents]]).
- `src/main/pairs/busy.ts`: `decideBusyHandoff`, whether a hand-off has
  waited long enough on a busy session (#517, [[busy-hand-offs]]).
- `src/main/pairs/questions.ts`: `teamQuestions` and `leadGone`, whether
  the lead can take a question (#213, [[question-wait]]) or decide about the
  after step (#219).
- `src/main/pairs/after.ts`: `afterStepCall`, what a led team does with its
  due after step (#219, [[led-teams]]).
- `src/main/pairs/service.ts`, on `PairService`: `agentFacts` builds the
  `TeamAgentFacts` of a team, with `idleSince` for a session listed idle,
  which `noteIdle` keeps (#518). `busyHandoff` keeps `busySince`, since
  when a hand-off has waited on a busy session (#517). `describe` builds the
  `DescribeAgent`s from them. `updateStuck` has an at-work check of its own. Clarify and clean-up get a
  `SessionFact` per session (`running`, `stopped`, `gone`, `unknown`), from
  `src/main/pairs/cleanup.ts`.
- `src/main/sessions/agents.ts`: `pairView` builds the `DescribeAgent`s of the
  window's agents view. `emitAfterGrace` sends the view again when a grace
  ends.
- `src/shared/pairs.ts`: `AgentState`, with `vanished`, which the window shows
  as "session gone". `src/main/notifications/needs.ts` says a vanished agent
  needs you.

## How it works

**The grace.** `pastGrace(startedAt, now)` is true when `startedAt` is `null`
or `now - startedAt >= UNLISTED_GRACE_MS`. A session missing for exactly the
grace counts as gone. Both builders fall back to the team record's
`createdAt` for an agent that has a session id but no start time, so the
`null` case does not reach `pastGrace` from the app. Tests send it.

**Who reads an unlisted session, and what it does:**

| Where | Within the grace | Past the grace |
| --- | --- | --- |
| `agentState` (`describe.ts`) | `working` | `vanished`, and the pair's phase is "session gone", except for a lead once its before step is settled (#211) |
| `decideTeam`, its hand-offs (`team.ts`) | the hand-off waits | gone: the pair needs you, the hand-off cannot be delivered |
| `decidePlanning` (`planning.ts`) | `wait` | `gone`: the planning round needs you, and Restart brings the agent back |
| `atWork` (`requests.ts`) | at work: the request is refused | not at work: the agent can be brought back |
| `leadGone` (`questions.ts`), for the lead, in `teamQuestions` and `afterStepCall` | a question stays with the lead, and a due after step waits for it | the lead cannot act: its questions come to you at once (#213), and the after step runs at once (#219) |

Each of these five asks `pastGrace`. `atWork` asks the other way round:
`!pastGrace(...)`.

**A stopped session** is `stopped` in `agentState`, and that state is read
by no phase and no hold: not by `describePair`'s phase, not by auto-merge,
and not by what needs you, except to pick the session of a hand-off that
waits for it. Its badge and the phase no longer go by its latest report: an
agent that reported `failed` holds the team as `failed` only until its
session stops. Where its questions stand still goes by the log
([[questions]]). The app relies on this when it stops a question
librarian that failed ([[question-librarian]]). Which states count as a
session that runs, for the mark on a project's tab, is on
[[project-activity]].

**Who reads it with no grace, on purpose:**

- `atRest` (`team.ts`) counts any unlisted session as at rest, for the shared
  checkout's turns. The agent at lead (#211) and a question librarian
  (#220, [[question-librarian]]) take no turns: they work in the base folder
  and change no files, so `decideTeam` asks `atRest` only of `inTurns`,
  every other agent, before a fix, the after step or the docs redo.
- `updateStuck` (`service.ts`) counts an unlisted session as neither at work
  nor idle, so a team with one is not stuck.
- `silentSince` (`lead.ts`), for `decideSilentLead` (#212), a question's
  wait in `teamQuestions`, the lead's (#213) and a question librarian's
  (#220, [[question-wait]]), and the after step's wait in `afterStepCall`
  (#219), counts only a listed session whose status is `idle` as silent,
  and none before the session list has loaded. An unlisted lead is not
  silent, in the grace or past it: past it, it is gone, and needs you as any
  agent, `leadGone` sends its questions to you, and the after step runs. So
  the five minutes are not "at most": a lead at work or on a permission
  prompt holds each of its three waits for as long as it is busy.
  `decideContinue` (#518) reads an agent that owes a report the same way: one
  busy, on a permission prompt, stopped or unlisted is not told to continue,
  and its wait counts from the last run that saw it not idle
  ([[interrupted-agents]]).
- Clarify and clean-up call a session that is not listed `gone`, and only
  stop the sessions that are `running`.
- `emitAfterGrace` (`agents.ts`) uses `UNLISTED_GRACE_MS` to time when the
  window's view is sent again, so an agent shows as gone even if the session
  list does not change. It decides when to look again, not whether a session
  is gone.

## Decisions

- 2026-12-15 (#211): the lead's own state shows on its badge, but holds the
  team only until the before step is settled: `describePair` leaves a failed
  or gone lead out of the team's phase after that (`holding`), so a team past
  its before step still merges (decision 25). Its badge, Restart and
  notification still show it. Ruled out: a failed lead holding the team for
  the whole path, which would stop the issue whenever its lead stalls, as
  decision 25 says a lead must not.
- 2026-12-15 (#255): when an unlisted session counts as gone is one pure
  function, `pastGrace`, next to `UNLISTED_GRACE_MS`. Four decisions had
  written the arithmetic out, so a change to the grace, or to what a missing
  start time means, had to be made four times. It answers "gone", which three
  callers read as it is, and `atWork` negates it. It keeps the old `>=`, and a
  test pins the boundary. Ruled out: a second function for "still starting",
  which would be two ways to say one thing, and a module of its own, since the
  issue placed it next to its constant.

## Gotchas

- "Gone" and "vanished" are the same thing. The window's agent state says
  `vanished`, shown as "session gone". `decideTeam` and `decidePlanning` say
  `gone`.
- A new decision that reads an unlisted session asks `pastGrace`. It does not
  compare with `UNLISTED_GRACE_MS` itself.
- `emitAfterGrace` is not a copy of the rule, but it has to agree with it. A
  change to what counts as the start, or to a missing start time, is checked
  there too.
- `decideSilentLead` counts the lead's silence from its `startedAt`,
  whatever the lead asked for in between. Only the app carrying out its
  request about the before step, or its own `needs-you` or `failed` as its
  latest report, ends it.

## Known debt

- 2026-12-16 (#328): two copies of "the lead cannot act: its latest line is
  `failed`, or `leadGone`", in `teamQuestions` (`src/main/pairs/questions.ts`)
  and `afterStepCall`, both built on `latestLine` (#401). Two copies of handing a session as `unknown` until
  the session list has loaded, in `decideTeam` (`src/main/pairs/team.ts`,
  for `teamQuestions`) and `afterStepCall`.
- 2026-12-16 (#324): `src/main/pairs/describe.ts` and
  `src/main/pairs/questions.ts` import each other: `describePair` calls
  `teamQuestions`, and `leadGone` calls `pastGrace`. It works because both
  are used only at call time, and the build reports no cycle. `pastGrace`
  stayed next to `UNLISTED_GRACE_MS` so this page's map stays true, but it
  could live in a small module of its own.
- 2026-12-15 (#288): two functions named "at work" disagree about an unlisted
  session within the grace. `atWork` in `src/main/pairs/requests.ts` counts it
  as at work, and the inline `atWork` in `updateStuck`
  (`src/main/pairs/service.ts`) does not. `atRest` in `src/main/pairs/team.ts`
  counts any unlisted session as at rest. They are different rules for
  different jobs, not copies of the grace rule, but the shared name can
  mislead a reader.
- 2026-12-15 (#319): `allIdle` in `updateStuck` (`src/main/pairs/service.ts`)
  counts every started agent but a question librarian (#220), the lead too.
  A taskmaster stopped by hand is not idle, so its team is never flagged as
  stuck.
- 2026-12-16 (#332): `decideSilentLead` in `src/main/pairs/lead.ts` counts
  from the taskmaster's start. A taskmaster that asks a librarian before it
  has decided whether the issue is planned first sits idle while the
  librarian works, and after five minutes the team needs you with "has not
  decided". Its brief offers the ask only in step 8, so this happens only
  when it improvises.
- 2026-12-22 (#529): `PairService` (`src/main/pairs/service.ts`) keeps
  three in-memory timers of what each run finds in the session list:
  `activeAt` for the stuck check, `idleSince` for the continue line (#518)
  and `busySince` for a hand-off on a busy session (#517). Each has its own
  condition and would change for its own reason, so they are not copies
  under the rule of three, but their number is worth watching.
- 2026-12-15 (#288): nit: `pastGrace` is true at exactly the grace, where
  "past" reads like `>`. The doc comment ("missing for the whole grace") and
  the test make it clear.
