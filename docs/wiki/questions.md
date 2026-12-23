---
title: A team's questions
summary: Where each question an agent of a team asks with `needs-you` stands, worked out from the log by `teamQuestions`, with the taskmaster, with a librarian it asked, answered, sent to planning or with you, and who reads it.
updated: 2026-12-23
---

## What it does

An agent of a team asks a question by reporting `needs-you` with one line.
In a team with an agent at the `lead` step, the taskmaster, another agent's
question goes to the taskmaster first (#213, decision 30): the app types it
one fixed line, and it makes one of four moves. It answers the question,
asks a librarian ([[asking-a-librarian]], #220), sends the issue back to
planning, or passes the question on to you with a note. Without a lead, and
for the lead's own and the planner's questions, the question comes to you.

Where each question stands is worked out by one pure function,
`teamQuestions`, from the team's log, the sessions of the lead and of a
librarian it asked, and the time. Everything that shows a question or acts
on one reads it, so the badges, the strip, the line to the lead, what needs
you, auto-merge and the status file never disagree. When a question with the
taskmaster or a librarian comes to you all the same is on [[question-wait]],
where one the taskmaster passed on needs you, on the taskmaster where you
answer it, on [[passed-on-questions]], and which open question holds the
team back, its phase and auto-merge, on [[question-holds]].

While a question is with the taskmaster or a librarian it asked, you are
not notified and the team does not need you: the asker's badge says "asked
the taskmaster". The line to the taskmaster is one of the [[hand-offs]]. The
badges are on [[badges]], the strip's questions and the Questions list on
[[terminal-pane]], what notifies you on [[notifications]], and what an
answer may hold on [[answers]].

## Where the code is

- `src/main/pairs/questions.ts`: `teamQuestions`, with its input
  `QuestionsInput` and `QuestionAgent`, its result `TeamQuestions` of
  `QuestionEntry`s, each a `TeamQuestion` without `holds`, with their
  `waitOn` and `librarian` (#220), and
  `questionLabel`, the words of each state.
- `src/shared/pairs.ts`: `QuestionState`, `TeamQuestion` with its
  `lookedUp` (#220) and `holds` (#507, [[question-holds]]),
  `PairDescription.questions`, and the agent state `asked`.
- `src/main/pairs/librarian.ts`: `askedLine` and `questionLibrarians`, the
  librarians the lead asked ([[asking-a-librarian]],
  [[question-librarian]]).
- `src/main/pairs/describe.ts`: `describePair` calls it for the badges (its
  `asking` and `leadAtRest`, [[passed-on-questions]]), the phase, and the
  `questions` list, giving each its `holds`, which the merge stage's `held`
  reads. `stateLabel` words "asked the taskmaster", and `appText` shows the
  line's delivery as "Question delivered to taskmaster-1".
- `src/main/pairs/team.ts`: `decideTeam` calls it for the line to the lead,
  and for the planned line to an agent whose question went to planning.
- `src/main/roles/builtin.ts`: `questionLine`, the line, and
  `whoAnswersSentence`, the `{{whoAnswers}}` value, from
  `PairBriefContext.lead`.
- `src/main/pairs/rounds.ts`: `bringsInBefore`. `src/main/pairs/messages.ts`:
  `savedAnswer`.
- `src/main/notifications/needs.ts`: `listNeeds`, with `askedNeed`.
  `src/main/pairs/automerge.ts`:
  `decideAutoMerge`. `src/main/pairs/team-status.ts`: `teamStatus`
  ([[status-command]]).
- `src/renderer/src/agents/PairStrip.tsx`: `OpenQuestion` and
  `QuestionList`. `src/shared/agents.ts`: `noteText`, the line under a
  question for a note.
- `resources/roles/taskmaster.md`, steps 8 and 10;
  `resources/skills/leading-an-issue/SKILL.md`, "Questions from your team";
  and `{{whoAnswers}}` in `worker.md`, `reviewer.md` and `librarian.md`.
- Tests: `src/main/pairs/questions.test.ts`, the #213, #220 and #507 cases
  in `describe.test.ts`, `team.test.ts`, `needs.test.ts`, `automerge.test.ts`,
  `team-status.test.ts` and `PairStrip.test.tsx`, and `e2e/questions.spec.ts`
  and
  `e2e/ask-librarian.spec.ts` ([[end-to-end-tests]]).

## How it works

**The walk.** `teamQuestions` walks the log in time order (`inTimeOrder`,
[[event-log]]). The lead is the first agent whose `step` is `lead`.
Rejected lines count for nothing.

- A `needs-you` opens a question. It goes to the lead (`with-lead`, with
  `lead` set to the lead's role) when the team has a lead, the asker is not
  the lead, and the asker is not at `before`. Else it is `with-you`. Its
  `source` is `<agent> needs-you <time>`, the name the line's hand-off is
  keyed by, and its `waitOn` starts as the same.
- Any other report of the asker closes its question. A request of the lead
  closes the lead's own question (#211); no other request closes one.
- A `handoff-delivered` to the lead is kept by its `source`, as when that
  line was typed: a question's wait starts at its `waitOn` line
  ([[question-wait]]).
- An app `request-done` that `askedLine` reads, the lead asked a librarian
  (#220), makes every open question `with-lead` `with-librarian`, with that
  librarian as `librarian`.
- The librarian's accepted answer, a `request-done` that `savedAnswer` reads
  for a request of a librarian `questionLibrarians` knows, puts its
  questions back `with-lead`, with the answer as `lookedUp` and its request
  as `waitOn`, the name of the answer's line to the lead. Its `failed`
  report does the same with no `lookedUp`, and `<librarian> failed <time>`,
  the name of the lead's line about a failed agent, as `waitOn`.
- A `request-done` that `savedAnswer` reads as an answer for an agent with
  an open question makes it `answered`. The answer's text is not on that
  line: it names the request by its source (`requestSource`,
  `<agent> request <time>`), which `savedAnswer` returns, and the text is on
  the `request` line of that name, which the walk keeps by source.
- A `request-done` that `bringsInBefore` reads, the before step started or
  its agent brought back, makes every open question that went to the lead
  and is `with-lead`, `with-librarian` or `passed-on` `sent-to-planning`,
  with `sentToPlanningAt`.
- A `needs-you` of the lead while questions are `with-lead` passes them all
  on (`passed-on`), with its text as their note. With none, it is the
  lead's own question.

After the walk, an open question still with the lead or a librarian may come
to you as `with-you` ([[question-wait]]). A closed question that was
`with-lead`, `with-librarian` or `with-you` becomes `closed`; the others
keep `answered`, `sent-to-planning` or `passed-on`.

The result also has `passing`, whether the lead's latest line is a
`needs-you` that passed questions on, and `leadCanAct`. Both are on
[[passed-on-questions]].

**Who reads it.**

| Reader | What it takes |
| --- | --- |
| `describePair` | The badges: `asked` while a question is with the lead, with a librarian, answered, or passed on while the lead can act, "waiting for planner" once sent to planning, and `needs-you` once it comes to you otherwise. The lead at rest is `needs-you` while a question it passed on is open and it can act ([[passed-on-questions]]). The phase is "needs you" for a question that comes to you and holds, and for an open passed-on one that holds. Every question, the newest first, with its `holds`: open, and not the lead's own past the before step ([[question-holds]]). A question that holds sets the merge stage's `held`. |
| `decideTeam` | The line to the lead, once per `needs-you` whose question is open and `with-lead`. The planned line to an asker whose `sentToPlanningAt` falls in the planning round that the `planned` ends. |
| `listNeeds` | The open question of an agent that needs you, from `PairDescription.questions`, built by `askedNeed`: on the asker, or on the lead for each one it passed on ([[passed-on-questions]]). One passed on has the title "passed on by the taskmaster" and the note under the question, said by `noteText`. The item is keyed by the asker and the question's time, wherever it sits. |
| `decideAutoMerge` | Holds while any question holds (`holds`, not `open`): "An agent has an open question." |
| `teamStatus` | The open questions, the oldest first, each with `agent`, `text` and its label as `state`, such as "with a librarian". |
| `PairStrip` | At the top, `OpenQuestion` draws an open question with the lead or a librarian as a plain line, and one with you or passed on as an alert. An open question that is answered or sent to planning is in the list only. `QuestionList` holds every question, with what a librarian found (`lookedUp`) in full under it, then the note. The note and what a librarian found are said by `noteText`. |

**After the answer's line.** `describePair` counts a hand-off delivered to
the asker since its `needs-you` as what it waited for, as after `waiting`
(#88), while its question is with the lead, answered or sent to planning.
Its badge is then idle until it reports again, and the question stays open
and holds auto-merge.

## Decisions

- 2026-12-18 (#396): a note under a question, on screen and in a
  notification, is said by `noteText` in `src/shared/agents.ts`, not written
  where it is drawn. See [[architecture]].
- 2026-12-16 (#213): passing on is read from the open questions, as the
  issue suggested: a lead's `needs-you` while teammates' questions are with
  it passes all of them on, with its report as the note. It needed no
  change to the report command or the briefs. Ruled out: a flag on the
  report that names the question, such as `--about worker-1`.
- 2026-12-16 (#213): a sixth state, `with-you`, for a question that comes
  to you without being passed on: in a team with no lead, from the lead or
  the planner, after the wait, or when the lead cannot act. A closed
  question keeps `answered`, `sent-to-planning` or `passed-on` as its
  history, so the list still says what was decided; only the others become
  `closed`. Ruled out: the issue's five words alone, which had none for a
  question that came to you without the taskmaster.
- 2026-12-16 (#213): once the answer's line is delivered, the asker's badge
  is idle until it reports again, and its question stays open, so
  auto-merge waits. In a led team this replaces #209's "needs you until it
  reports again", and #209's tests changed with it. Ruled out: keeping
  "needs you", which would notify you of a question the taskmaster
  answered.
- 2026-12-16 (#213): a question's item in what needs you is keyed by when it
  was asked, not by its text, so a question that comes to you later is
  notified once. Ruled out: the key by text, which a question with the same
  text asked again would share.
- 2026-12-16 (#213): the librarian's brief says who gets its question too,
  since a question goes by the asker's step, not its role. The issue named
  the worker's and the reviewer's.
- 2026-12-16 (#220): `with-librarian` is a state of the one list, not a
  second list, and the asker's badge still says "asked the taskmaster": the
  question is still the taskmaster's to answer. The `ask-librarian` request
  names no question, so every question with the lead when it asks goes with
  it, and gets the librarian's answer as `lookedUp`. A question asked after
  that stays with the lead. Ruled out: naming the question in the request,
  which would change the request the issue described.

## Gotchas

- Read where a question stands from `teamQuestions`, never from the asker's
  latest report. A `needs-you` no longer means it needs you: in a led team
  it may be with the taskmaster, with a librarian, answered or sent to
  planning.
- Who gets a question is decided by the `step` fact. A role of your own at
  `before` would keep its questions with you, as the planner does.
- A librarian's answer goes to the taskmaster, not to the asker: it makes
  no question `answered`. The question is answered only once the taskmaster
  passes the answer on with its own `answer` request.

## Known debt

- 2026-12-23 (#547): the header comment of `src/main/pairs/questions.ts`
  has a short line left unreflowed, "(#544). A question with the lead comes
  to you all the".
- 2026-12-16 (#328): `appText` in `src/main/pairs/describe.ts` reads a
  hand-off's kind from its `source` twice, for "Question delivered to" and
  for the after step's "After step put to" (#219). Two copies, fine for now.
- 2026-12-16 (#324): the reviewer's and the librarian's briefs
  (`resources/roles/reviewer.md`, `resources/roles/librarian.md`) have no
  step for the planner's "read the issue again" line, which they can now
  get when their question went to planning. The line explains itself.
- 2026-12-16 (#332): in `teamQuestions` in `src/main/pairs/questions.ts`,
  asking a librarian moves every question then with the lead to
  `with-librarian`, so with two questions open the librarian's answer shows
  as "Librarian: ..." under both, even when the lead asked about one, and
  the other's wait is paused until the librarian is done. The request names
  no question, so the app cannot tell them apart.
