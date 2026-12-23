---
title: Badges
summary: What a team agent's badge and the strip's words next to the issue number say, and why: the session first and the last report second, "interrupted" for an agent whose turn broke off, the words once approved, in a team with no review step, while the after step holds the merge, the taskmaster's own badge, and an agent whose question went to the taskmaster.
updated: 2026-12-23
---

## What it does

Each agent of a team has a badge next to its name in the agents pane
([[agents-pane]]): a few words for where it stands, such as "working",
"waiting for reviewer", "needs you" or "approved, waiting for checks". The
strip under the terminal says the team's words next to the issue number
([[terminal-pane]]). Both come from one pure function, `describePair`, which
the reconciler, auto-merge, what needs you ([[notifications]]) and the
team's status file ([[status-command]]) read too, so none of them disagree.

A badge tells the truth about the session before what the agent last
reported (#88). Once a team is approved, or has no review step and has
reported its pull request, the badges say where it stands on its way to a
merge instead of that each agent waits for the other (#89, #198).

## Where the code is

- `src/main/pairs/describe.ts`: `describePair`; `agentState`, the session
  first; `reportedState`, the last report; `asking`, where a question
  stands; `mergeStage`, the words on the way to a merge; `stateLabel`, every
  badge's words; `QUIET`, the badges that give way to them.
- `src/main/pairs/gates.ts`: `computeGates`, which gives each closed gate
  what it waits for (`waitingFor`) ([[merge-gates]]).
- `src/main/pairs/interrupted.ts`: `WORKING`, the reports of work, and
  `owesReports`, the steps whose agents can be "interrupted" (#518,
  [[interrupted-agents]]).
- `src/main/pairs/hold.ts`: `mergeHold`, the role the after step waits for.
  `src/main/pairs/lead.ts`: `nextBeforeStep`. `src/main/pairs/questions.ts`:
  `teamQuestions` ([[questions]]).
- `src/main/sessions/agents.ts`: `pairView`, which builds `describePair`'s
  merge input and gives each listed agent its badge.
- `src/shared/pairs.ts`: `AgentState`, `PairPhase` and `PairDescription`.
- The window: the `.agent-badge` in `AgentsPane.tsx`, and the words next to
  the issue number in `PairStrip.tsx`.
- Tests: `src/main/pairs/describe.test.ts`, with a block for each of #89,
  #198, #217, #211 (with #507 inside it), #213, #220 and #518, and
  `gates.test.ts` and `hold.test.ts`; end to end, `approved.spec.ts`,
  `worker-only.spec.ts`, `strip.spec.ts`, `taskmaster.spec.ts`,
  `questions.spec.ts` and `recover.spec.ts`.

## How it works

**The session first, the last report second (#88).**

- A permission prompt wins. A stopped session says "stopped", and one gone
  says "session gone" ([[agent-session-state]]).
- A busy session is "working", whatever it last reported. A question or a
  failure it reported still holds the team (its phase, and auto-merge) while
  the session finishes its turn.
- At rest, the last report decides: "needs you" (or where the question
  stands, below), "failed", "waiting for" after `waiting` or a hand-off,
  "idle" after `signed-off` or `nothing-to-file`, and after a report of work
  (`WORKING`) "interrupted" for an agent at build, review or after (#518):
  its turn ended before it reported again, such as when Claude Code lost its
  connection, and the app tells it to continue ([[interrupted-agents]]). An
  agent at another step keeps "working": the planner, at rest after
  `planning`, waits for your answers on purpose.
- After the app has delivered a hand-off to an agent, it no longer says it
  is "waiting for" the other until it reports again: an approved worker
  that read the verdict and stopped is at rest.
- An agent at review waits for the role that pushed the head last, the
  worker or the librarian (#217), or else for the roles at build; the
  others wait for the roles at review. With nobody to wait for, "waiting".

**Once approved (#89).** The badges, and the strip next to the issue number,
say where the team stands on its way to a merge:

| The team | Badge |
| --- | --- |
| Approved, a gate it has on still closed | "approved, waiting for checks", "approved, waiting for #12", "approved, waiting for main" |
| Approved, every gate it has on open, auto-merge off | "ready to merge" |
| The app is merging | "merging" |
| Merged | "merged" until it is cleaned up, then it moves to Done |

- It is approved when its log says so (the latest verdict approves, with no
  push reported since) and its Approved gate is open on the head commit, or
  the project has that gate off (#197). A new push or a "changes requested"
  verdict puts the usual words back at once, before the gates are read
  again. Until the gates are read the badges keep their usual words, and
  the strip says "approved".
- "Waiting for" names each closed gate, in the order of the gates: "checks"
  for Checks, whether checks run or failed, the pull request conflicts or is
  a draft; "conflicts" for the Conflicts gate that stands in for it when
  Checks is off; the open blockers by number, `#12` in the team's own repo
  and `owner/name#12` in another; the default branch by its name for Main
  healthy. Several are listed together: "approved, waiting for checks and
  main".
- "Merging" while the Merge button's merge or auto-merge runs, and whenever
  auto-merge is on and every gate is open, since it merges on its next run.
  Auto-merge is off for a team whose approval is your click on Merge (#197,
  [[approval]]), so it says "merging" only once you clicked. A team with
  auto-merge on that something holds back, an attention the reconciler
  raised or a question that holds it ([[question-holds]]), is not merged by
  itself, so it says "ready to merge". The taskmaster's own question past
  the before step holds nothing, so it does not keep the team from "merging".
- "Ready to merge" waits for your click on Merge, so it needs you
  ([[notifications]]).
- Only a badge that would say "waiting" or "idle" changes (`QUIET`). An
  agent at work, on a permission prompt, stopped or gone says so, as above.

**A team with no review step (#198).** A team with no agent at `review`,
such as the worker alone ([[teams]]), is never "in review", "approved" or
"waiting for reviewer", and its strip shows no round:

| The team | Badge |
| --- | --- |
| Before the pull request | "implementing" in the strip, and the worker's own badge as usual, such as "working" |
| Pull request reported, a gate it has on still closed | "waiting for checks", "waiting for checks and main" |
| Pull request reported, the gates not read yet | "waiting to merge" in the strip, "waiting" on the worker |
| Every gate it has on open, auto-merge off or not offered | "ready to merge" |
| The app is merging | "merging" |
| Merged | "merged" until it is cleaned up |

- With the Approved gate on, your click on Merge is the approval: the gate
  is open, the team reaches "ready to merge" and needs you as an approved
  team does. Auto-merge is not offered, so it never says "merging" by itself.
- With the Approved gate off and auto-merge on, it goes from "waiting for" to
  "merging" by itself once every gate it has on is open.
- `describePair` reads each agent's step: a team with none at `review` has
  no review step.

**While the after step holds the merge (#217).** The badges and the strip
wait for the librarian by its role, after any closed gate: "approved,
waiting for librarian", "approved, waiting for checks and librarian", or
"waiting for librarian" in a team with no review step. Never "ready to
merge" or "merging" while it holds ([[merge-gates]]). Before it starts, the
librarian has no session, so it is not listed. Busy on the wiki it says
"working", and at rest after `filing` "interrupted"; at rest after
`nothing-to-file` it takes the team's words, as any agent at rest; after its
push it says "waiting for reviewer", with the team "in review" again and the
round unchanged. In a led team they wait for the taskmaster by its role
until the librarian is started (#219), "approved, waiting for taskmaster";
after a skip, the gates alone decide.

**The taskmaster's badge (#211).** It says "working" while it decides and
"idle" at rest, or "needs you" at rest while a question it passed on to you
is open (#544, below), and "needs you", "failed", "stopped" or "session
gone" as any agent's. It never says "waiting for": it waits for nobody, so its own
`waiting` shows as "idle", and the words of an approved team, of the after
step and of a planning round leave it out. A request of its closes a
question or a failure it reported before. Once the before step is settled,
a failed or gone taskmaster, or one whose own question is with you (#507),
shows on its own badge, and still needs you, but the team's words and
auto-merge go on as if it were idle ([[led-teams]], [[question-holds]]).
`describePair` decides with the same `nextBeforeStep` as `decideTeam`.

**A question in a led team (#213).** An agent whose question went to the
taskmaster says "asked the taskmaster", named by the role at `lead`, also
while a librarian the taskmaster asked works on it (#220), and the team does
not need you. Once the answer's line is delivered it is at rest until it
reports again. One whose question went to planning says "waiting for
planner". One whose question came to you after the wait, or because the
taskmaster cannot act, says "needs you".

A question the taskmaster passed on to you needs you on the taskmaster,
where you answer it (#544). The taskmaster at rest says "needs you", with
the note of the newest open question it passed on (`leadAtRest` in
`describePair`); busy, it says "working", as any agent. The agent that
asked still says "asked the taskmaster", with no mark. The team's phase is
"needs you" ([[question-holds]]), and the strip and the Questions list say
"passed to you" ([[questions]]). Once the taskmaster has failed, stopped or
is gone, the question is back on the agent that asked, which says "needs
you". Where each question stands comes from `teamQuestions`.

## Decisions

- 2026-12-12 (#88): a badge comes from the session first, and never says
  "waiting" about a session that is at work. On #76 the worker's badge said
  "waiting for reviewer" and the reviewer's "waiting for worker" while their
  pull request could not merge, and the worker's kept saying so while it
  fixed the tests. Ruled out: the last report alone.
- 2026-12-12 (#89): once approved, the badges and the strip say where the
  team stands on its way to a merge. Ruled out: "waiting for" each other,
  which said nothing about what the merge waits for.
- 2026-12-22 (#518): an agent at build, review or after that is idle after a
  report of work says "interrupted", not "working": on memini #474 a
  reviewer whose API calls failed said "working" for over four hours. Why
  the word, and why the planner keeps "working", is on
  [[interrupted-agents]].

## Gotchas

- "Asked the taskmaster" is not in `QUIET`, so it never gives way to the
  team's words: an asker can say it while the strip says "ready to merge",
  since its open question holds auto-merge.
- After GitHub refuses an auto-merge, the badges still say "merging" while
  the app tries again every minute; only the strip says that it did not go
  through ([[merging]]).
- A gate's words come from `waitingFor` in `computeGates`. A gate with none
  falls back to its label in lower case, so a new gate needs its words
  there.

## Known debt

- 2026-12-23 (#547): while the session list has not loaded, an open
  question the taskmaster passed on has the taskmaster saying "working" and
  the asker "asked the taskmaster", so nothing is listed in what needs you
  until the list loads, though the phase already says "needs you". It is
  brief, and behaves as a busy taskmaster does. In `describePair` in
  `src/main/pairs/describe.ts`.
