---
title: A team's questions
summary: Where each question an agent of a team asks with `needs-you` stands, worked out from the log by `teamQuestions`, who reads it, and how a question with the taskmaster still reaches you.
updated: 2026-12-16
---

## What it does

An agent of a team asks a question by reporting `needs-you` with one line.
In a team with an agent at the `lead` step, the taskmaster, another agent's
question goes to the taskmaster first (#213, decision 30): the app types it
one fixed line, and it answers the question, sends the issue back to
planning, or passes the question on to you with a note. Without a lead, and
for the lead's own and the planner's questions, the question comes to you.

Where each question stands is worked out by one pure function,
`teamQuestions`, from the team's log, the lead's session and the time.
Everything that shows a question or acts on one reads it, so the badges, the
strip, the line to the lead, what needs you, auto-merge and the status file
never disagree.

What the app does and what you see are in
[`docs/design.md`](../design.md#11-pair-lifecycle): "The team's questions"
under "Built for teams" in section 11, the line among the hand-offs of its
step 3, the badges and the Questions list in section 16, and what notifies
you in section 17, until #269, #275 and #276 move them.

## Where the code is

- `src/main/pairs/questions.ts`: `teamQuestions`, with its input
  `QuestionsInput` and `QuestionAgent`, its result `TeamQuestions` of
  `QuestionEntry`s, `leadGone`, and `questionLabel`, the words of each state.
- `src/shared/pairs.ts`: `QuestionState`, `TeamQuestion`,
  `PairDescription.questions`, and the agent states `asked` and `passed-on`.
- `src/main/pairs/describe.ts`: `describePair` calls it for the badges (its
  `asking`), the phase, the `questions` list and the merge stage's `held`.
  `stateLabel` words "asked the taskmaster" and "passed to you", and
  `appText` shows the line's delivery as "Question delivered to
  taskmaster-1".
- `src/main/pairs/team.ts`: `decideTeam` calls it for the line to the lead,
  and for the planned line to an agent whose question went to planning.
- `src/main/roles/builtin.ts`: `questionLine`, the line, and
  `whoAnswersSentence`, the `{{whoAnswers}}` value, from
  `PairBriefContext.lead`.
- `src/main/pairs/lead.ts`: `silentSince` and `SILENT_AFTER_MS`, shared with
  `decideSilentLead`. `src/main/pairs/rounds.ts`: `bringsInBefore`.
  `src/main/pairs/messages.ts`: `savedAnswer`.
- `src/main/notifications/needs.ts`: `listNeeds`. `src/main/pairs/automerge.ts`:
  `decideAutoMerge`. `src/main/pairs/team-status.ts`: `teamStatus`
  ([[status-command]]).
- `src/main/pairs/service.ts`, on `PairService`: `noteQuestions` and
  `questionsSeen`, and `describe`, which passes `stuckAfterMs` as the wait.
  `src/main/index.ts`: `stuckAfterMs`, read once from `HECATON_E2E_STUCK_MS`.
  `src/main/sessions/agents.ts`: `PairAgentsSource.questionWaitMs`.
- `src/renderer/src/agents/PairStrip.tsx`: `OpenQuestion` and
  `QuestionList`.
- `resources/roles/taskmaster.md`, step 8;
  `resources/skills/leading-an-issue/SKILL.md`, "Questions from your team";
  and `{{whoAnswers}}` in `worker.md`, `reviewer.md` and `librarian.md`.
- Tests: `src/main/pairs/questions.test.ts`, the #213 cases in
  `describe.test.ts`, `team.test.ts`, `needs.test.ts`, `automerge.test.ts`
  and `PairStrip.test.tsx`, and `e2e/questions.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**The walk.** `teamQuestions` walks the log in time order (`inTimeOrder`,
[[data-on-disk]]). The lead is the first agent whose `step` is `lead`.
Rejected lines count for nothing.

- A `needs-you` opens a question. It goes to the lead (`with-lead`, with
  `lead` set to the lead's role) when the team has a lead, the asker is not
  the lead, and the asker is not at `before`. Else it is `with-you`. Its
  `source` is `<agent> needs-you <time>`, the name the line's hand-off is
  keyed by.
- Any other report of the asker closes its question. A request of the lead
  closes the lead's own question (#211); no other request closes one.
- A `handoff-delivered` to the lead with a question's `source` is when its
  line was typed: the wait starts there.
- A `request-done` that `savedAnswer` reads as an answer for an agent with
  an open question makes it `answered`. The answer's text is not on that
  line: it names the request by its source (`requestSource`,
  `<agent> request <time>`), which `savedAnswer` returns, and the text is on
  the lead's `request` line of that name, which the walk keeps by source.
- A `request-done` that `bringsInBefore` reads, the before step started or
  its agent brought back, makes every open question that went to the lead
  and is `with-lead` or `passed-on` `sent-to-planning`, with
  `sentToPlanningAt`.
- A `needs-you` of the lead while questions are `with-lead` passes them all
  on (`passed-on`), with its text as their note. With none, it is the
  lead's own question.

After the walk, an open question still `with-lead` comes to you as
`with-you`: at once when the lead cannot act, its latest line `failed` or
`leadGone` (never started, stopped, or unlisted past the grace,
[[agent-session-state]]); or once `silentSince` says the lead sat idle the
wait after its line, with the note "The taskmaster did not answer.". A
closed question that was `with-lead` or `with-you` becomes `closed`; the
others keep `answered`, `sent-to-planning` or `passed-on`.

The result's `lead` is what the lead's `needs-you` is while it is its latest
line: `passing` while a question it passed on is open, so its badge says
"passed to you", and `passed` once all are closed, which closes its
`needs-you` with them in `describePair`.

**Who reads it.**

| Reader | What it takes |
| --- | --- |
| `describePair` | The badges: `asked` while a question is with the lead or answered, "waiting for planner" once sent to planning, `needs-you` once it comes to you, and `passed-on` on the lead. The phase is "needs you" only for a question that comes to you. Every question, the newest first. An open question sets the merge stage's `held`. |
| `decideTeam` | The line to the lead, once per `needs-you` whose question is open and `with-lead`. The planned line to an asker whose `sentToPlanningAt` falls in the planning round that the `planned` ends. |
| `listNeeds` | The open question of an agent that needs you, from `PairDescription.questions`: the title "passed on by the taskmaster" and the note under the question. The item is keyed by the question's time. |
| `decideAutoMerge` | Holds while any question is open: "An agent has an open question." |
| `teamStatus` | The open questions, the oldest first, each with `agent`, `text` and its label as `state`. |
| `PairStrip` | At the top, `OpenQuestion` draws an open question with the lead as a plain line, and one with you or passed on as an alert. An open question that is answered or sent to planning is in the list only. `QuestionList` holds every question. |

**After the answer's line.** `describePair` counts a hand-off delivered to
the asker since its `needs-you` as what it waited for, as after `waiting`
(#88), while its question is with the lead, answered or sent to planning.
Its badge is then idle until it reports again, and the question stays open
and holds auto-merge.

**A change with no new line.** The wait running out, or the lead stopping,
changes where a question stands with nothing new in the log, and the
window's view is sent only when the log or the sessions change. So
`noteQuestions` compares each pair's question states with the reconciler's
run before, and calls `onGates`, which sends the agents view again, when
they differ. What needs you is collected from a fresh view every 5 seconds,
so the notification would come without it, but the strip would lag.

**The wait in tests.** `src/main/index.ts` reads `HECATON_E2E_STUCK_MS` once
and gives it to the reconciler (`stuckAfterMs`) and to the window's view
(`questionWaitMs` in `pairSource`).

## Decisions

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
- 2026-12-16 (#213): the wait is #212's five minutes, through `silentSince`
  shared with `decideSilentLead`, counted from when the line was typed, with
  the lead idle. Ruled out: a wait of its own.
- 2026-12-16 (#213): a question's item in what needs you is keyed by when it
  was asked, not by its text, so a question that comes to you later is
  notified once. Ruled out: the key by text, which a question with the same
  text asked again would share.
- 2026-12-16 (#213): the librarian's brief says who gets its question too,
  since a question goes by the asker's step, not its role. The issue named
  the worker's and the reviewer's.

## Gotchas

- Read where a question stands from `teamQuestions`, never from the asker's
  latest report. A `needs-you` no longer means it needs you: in a led team
  it may be with the taskmaster, answered or sent to planning.
- Who gets a question is decided by the `step` fact. A role of your own at
  `before` would keep its questions with you, as the planner does.
- `decideTeam` delivers at most one hand-off per session per run, the oldest
  first ([`docs/design.md`](../design.md#11-pair-lifecycle), "How steps 2 to
  4 run"). With two questions open, the lead gets the second line in a later
  run, once the first is delivered, and only if that question is still with
  it. Each question's wait starts when its own line is typed.
- `decideTeam` calls `teamQuestions` with no wait, and needs none: it only
  asks whether a question is with the lead before its line is typed, and
  the wait starts at the line.
- A new state that depends on the time needs the shortened wait in both
  describers, the reconciler's and the window's, or the strip and the
  reconciler disagree in a test.

## Known debt

- 2026-12-16 (#328): `appText` in `src/main/pairs/describe.ts` reads a
  hand-off's kind from its `source` twice, for "Question delivered to" and
  for the after step's "After step put to" (#219). Two copies, fine for now.
- 2026-12-16 (#324): `PairService.questionsSeen` in
  `src/main/pairs/service.ts` keeps one entry per pair and never drops it,
  and `noteQuestions` runs `describePair` once more per pair in every
  reconciler run.
- 2026-12-16 (#324): the wait is read from the lead's session as it is now,
  as for #212's silent lead. A question that came to you after the wait goes
  back to "with the taskmaster" while the lead's session is busy again, for
  example when you type into it. The notification is not repeated.
- 2026-12-16 (#324): the reviewer's and the librarian's briefs
  (`resources/roles/reviewer.md`, `resources/roles/librarian.md`) have no
  step for the planner's "read the issue again" line, which they can now
  get when their question went to planning. The line explains itself.
- 2026-12-16 (#324): nit: the note line, the role and ": " then the text,
  is written twice in `src/renderer/src/agents/PairStrip.tsx`, in
  `OpenQuestion` and `QuestionList`. Two copies, fine for now.
