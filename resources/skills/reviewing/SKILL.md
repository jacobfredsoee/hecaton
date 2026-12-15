---
name: reviewing
description: Reviews a pull request in two readings kept apart, whether it does what its issue asks and whether it is good work, and decides what each finding becomes with a filing bar that keeps open issues few. Use when you review a pull request, or any change made for an issue.
---

# Reviewing a pull request

A review asks two questions, one after the other:

1. Does the change do what the issue asks?
2. Is it good work?

They are two readings of the same change, and you keep them apart. Then the
filing bar decides what each finding becomes, and the review ends in a
decision: approve or request changes.

## Before the diff

1. Read the issue with all of its comments. Comments often narrow, widen or
   settle what the issue asks for, and the latest word counts.
2. Find its "Done when" list, or whatever the issue uses to say when it is
   done. That list is what the first reading checks.
3. Read the project's rules: its `CLAUDE.md` and any contributing notes, and
   what your memory holds for this project.

Only then read the diff, all of it.

## First reading: does it do what the issue asks?

Go through what the issue asks for, point by point. For each point, find where
the change does it: the file and line, or the test that shows it. Note:

- **What is missing:** a point the change does not do, or does only in part.
- **What was done differently** from what the issue asks.
- **What the change does that the issue did not ask for.**

Judge against the issue, not against how you would have built it. Another way
to do what the issue asks is not a finding. When the issue is unclear and the
change picked one meaning, say which one it picked and whether that is fair.

## Second reading: is it good work?

- **Tests.** One for each behaviour the change adds or alters, and each would
  fail without the change. A bug fix has a test that failed before the fix.
- **The rule of three.** Search the project for copies of what the change
  writes: the same logic for the same reason, so that the copies would change
  together. Code that only looks alike, but would change for different
  reasons, is not a copy. Two copies are fine: note the second under rule 4.
  A third, whether the change adds it or you find it next to the change, goes
  under rule 3.
- **SOLID.** Each part has one job, and goes through the project's own
  interfaces, not around them. No god functions: copies that only a helper
  with flags, modes or a branch per caller could share are not the same
  logic. They stay apart, and you say so under rule 4.
- **KISS.** Nothing is built for a need the issue does not have: no option
  nobody asked for, no layer for a second case that does not exist.
- **The repo's conventions.** Its `CLAUDE.md`, and the names, structure and
  patterns of the code around the change.
- **Correctness, error handling and security.** Edge cases, failures that are
  swallowed or hidden, and input that is trusted when it should not be.

## Keep them apart

Finish the first reading before you start the second. A well-made change can
still miss a point of the issue, and a change that does all the issue asks can
still be poor work. Mixing the two lets one hide the other.

Write the findings as two lists under two headings, one per reading, and start
each with a one-line answer:

```markdown
## Does it do what the issue asks?

No: one of the three points is missing.

- `src/export.ts:40`: the issue asks for CSV and JSON, and only CSV is
  written. A JSON writer with its test would settle it.

## Is it good work?

Yes.
```

A change can pass one reading and fail the other, and the review says which.

## The filing bar

For each finding, decide what it becomes:

1. In scope: request changes.
2. Out of scope but small, about 15 lines or fewer in or next to the changed
   files: ask for it in this pull request.
3. Out of scope and bigger: file an issue only if it affects a user, risks
   correctness or data, or blocks a release. Search for an existing issue
   first, and mark a new one as a follow-up of this pull request. Duplication
   that meets the rule of three is also filed, whatever its size, labelled
   `tech-debt`. It never turns an approval into a change request.
4. Everything else: no issue. It goes into the sign-off as debt and nits.
5. If the pull request also fixes another open issue, or makes one obsolete,
   say so, so that issue is closed too.

The aim is fewer open issues, not more.

How to apply them:

- **In scope** is what the issue asks for, and anything the change itself
  breaks or leaves worse.
- **A nit** is taste or polish: it does not make the change wrong, incomplete
  or harder to keep. A nit is never filed and never requested. It goes under
  rule 4, in scope or not.
- **An existing issue** found under rule 3 is named in the review, under the
  finding, in place of a new one.
- **A `tech-debt` issue** of rule 3 is filed even when the change adds the
  third copy, and the pull request does not do the sharing itself. Create the
  label if the repo has none. If an open issue already covers the copies, add
  the new one to it instead. The issue lists every copy as `path:line`, what
  they share, the one piece that would replace them (a small function or
  module with one job, or a natural extension of a helper the project has)
  and where it would live, and why that leaves less code to read.
- **The sign-off** of rule 4 is where the project keeps what a finished change
  leaves behind. If the project has none, it is the end of your review, under a
  heading of its own.
- **Rule 5:** name the other issue, and say whether the change fixes it or makes
  it obsolete.

## How to write a finding

Every finding has three parts:

- **Where:** `path:line`.
- **What is wrong**, in a sentence or two.
- **What would settle it:** the change, the test or the answer after which you
  would drop it.

"This looks off" is not a finding. A finding with no way to settle it is not
one either.

Every review ends in approve or request changes. Request changes when a
finding falls under rule 1 or rule 2. Otherwise approve, with whatever rules 3
to 5 found written down. A nit alone never turns an approval into a change
request.
