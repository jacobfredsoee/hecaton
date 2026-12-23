---
title: A question passed on to you
summary: Where a question the taskmaster passes on to you needs you, on the taskmaster while it can act, where you answer it and it passes your words on, and back on the agent that asked once it cannot act.
updated: 2026-12-23
---

## What it does

When the taskmaster cannot answer a teammate's question, it passes it on to
you with a note: one line on why it could not answer ([[questions]]). It
says more in its own terminal and waits for you there. So the question
needs you on the taskmaster, where you answer it (#544):

- The taskmaster at rest says "needs you", with the "!" mark and the item
  in what needs you, and a click on the notification opens its terminal
  ([[notifications]]). Busy, it says "working", as any agent ([[badges]]).
- The agent that asked says "asked the taskmaster", with no mark and no
  item.
- The strip and the Questions list say "passed to you" ([[terminal-pane]]),
  and the team's phase says "needs you" while the question holds
  ([[question-holds]]).

You answer in the taskmaster's terminal. The taskmaster passes your words on
to the agent that asked with its `answer` request ([[answers]]), and stops
(`resources/roles/taskmaster.md`, step 8). The question is then `answered`,
with your words in the Questions list. It is closed too when the agent that
asked reports again, so an answer typed into the asker's terminal still
closes it. The Questions list then keeps "passed to you" with the
taskmaster's note, and has no answer: a closed question keeps `passed-on`
([[questions]]).

Once the taskmaster cannot act, failed, stopped or gone, the question is
back on the agent that asked, which says "needs you" and has the item, as a
question still with the taskmaster that comes to you then
([[question-wait]]).

## Where the code is

- `src/main/pairs/questions.ts`: `teamQuestions` returns `passing` and
  `leadCanAct` in `TeamQuestions`.
- `src/main/pairs/describe.ts`, in `describePair`: `onLead`, whether a
  question needs you on the lead; `asking`, which gives the asker `asked`
  for one; `leadAtRest`, the lead's badge at rest; and `needsYou`, the
  phase.
- `src/main/notifications/needs.ts`, in `listNeeds`: `askedNeed`, a
  question's item with the session to put it on.
- `resources/roles/taskmaster.md`, step 8, "Pass it to the human".
- Tests: the #213 block of `src/main/pairs/describe.test.ts`,
  `src/main/notifications/needs.test.ts`, `src/main/pairs/questions.test.ts`,
  the step 8 text in `src/main/roles/builtin.test.ts`, and both tests of
  `e2e/questions.spec.ts` ([[end-to-end-tests]]).

## How it works

- **`passing`** is true while the lead's latest line is a `needs-you` that
  passed questions on. That line is the lead's note to you, never a question
  of its own, so `describePair` drops it as the lead's last report.
- **`leadCanAct`** is false in a team with no lead, and when the lead's
  latest line is a failure or `leadGone` says its session cannot take a
  question. It is the same test, `cannotAct`, that lets a question still
  `with-lead` come to you at once ([[question-wait]]).
- **`onLead(state)`** is true for a question that is `passed-on` while
  `leadCanAct`. For such a question `asking` gives the asker `asked`, "asked
  the taskmaster", as for one still with the lead.
- **The lead at rest.** A lead whose state would be `waiting` or `idle` gets
  `leadAtRest`: `needs-you` with the note of the newest open question it
  passed on, else `idle` (#211). Its badge comes from the open passed-on
  questions alone, not from its latest line, so it still needs you after a
  later request of its own, such as answering a second question, until the
  question is closed.
- **The phase** is "needs you" while a holding agent needs you, or while an
  open `passed-on` question holds, wherever it sits: past the before step
  the lead holds nothing by itself (#507, [[question-holds]]).
- **The items.** `listNeeds` reads an agent whose state is `needs-you`. On
  the lead it lists one item for each open `passed-on` question, beside the
  lead's own question if it has one, each built by `askedNeed` with the
  asker's key. Their words are on [[notifications]].

## Decisions

- 2026-12-23 (#544): a question the taskmaster passes on needs you on the
  taskmaster, its badge, mark, item and click, and you answer it there.
  Before, all of them pointed at the agent that asked, while the taskmaster
  held the context and waited for you in its own terminal (tracemagic #67).
  The taskmaster can explain and ask back, and its `answer` request puts
  your words in the log, so the Questions list shows what you decided.
  Ruled out: keeping the mark on the asker and telling the taskmaster to say
  nothing in its terminal, which would have you answer without its context
  and leave your answer out of the log; and a mark on both, two marks and
  two clicks for one question. This changes #213's "Clicking it opens the
  terminal of the agent that asked".
- 2026-12-23 (#544): once the taskmaster cannot act, a question it passed
  on is back on the agent that asked, as a question still with it is. A
  stopped agent raises no item, so otherwise the question would be on
  nobody. The item keeps the asker's key wherever it sits, so a question
  that moves is not notified twice.
- 2026-12-23 (#544): the lead's `needs-you` that passed questions on is
  never a question of its own (`passing`), and its badge comes from the
  open passed-on questions alone. The `passed-on` agent state is gone:
  "passed to you" is only a question's label. Ruled out: keeping
  `lead: 'passing' | 'passed'` with an override for the lead at rest, which
  would have been two paths to one badge.

## Gotchas

- A question's `passed-on` state says where it stands, not where you answer
  it: on the lead while `leadCanAct`, else on the agent that asked. Read
  both.
- Which agent gets the "!" mark follows the item's `sessionId`, not the
  badge ([[notifications]], "The counts"). Moving an item moves its mark.

## Known debt

- 2026-12-23 (#547): the phase's "needs you" in `describePair` in
  `src/main/pairs/describe.ts` has two sources, a holding agent's standing
  and an open passed-on question. Fine as it stands.
