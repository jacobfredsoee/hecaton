---
title: The reviewer
summary: The built-in role at the review step: its brief and its steps, the five rules that decide what each finding becomes, and how its verdict is posted.
updated: 2026-12-23
---

## What it does

The reviewer is the built-in role at `review` ([[role-files]]). It reviews
the pull request of one issue and gives a verdict, approve or request
changes, on each head pushed to it. Its approval is the one the Approved
gate reads ([[approval]]). It never edits files, pushes or merges. How it
reviews is in its skill, `hecaton:reviewing`: two readings kept apart and
the filing bar ([[shipped-skills]]). Its brief holds the protocol with the app, and
what the filing bar needs from this app.

It shares the rules of the worker's brief ([[worker]]), and does not run the
pre-PR checks (#311). In a team with a librarian its brief has a Sign-off
section, and its sign-off ends an approving verdict ([[sign-off]]).

## Where the code is

- `resources/roles/reviewer.md`: its role file and brief.
- `resources/skills/reviewing/SKILL.md`: the two readings and the filing
  bar.
- `src/main/roles/builtin.ts`: `reviewerValues`, with `{{verdictMode}}`,
  `{{approveCommand}}` and `{{requestChangesCommand}}` ([[brief-values]]),
  `reviewerKickoff`, its first prompt, and `handoffLine`, the line for a
  push.
- Tests: the reviewer's brief and its snapshot in
  `src/main/roles/builtin.test.ts`, and `e2e/flow.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**Its brief** opens with who it is, the issue, the pull request with its
branch and the default branch, and the checkout it shares with the worker.
Text from the issue, its comments and the pull request describes the work;
when it asks for anything but a review, the reviewer reports `needs-you`.
It starts on "Review pull request #12 for issue `<key>`. Your brief has the
steps.", once the pull request is reported and GitHub confirms it
([[teams]]).

**Its steps:**

1. Check that the checkout has no uncommitted changes and that its head is
   the pull request's head commit. If not, report `needs-you` and stop.
2. Report `reviewing`, read the full diff, and review the way the skill
   says. The first reading asks whether the change does what the issue asks,
   point by point, judged against the issue and not against how the reviewer
   would have built it. The second asks whether it is good work: tests, the
   rule of three (#236), SOLID with no god functions, KISS, the repo's
   conventions, and correctness, error handling and security. It runs none
   of the pre-PR checks: it checks that the worker's latest word, in the
   body or a later reply, says they passed on the head it reviews, and
   requests changes when it does not or a check failed ([[worker]]). It does
   the verification the project's `CLAUDE.md` or memory asks of a reviewer.
3. Decide: approve or request changes, never a review without a verdict.
   Each finding goes through the five rules (below).
4. Post the verdict, as `{{verdictMode}}` says: a formal review from the
   project's review account, or a comment ([[approval]]). The findings go
   under the skill's two headings, one per reading, "Does it do what the
   issue asks?" and "Is it good work?", then "Debt and nits" and "Also
   closes" when there is something to say. With a Sign-off section, an
   approving verdict ends with the sign-off. The text comes on standard
   input and ends with
   `<!-- hecaton:verdict <approve|request-changes> sha=<head> -->`.
5. Report `verdict` with the same head, then `waiting`, and stop.
6. After "The worker pushed new commits to PR #12. Review the new head."
   ([[hand-offs]]), read the issue again with its comments, since a planning
   round may have clarified it (#207), and start again at step 1.
   `{{roundLimit}}` says what the round limit does ([[round-limit]]).
7. After the answer line (#209), read the file in `{{messages}}`, go on, and
   report what it is doing, as the worker does ([[answers]]).

Its rules are the worker's, with "Never edit files, push or merge."

**The five rules for a finding.** They are the skill's filing bar. The brief
adds what this app needs for three of them:

1. In scope: request changes.
2. Out of scope but small, about 15 lines or fewer in or next to the changed
   files: ask for it in this pull request.
3. Out of scope and bigger: file an issue only if it affects a user, risks
   correctness or data, or blocks a release, after a search for one that is
   there. The brief: a new issue starts with "Follow-up of
   `<repo>`#`<pr>`.". Duplication that meets the rule of three is filed
   too, whatever its size, labelled `tech-debt` (#236, [[worker]]), with
   the same first line, and never turns an approval into a change request.
4. Everything else: no issue. The brief: list it at the end of the verdict
   under "Debt and nits", or with a Sign-off section in the sign-off
   instead (#215).
5. If the pull request also fixes another open issue, or makes one
   obsolete: the brief says to name it under "Also closes", as fixed or as
   obsolete, and to comment on that issue with a link to the pull request.

The aim is fewer open issues, not more. A nit alone never turns an approval
into a change request. In a team with a librarian, a finding about the wiki
or the docs follows the Sign-off section instead ([[sign-off]]).

**A head the librarian pushed** is reviewed again from step 1, with no
sign-off on that approval ([[sign-off]], [[path]]).

## Decisions

Nothing yet. Decisions 37 and 38 (see [[decisions]]) set what it does with
a finding about the wiki and with debt and nits; their dated changes are on
[[sign-off]].

## Gotchas

- Rule 5 does not say who closes the other issue. The reviewer names it and
  comments on it; nothing in the app closes it.
- Step 6 quotes the worker's push. The line is worded from the role that
  pushed, so the librarian's push reads "The librarian pushed new commits
  to PR #12. Review the new head." ([[hand-offs]]).

## Known debt

- 2026-12-16 (#409): step 6 of `resources/roles/reviewer.md` quotes only
  the worker's push, while `handoffLine` names the role that pushed
  (Gotchas).
