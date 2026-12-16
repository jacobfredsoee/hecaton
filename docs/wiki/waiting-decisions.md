---
title: Decisions waiting for their page
summary: The dated decisions whose topic page the move into the wiki has not written yet, each under the page and the part that will write it.
updated: 2026-12-16
---

## What it does

A change to a numbered decision, and a decision made after the move into
this wiki began (#221), is dated under Decisions on its topic page
([[decisions]]). Some of those pages are not written yet: their part of
`docs/design.md` has not moved ([[moving-the-design]]). Until it does, the
entry waits here, under the page it belongs on and the issue of the part
that writes it.

## Where the code is

- `docs/design.md`: the map at its top names each page and the issue of the
  part that writes it. The section not moved yet still says what the app
  does; this page holds only the dated decisions and what was ruled out.

## How it works

The part that writes a page puts each entry listed for it under that page's
Decisions as it stands, and takes it off this list. A librarian that files a
decision for a page not written yet adds it here, under that page, and
writes what the app does into the design section it belongs to.

- For `agents-pane.md` (#275):
  - 2026-12-15 (#211): every team's block lists its agents in the order of
    the path, by step (`inPathOrder` in `src/main/sessions/agents.ts`), not
    only a led team's, so a planner brought in at the round limit is listed
    above the worker too. Ruled out: the order of the record, where an agent
    that joins later is listed last.
- For `notifications.md` (#275):
  - 2026-12-15 (#211): an item about a team as a whole opens its agent at
    build, found by step (`workSession` in
    `src/main/notifications/needs.ts`), since the first agent listed is now
    the taskmaster, or a planner brought in at the round limit. Pair agents
    in the window's view carry their `step` for this. Ruled out: the first
    agent listed, which would have opened the taskmaster's terminal.
- For `wiki.md` (#276):
  - 2026-12-15 (#290): a page points at code by file and by function, type
    or constant, never by line number. A line number goes stale with any
    change to the file, so almost every merge left a wiki line untrue. Ruled
    out: rewriting the line numbers already in the wiki in #290. The
    librarian takes them out as it touches each page.

## Decisions

Nothing yet. Why entries wait here is a decision of [[moving-the-design]].

## Gotchas

- A page can be named by two parts in the map, such as `requests.md` (#270,
  #271), or be written first by a part the map names for only a piece of
  it, as #268 wrote `taskmaster.md` with the taskmaster's session. The
  first part to write it takes its entries, as #268 took the taskmaster's.

## Known debt

Nothing yet.
