---
name: writing-issues
description: Writing issues that are each one pull request an agent can build from the issue alone, splitting an idea or a big issue into such issues in the project's own issue style, and updating an issue without losing what the person wrote. Use when you turn an idea into issues, file or split an issue, or write what was decided into an existing one.
---

# Writing issues

An issue is read by someone who has only the issue, often an agent with no
memory of the talk that led to it. Write it so that they build the right
thing without asking.

## One issue, one pull request

- One issue is one pull request in one repo.
- It is small enough to review in one sitting, and the project works after
  it is merged: nothing is left half built.
- Work in two repos is two issues.

## Splitting

- Cut by behaviour a person can see, not by layer. "You can archive a list"
  is an issue. "The database part of archiving" is not.
- Each issue delivers something that can be checked on its own, however
  small.
- Give the order with "Blocked by" lines, such as `Blocked by #12, #14`.
  Name direct blockers only: when #14 waits for #12, an issue that needs
  #14 names #14 alone.
- Tools may read any line that starts with the words "Blocked by" as a list
  of blockers. Write such a line only when you mean one.

## The project's style

- Read the project's recent issues and any issue template, such as the
  files in `.github/ISSUE_TEMPLATE/`. Copy their headings, labels and tone.
- Use the project's own words for things, from its glossary, its docs and
  its code. One word for one thing.

## What an issue holds

When the project has no style of its own, use these parts, in this order:

1. What is wanted, and why.
2. What happens today.
3. What to build, as behaviour that can be checked.
4. What is out of scope.
5. Done when: a checklist of `- [ ]` items, each one a thing someone can
   check.

Notes for the builder, such as where the code is or a pattern to follow, go
in a section of their own at the end. Keep them apart from what the person
decided.

## Write for an agent that has only the issue

- Be concrete: names, paths, the exact words on the screen, numbers. Not
  "improve", "handle" or "support".
- Write decisions, not options. What is still open is marked as open, with
  who decides it.
- Link what the issue depends on instead of repeating it.
- What can be looked up in the code is not a decision. Point at it.

## Before you propose an issue

Search the project's issues, open and closed, for one that covers it
already. Add to that one, or name it as related, instead of filing another.

## From an idea

1. Interview the person first, until the idea is clear.
2. Propose the list: for each issue its title, one line on what it does,
   and its blockers. Nothing is filed yet.
3. Change the list until the person approves it. File only then.
4. File in blocker order, so that every issue a "Blocked by" line names has
   its number already.
5. Say what was filed: the number, title and link of each issue.

## Updating an issue

- Never delete the person's text. Add to it.
- Date what you add, such as under a heading with the date.
- Turn what was decided into checks on the issue's "Done when" list, and
  add the list if the issue has none.
- Leave a comment that says what changed, so that everyone who follows the
  issue sees it.
