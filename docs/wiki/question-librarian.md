---
title: Question librarian
summary: A question librarian once it runs: how the app knows one from the log, how it is kept off the team's path, when the app stops it, and its restart.
updated: 2026-12-16
---

## What it does

A question librarian ([[glossary]]) is an agent of a led team that the
taskmaster's `ask-librarian` request started for one question (#220), as
[[asking-a-librarian]] says: read-only, in the base folder, with the id
`<role>-q<n>`, such as `librarian-q1`. It is at no step of the path, so it
takes no turn in the team's checkout and is asked for nothing the steps are.
Once it has answered or failed, the app stops its session, which stays
listed with the team, and you can restart it from there.

This page is how the app knows a question librarian, keeps it off the path,
stops it and restarts it. The ask, its brief and its one answer are on
[[asking-a-librarian]].

## Where the code is

- `src/main/pairs/librarian.ts`: `questionLibrarians`, each question
  librarian and what became of it (`AskedLibrarian`); and
  `decideLibrarianStops`, the sessions to stop (`LibrarianStop`).
- `src/main/pairs/service.ts`, on `PairService`: the stop loop over
  `decideLibrarianStops` in the team's run, and the branch of `restartAgent`
  for a question librarian. Also `agentFacts` (`forQuestion`),
  `updateStuck` and the sign-offs, which each keep it off the path.
- `src/main/pairs/record.ts`: the agent's `question`, the file that holds
  its question. `src/shared/pairs.ts`: `PairAgentView.question`.
- `src/main/pairs/team.ts`: `TeamAgentFacts.forQuestion`, and `inTurns`.
  `src/main/pairs/events.ts`: `PairEventFollower`. `src/main/index.ts`: the
  window's pair source. Both give a question librarian no step.
- `src/shared/events.ts`: `agent-stopped` in `APP_EVENT_TYPES`.
  `src/main/pairs/describe.ts`: `appText` shows the stop as "Stopped
  librarian-q1".
- Tests: `src/main/pairs/librarian.test.ts`, `questions.test.ts`, the #220
  cases in `service.test.ts`, `team.test.ts` and `describe.test.ts`,
  `PairStrip.test.tsx`, and `e2e/ask-librarian.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**Known from the log.** `questionLibrarians` walks the log in time order. A
question librarian is the `agent` of an app `request-done` whose `outcome`
is `asked-librarian` and whose `message` is a message file's name
(`askedLine`). The taskmaster's `request` line of that source says who asked
it (`by`) and the question. Its answer is a later `request-done` that
`savedAnswer` reads for a request of the librarian's; its failure is its
`failed` report; and `agent-stopped` says the app stopped it. Three readers
take it from there: `decideRequests` for its one answer
([[asking-a-librarian]]), `teamQuestions` for where the questions stand
([[questions]]), and `decideLibrarianStops` for the stop. The `question`
field on its record plays no part in these: it only keeps the agent off the
path.

**The stop.** In each run of a team, after the hand-offs,
`decideLibrarianStops` gives each question librarian that has an answer the
app accepted or a `failed` report, has no `agent-stopped` yet, and whose
session is listed and neither busy nor stopped. The executor calls
`runner.stop`, which keeps the conversation, and appends `agent-stopped`
with the `agent` and the line that made it done as `source`. A stop that
fails is tried in the next run. A librarian you restart afterwards runs on,
since the log says it was stopped once.

**Off the path.** `agentFacts` gives a question librarian no step and
`forQuestion`, and the event follower and the window's pair source give it
no step. So it takes no turn in the team's checkout (`inTurns` in
`decideTeam`), is handed no push, verdict or fix, is asked for no sign-off
and is not counted among the roles that sign off, is left out of
`updateStuck`'s check that every agent is idle, and is listed last under the
issue (`inPathOrder`). The after step's code (#219), `mergeHold` in
`hold.ts`, `afterStepCall` and the after step's request rules, reads agents
by step, so it never takes a question librarian for the librarian at the
after step. A report only a step may make, such as `filing`, is rejected
from it.

**Restart.** A question librarian whose session was removed starts again
through `startQuestionLibrarian`, with its question brief and first prompt,
for the agent that `questionLibrarians` says asked it. With no accepted ask
for it in the log, Restart refuses: "The question it was started for is not
in the team's log." A stopped one is attached to like any agent
([[team-agent-starts]]).

## Decisions

- 2026-12-16 (#220): a question librarian is known from the log, by the
  accepted `ask-librarian` that started it. That one fact allows its one
  answer, puts the questions with it and makes the app stop it. Ruled out:
  reading it from its id or its name, and a `needs-you` report as what
  allows its answer, as the issue said.
- 2026-12-16 (#220): the app stops it once, and records the stop as
  `agent-stopped`, so a librarian you restart keeps running. Ruled out:
  stopping it on every run while its answer stands, which would stop a
  restarted one again.

## Gotchas

- A question librarian whose session stops or is removed without an answer
  or a `failed` keeps its questions "with a librarian": its wait counts only
  a listed, idle session ([[question-wait]]). Restart it.
- A question librarian that reports `failed` makes the team's phase
  `failed`, and notifies you, until the app stops it: a stopped agent counts
  for no phase and no hold ([[agent-session-state]]). It wakes the
  taskmaster with the line for a failed agent (#212).

## Known debt

Nothing yet.
