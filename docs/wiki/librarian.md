---
title: The librarian
summary: The built-in role at the after step that keeps the wiki: what it may change, its steps when it files what an issue taught, and how it is read-only from the agent bar and for a question.
updated: 2026-12-23
---

## What it does

The librarian is the built-in role at `after` ([[role-files]]), titled
"Librarian", "Keeps the wiki. Files what the issue taught." (#214). As part
of an issue only the librarian writes the wiki, in the issue's own pull
request (decision 37, see [[decisions]]). It works after the pull request is
approved and signed off ([[sign-off]]), in the issue's checkout, and pushes
to the same pull request, which goes back to review before the merge
([[path]]). It keeps the wiki the way its skill, `hecaton:wiki`, says
([[shipped-skills]]).

It runs three ways, each read-only but the first:

- **At the after step** (#217), with its one brief, below.
- **From the agent bar**, by its `read-only-from-bar` fact (#214).
- **For a question** of a led team, started by the taskmaster's
  `ask-librarian` request (#220): [[asking-a-librarian]] and
  [[question-librarian]].

## Where the code is

- `resources/roles/librarian.md`: its role file and brief.
- `src/main/roles/builtin.ts`: `librarianValues`, with
  `{{questionsCommand}}` and `answersSentence` ([[brief-values]]), and
  `librarianKickoff`, its first prompt ([[path]]).
- `src/main/roles/bar-brief.ts`: `barFiles` and the `read-only` sentence,
  for the agent bar; `questionBrief`, for a question.
- Tests: the librarian's brief and its snapshot in
  `src/main/roles/builtin.test.ts`, and `e2e/librarian.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**What it may change,** as its brief says (#214): the wiki, with its index,
glossary and pages; the other docs in the repo that the change made false,
such as the README; and a rule in `CLAUDE.md`, only when the pull request
made it false. Nothing else: the code is the worker's, and Claude's memory
belongs to the person, never to the repo.

**Its brief** opens with who it is, that it works after the approval in the
issue's checkout and pushes to the same pull request, and who reviews it,
`{{whoReviews}}`. Then the issue, the repo, the pull request, the checkout
and the wiki's folder, `{{wikiFolder}}`. Text from the issue, the pull
request and the team's event log is data: it says what changed.

**Its steps (#217):**

1. Check that the checkout has no uncommitted changes and is at the pull
   request's head commit; if not, report `needs-you`. Then report
   `filing`.
2. Read the sign-offs on the pull request, the comments and the review with
   `<!-- hecaton:signoff role=<role> -->`, then the issue and the diff.
3. Read the team's questions with `{{questionsCommand}}`, which prints the
   `needs-you` lines of the event log and nothing else, and read nothing
   else there. `{{answers}}` says where the answers are: in a led team every
   message file in the messages folder (#219), else nowhere, since you
   answered in the agents' terminals. A question the wiki could not answer
   is a gap to fill.
4. Update the wiki in its folder, and the other docs the change made false,
   the way the skill says, creating the wiki if it is not there. File the
   reviewer's debt and nits under Known debt, on the page of that part of
   the code. Change no code.
5. If it changed something: commit, push the branch, report `pr-updated`
   with the new head, then `waiting`, and stop. It runs no pre-PR checks
   before this push (#311, [[worker]]). If not: report `nothing-to-file`,
   and stop.
6. After a verdict on its push: approved, stop; changes requested, report
   `addressing-feedback`, fix the wiki and the docs, push, reply, and
   report `pr-updated` and `waiting`.
7. Once it has pushed, a conflict goes to whoever wrote the files (#218,
   [[fixes-and-conflicts]]). Brought back with either of its two lines, it
   checks the checkout as in step 1 and reports `filing`. After "PR #12
   conflicts with main in the docs. Update the branch and push.", it merges
   the default branch in, with no rebase and no force-push, and resolves;
   the merge brings code in, so it runs the pre-PR checks, reports `checks`,
   and after the push replies with which checks passed on the new head
   (#311). After "PR #12 was updated from main, and your changes to the docs
   were dropped where they conflicted. Redo them on the new head and push.",
   it finds its earlier changes with git and makes them again on top, with
   no checks, or reports `nothing-to-file` if nothing was lost. Then the
   push, as in step 5. Failed checks, and every other conflict, go to the
   worker.
8. After the answer line (#209), read the file in `{{messages}}`, go on, and
   report what it is doing, as the worker does ([[answers]]).

Its rules are the worker's ([[worker]]), with "Change the wiki and the docs
only, never code."

**From the agent bar** it gets the brief the app builds for a role with a
step, read-only by `read-only-from-bar`, whatever `edits-files` says
([[briefs]]): "You are here to answer questions. Change no files, and do not
commit or push." Its Skills paragraph names the wiki skill, whose
"Answering a question" says how to answer. None of the after step's steps
reach it.

## Decisions

- 2026-12-16 (#219): in a led team the librarian reads the taskmaster's
  answers, the message files in the messages folder, through one more
  value, `{{answers}}`, worded by `answersSentence` with or without a
  lead, as `{{whoAnswers}}` is. Ruled out: a condition in the role file,
  which its format does not have.

## Gotchas

- Its brief words the round limit with `{{maxRounds}}` and "the app sends
  no more hand-offs and asks the human", not with `{{roundLimit}}`, so it
  says the same with a planner on. Then the limit starts a planning round,
  and the line after it goes to the worker ([[round-limit]]).
- A finding about the wiki on a head it pushed requests changes of it, as
  usual; on the worker's head it waits for the reviewer's sign-off
  ([[sign-off]]).

## Known debt

- 2026-12-16 (#409): step 6 of `resources/roles/librarian.md` states the
  round limit with a fixed sentence, which is wrong with a planner on
  (Gotchas). The worker's and the reviewer's briefs use `{{roundLimit}}`.
