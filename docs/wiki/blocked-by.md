---
title: Blocked by
summary: How a "Blocked by" line in an issue body names its blockers, how each blocker shows and when it counts as open, and how Start when unblocked queues an issue behind them.
updated: 2026-12-15
---

## What it does

An issue says what it waits for with a line in its body that starts with
`Blocked by`, such as `Blocked by #12, owner/repo#7`. The app reads those
lines to work out the issue's blockers: it puts an issue with an open blocker
in the Blocked group of the [[issue-list]], shows each blocker with its
state, keeps the Blockers gate closed until every blocker is closed
([[merge-gates]]), and lets **Start when unblocked** queue a whole chain of
issues in one go. A blocker locks the merge, and the start with a "Start
anyway" override (decision 5, see [[decisions]]). A worker that needs a change
in another repo adds such a line to its own issue (decision 4).

## Where the code is

- `src/main/forge/blocked-by.ts`: `parseBlockers(body, owner, repo)`, pure,
  gives the blockers as issue keys.
- `src/main/forge/issue-list.ts`: `groupIssues` works out each blocker's state;
  `externalBlockers` names the blockers to look up one by one, and
  `IssueListService` looks them up.
- `src/main/pairs/decide.ts`: `workedOn`, which issues a pair works on;
  `whenUnblockedRefusal`, why Start when unblocked cannot be used;
  `waitingFate`, what becomes of a pair waiting for its blockers.
- `src/main/pairs/service.ts`: `PairService.whenUnblockedRefusal`, which
  `src/main/index.ts` gives the issue list for each Blocked row.
- `src/shared/pairs.ts`: `startsAfter` and `waitsForText`, the texts.
- `src/renderer/src/issues/IssueParts.tsx`: `IssueBlockers` draws the blocker
  lines; `StartAction` and `WhenUnblockedNote` the buttons and why one is
  disabled.
- IPC: `pairs.start`, with `whenUnblocked`.
- Tests: `src/main/forge/blocked-by.test.ts`, the blocker tests of
  `issue-list.test.ts`, `src/main/pairs/decide.test.ts`, and
  `e2e/blocked.spec.ts` and `e2e/unblocked.spec.ts`.

## How it works

**A "Blocked by" line** starts with `Blocked by` in any letter case, after
spaces, an optional list marker (`-`, `*`, `+`, `1.` or `1)`) and optional
bold (`**` or `__`). Every `#12` or `owner/repo#12` on the rest of the line is
a blocker, in order and without repeats, so commas, "and" or anything else
may separate them. A plain `#12` means the issue's own repo. "Blocked by" in
the middle of a sentence, or followed by a letter or digit, is not read, and
neither is a line inside a fenced code block. The `blocked` label is not read:
the app works the state out from the issues themselves.

**Open or closed.** A blocker is open until its issue is closed.

- A blocker in one of the project's repos whose open-issue list is complete
  is open when it is in that list. A list is complete when its last fetch
  worked and returned fewer than 500 issues.
- Any other blocker, in a repo outside the project or in a project repo whose
  list is not complete, is looked up on its own on every refresh, 4 at a
  time. One not looked up yet counts as open, and one that cannot be read
  counts as open and says so.

**How a blocker shows.** Each blocker is its own line, "Blocked by #12" and its
state word, in every group and in the issue view. A blocker in another repo
is named in full, `owner/name#7`. On a closed blocker's line, "Blocked by #12"
is struck through and the green state word "closed" is not (#104), so the open
ones stand out and a screen reader still hears the state. The number stays a
link. Open blockers, and those that cannot be read ("unreadable, counted as
open"), are not struck through.

**Start anyway** starts a blocked issue at once, after asking: "Start #113
anyway? It is blocked by owner/name#111, which is still open. It cannot be
merged until it closes."

**Start when unblocked (#117)** queues a blocked issue to wait for its
blockers, so a whole chain can be lined up in one go: #111, then #113
(blocked by #111 and #103), then #114 (blocked by #113).

- It can be used when a pair works on every open blocker of the issue: one
  that is starting, running, queued, or itself waiting for its blockers, so a
  chain is queued link by link. A pair that merged also counts until the
  issue list has been read in full five minutes after its merge, since GitHub
  closes the issue a little after the merge ([[merging]]). A team that
  clarifies an issue never counts: it closes nothing. A closed blocker does
  not count, as for the group.
- Otherwise the button is disabled, and the row says which open blockers no
  pair works on: "Start when unblocked: #103 is not running or queued." So you
  see what to start or queue first.
- The result says what happens: "#113 starts after #111 and #103 are closed."
  An issue already queued or waiting is refused: "#113 is already queued."
- While it waits, the issue is under Queued with "waits for #111, #103", its
  open blockers. Once none is open it moves on to the line. What happens while
  it waits, and after, is in design section 11, "The queue".

## Decisions

Nothing yet.

## Gotchas

- In a project repo whose list is complete, a `Blocked by #N` where #N is a
  pull request, or does not exist, counts as closed: only open issues are in
  the list.
- Issue keys are case-sensitive. `Owner/Repo#1` is not the project's
  `owner/repo#1`, so it is looked up as a blocker outside the project.
- An issue that names itself as a blocker can never be started when
  unblocked.
- The Start anyway question names every blocker in full, `owner/name#12`,
  unlike the blocker lines.

## Known debt

Nothing yet.
