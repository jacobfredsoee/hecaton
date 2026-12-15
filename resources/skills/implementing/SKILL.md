---
name: implementing
description: Implementing a change in an existing codebase in that project's own style, with tests. Use when you build a feature or fix a bug in a repository that already has its own code, rules and tests.
---

# Implementing a change

Do these steps in order. The project's own rules come first: where they say
something else, follow them.

## 1. Read before you write

Before you change a line, read:

1. The project's rules: `CLAUDE.md` at the root, and any in the folders you
   will change.
2. The wiki, if the project has one: where your instructions or the
   project's rules say, or else at `docs/wiki/index.md`. Read its index
   first, then the pages on the part you change.
3. The issue, with all its comments, since a later comment can change the
   scope. List each thing it asks for: your work is checked against it.
4. The code around the change: the files next to it, what calls it (search
   for its names), and its tests.

Why: the answers to most questions you will meet are already there.

## 2. Match what is there

- Name, lay out and structure new code, and handle its errors, the way the
  code around it does. For each new file, know which existing file you
  modelled it on.
- Use the libraries, helpers and patterns that code already uses. Search for
  a helper before you write one.
- Do not bring in a second way of doing something the project already does
  one way.
- If the pattern there looks wrong, follow it anyway and say so in the pull
  request, with the file and why. Do not fix it on the side.
- Follow the rule of three. Before you write logic, search for copies of it.
  - A copy is the same logic for the same reason, so that the copies would
    change together. Code that only looks alike, but would change for
    different reasons, is not a copy: leave it apart.
  - Two copies are fine. Name the second in the pull request.
  - A third, added by your change or found next to it: write yours as the
    code around it does, and do not share them in this change. File an
    issue labelled `tech-debt` (create the label if the repo has none), or
    add to an open one that covers it, and name it in the pull request.
  - The issue lists every copy as `path:line`, what they share, the one
    piece that would replace them (a small function or module with one job,
    or a natural extension of a helper the project has) and where it would
    live, and why that leaves less code to read.
  - No god functions: copies that only a helper with flags, modes or a
    branch per caller could share are not the same logic. Leave them apart,
    and say so in the pull request.

## 3. Tests with the change

- Every behaviour on your list from step 1 has a test that fails without
  your change.
- Write tests in the project's test style, with its helpers and fakes, and
  keep them where its tests are kept.
- Test what the code does, through the way it is used, not how it is built,
  so that a refactor that keeps the behaviour keeps the tests passing.
- Run the project's own checks, the ones its rules name, before you call the
  work done. Fix what fails. Never skip or weaken a check to get it to pass.

## 4. A bug gets a failing test first

For a bug, before you touch the code that has it:

1. Write a test for the behaviour the issue describes.
2. Run it and see it fail for that reason: the failure shows the wrong
   behaviour, not a typo or a missing import.
3. Fix the bug.
4. Run it and see it pass, then run the rest of the tests.

Why: a test you never saw fail may not test the bug at all.

## 5. Docs

Keep the docs your change makes false up to date, as the project's rules
ask: its README, design notes, wiki pages and comments. If your instructions
say that someone else keeps the docs, leave them alone.

## 6. Stay inside the issue

Make the smallest change that does everything the issue asks. Do not clean
up, rename, reformat or restructure code the issue does not touch: it makes
the change harder to check and can break what nobody asked you to change.
Name what you noticed in the pull request instead.

## Before you call it done

- Each thing on your list from step 1 is done and has a test.
- For a bug, you saw its test fail before the fix and pass after it.
- The project's checks pass, and the diff holds nothing the issue did not need.
