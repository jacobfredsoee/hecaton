---
title: When a question comes to you
summary: How a question with the taskmaster, or with a librarian it asked, still comes to you, at once or after the wait, which line the wait starts on (`waitOn`), how the window learns of a change with no new line, and why the strip can come up to 10 seconds after the notification.
updated: 2027-01-01
---

## What it does

A question an agent of a led team asks goes to the taskmaster
([[questions]]), and the taskmaster may ask a librarian about it
([[asking-a-librarian]]). Neither may leave it with nobody. A question with
the taskmaster comes to you (`with-you`) at once when the taskmaster cannot
act, or when it sits idle five minutes after the line that told it of the
question, with the note "The taskmaster did not answer." (#213). A question
with a librarian comes to you when the librarian sits idle five minutes after
its start with no answer, with "The librarian did not answer." (#220).
`teamQuestions` decides this after its walk of the log.

## Where the code is

- `src/main/pairs/questions.ts`: the loop after the walk in `teamQuestions`,
  `QuestionEntry.waitOn` and `leadGone`.
- `src/main/pairs/lead.ts`: `silentSince` and `SILENT_AFTER_MS`, shared with
  `decideSilentLead` and the after step's `afterStepCall` (#219,
  [[agent-session-state]]).
- `src/main/pairs/team.ts`: `decideTeam` names each hand-off by its
  `source`, which `waitOn` holds.
- `src/main/pairs/service.ts`, on `PairService`: `noteQuestions` and
  `questionsSeen`, and `describe`, which passes `stuckAfterMs` as the wait.
  `src/main/index.ts`: `stuckAfterMs`, read once from `HECATON_E2E_STUCK_MS`.
  `src/main/sessions/agents.ts`: `PairAgentsSource.questionWaitMs`.
- Tests: `src/main/pairs/questions.test.ts`, the second test of
  `e2e/questions.spec.ts` ([[end-to-end-tests]]).

## How it works

**At once.** An open question still `with-lead` after the walk comes to you
when the lead cannot act: its latest line is `failed`, or `leadGone` says it
was never started, is stopped, or is unlisted past the grace
([[agent-session-state]]). A question the lead passed on keeps `passed-on`,
and then needs you on the agent that asked, not on the lead
([[passed-on-questions]]).

**The lead's wait.** Else it comes to you once `silentSince` says the lead's
session sat idle the wait after the line named by the question's `waitOn`
was typed: the `handoff-delivered` to the lead with that `source`.
`waitOn` is at first the question's own `source`, the line about the
question. After a librarian it is the line about the librarian's answer
(its request, `<librarian> request <time>`) or its failure
(`<librarian> failed <time>`). So the wait is paused while the question is
`with-librarian`, and starts again when that line is typed. A lead at work
or on a permission prompt is not silent.

**The librarian's wait.** An open question still `with-librarian` comes to
you once `silentSince` says the librarian's own session sat idle the wait
after its `startedAt`. A librarian whose session is stopped or gone is not
silent, so its questions stay with it ([[question-librarian]], Gotchas).

**A change with no new line.** The wait running out, or the lead stopping,
changes where a question stands with nothing new in the log, and the
window's view is sent only when the log or the sessions change. So
`noteQuestions` compares each pair's question states with the reconciler's
run before, and calls `onGates`, which sends the agents view again, when
they differ. What needs you is collected from a fresh view every 5 seconds
(`updateBadges` on `badgesTimer` in `src/main/index.ts`), so the notification
would come without it, but the strip would lag.

**The strip can come after the notification.** `noteQuestions` runs only
when the reconciler does, which, with no new line in the log and no change
in the sessions, is on its 10-second timer (`reconcileTimer`,
[[reconciler]]). So after a wait runs out the notification can come first,
and the strip's alert up to about 10 seconds later. A test that waits for the
strip after the notification gives it more than the default 5 seconds, as
`e2e/questions.spec.ts` gives it `SLOW` (#616).

**The wait in tests.** `src/main/index.ts` reads `HECATON_E2E_STUCK_MS` once
and gives it to `PairService` alone (`stuckAfterMs`). `PairService.questionWait()`
is the one reader of it: the reconciler (`describe`) and the window's view
(`questionWaitMs` in `PairService.agentsSource`) both take it from there.

## Decisions

- 2026-12-16 (#213): the wait is #212's five minutes, through `silentSince`
  shared with `decideSilentLead`, counted from when the line was typed, with
  the lead idle. Ruled out: a wait of its own.
- 2026-12-16 (#220): while a question is with a librarian the lead's wait is
  paused, and it starts again when the line about the librarian's answer or
  failure is typed to the lead, the way #213's wait starts on the line about
  the question, not when the answer is saved. So a busy lead is not counted
  as silent while the line waits. The librarian gets the same wait, through
  the same `silentSince`, from its start, as the issue suggested. Ruled out:
  starting the lead's wait again when the answer is saved.
- 2027-01-01 (#616): the strip may come up to a reconciler run after the
  notification, and a test that checks both waits for it. Ruled out:
  changing the app's timers, for a lag of seconds between two signs of the
  same question.

## Gotchas

- A hand-off is named by its `source`, which `handoff-delivered` repeats:
  an agent's report as `<agent> <type> <time>`, such as `worker-1 needs-you
  <time>` or `librarian-q1 failed <time>`, and the line about an answer by
  the request that sent it, `<agent> request <time>`. Only `decideTeam`
  names them. A new line a question's wait should start on is named there,
  and `waitOn` set to the same name.
- `decideTeam` delivers at most one hand-off per session per run, the oldest
  first ([[hand-offs]]). With two questions open, the lead gets the second
  line in a later
  run, once the first is delivered, and only if that question is still with
  it. Each question's wait starts when its own line is typed.
- `decideTeam` calls `teamQuestions` with no wait, and needs none: it only
  asks whether a question is with the lead before its line is typed, and
  the wait starts at the line.
- A new state that depends on the time needs the shortened wait in both
  describers, the reconciler's and the window's, or the strip and the
  reconciler disagree in a test.

## Known debt

- 2026-12-16 (#324): `PairService.questionsSeen` in
  `src/main/pairs/service.ts` keeps one entry per pair and never drops it,
  and `noteQuestions` runs `describePair` once more per pair in every
  reconciler run.
- 2026-12-16 (#324): the wait is read from the lead's session as it is now,
  as for #212's silent lead. A question that came to you after the wait goes
  back to "with the taskmaster" while the lead's session is busy again, for
  example when you type into it. The notification is not repeated.
