---
title: Which question holds a team
summary: Which open question holds a team back, its phase and auto-merge, as each question's `holds`: every open question, but the taskmaster's own once the before step is settled, and which readers take `holds` and which take `open`.
updated: 2026-12-23
---

## What it does

An open question of a team's agent holds the team back. Its phase says
"needs you" once the question comes to you ([[questions]]), and auto-merge
waits for it wherever it is ([[merging]]). One question does not: the
taskmaster's own question to you, once the before step is settled (#507).
It still needs you on the taskmaster's badge ([[badges]]), in what needs you
([[notifications]]) and in the status file ([[status-command]]), until a
request of the taskmaster closes it, but the team goes on to its merge as if
the taskmaster were idle. A failed or gone taskmaster holds nothing past the
before step by the same rule (#211, decision 25, [[led-teams]]).

## Where the code is

- `src/main/pairs/describe.ts`, in `describePair`: `holds(agentId)`, the
  rule; `holding`, the agents the phase reads; and `questions`, the listed
  questions, each with `holds: open && holds(agent)`. The merge stage's
  `held` reads them.
- `src/shared/pairs.ts`: `TeamQuestion.holds`. `src/main/pairs/questions.ts`:
  `QuestionEntry`, a `TeamQuestion` without `holds`.
- `src/main/pairs/automerge.ts`: `decideAutoMerge`, with "An agent has an
  open question.".
- Tests: the block "its own question past the before step (#507)" inside the
  #211 block of `src/main/pairs/describe.test.ts`, and the #507 tests in
  `automerge.test.ts`, `team-status.test.ts` and `service.test.ts` ("merges
  by auto-merge past the before step with only its own question open"),
  built on `ledApproval` ([[team-log-builders]]).

## How it works

- `holds(agentId)` is true for every agent but the lead, and for the lead
  until the before step is `settled` ([[led-teams]]). The step is read as it
  stands now, at the end of the walk, not when the question was asked: a
  question the lead asked while it decided, or while the planner it brought
  in planned, holds until the step is settled, then stops.
- The phase reads `holding`, the agents that hold: "needs you", "session
  gone" and "failed" come from them ([[badges]]). "Needs you" comes too from
  an open question the lead passed on that holds, wherever it sits (#544):
  it needs you on the lead, which past the before step holds nothing by
  itself ([[passed-on-questions]]).
- A question holds while it is open and its asker holds. A question the lead
  passed on to you is its asker's ([[questions]], "The walk"), so it holds
  with no special case, also while it needs you on the lead. The lead's own is a `needs-you` of the lead while
  none of its team's questions are with it.
- Two readers take `holds`. The merge stage's `held` in `describePair`, so
  an approved team with auto-merge on says "ready to merge", not "merging",
  while a question holds it. And `decideAutoMerge`, which holds the merge
  with "An agent has an open question.".
- The others read `open`: they say where a question stands, not whether it
  holds. The line to the lead in `decideTeam`, what needs you in
  `listNeeds`, the open questions in `teamStatus`, and the strip's
  `OpenQuestion`.

## Decisions

- 2026-12-21 (#507): past the before step, the lead's own question holds
  nothing, neither the team's phase nor auto-merge, as a failed or gone lead
  holds nothing then (#211, decision 25). Only a request of the lead closes
  its own question, and you may settle it elsewhere, such as by typing into
  another agent's terminal, which leaves no line in the log. On #498 such a
  question stayed open for good and held an approved team on "needs you"
  with every gate open. Jacob chose this on the issue, and accepted that
  past the before step the taskmaster cannot hold an auto-merge by asking
  you: its decision about the after step (#219) is its only hold on the
  merge then. Ruled out: a control in the window to close the question, new
  and still leaving the team stuck until you find it; and a new report with
  which the lead withdraws its question, which depends on the lead noticing.
- 2026-12-21 (#507): whether a question holds is a field of the
  description, `TeamQuestion.holds`, set by `describePair`. `decideAutoMerge`
  sees only the description, and a question's other fields cannot tell the
  lead's own from another that is with you. #211's `holding` filter became
  one rule, `holds(agentId)`, for a failed lead, a gone lead and the lead's
  own question. Ruled out: `teamQuestions` setting it by walking the before
  step itself with `beforeStep(events)`, which would put the #211 rule in
  two places; `teamQuestions` says only where a question stands.

## Gotchas

- Read `holds`, not `open`, for whether a question holds the team back. An
  open question may hold nothing.
- Past the before step, every `needs-you` of the taskmaster's own holds
  nothing, also one it reports when the app refuses to send the issue back
  to planning because no planner is on (`taskmaster.md`, step 7): the team
  can merge before you decide what it asks. Its `needs-you` after another
  agent failed holds nothing either, but the failed agent holds the team by
  its own phase.
- A team past its before step whose only open question is the lead's own
  can be called stuck ([[stuck]], Known debt).

## Known debt

Nothing yet.
