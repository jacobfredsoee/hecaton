---
title: Restart and reload
summary: What the app keeps when it restarts, why quitting waits for the terminals on Windows, how a terminal still shows its output after a reload of the window, and which of the window's subscriptions get the events held while its page loads.
updated: 2027-01-01
---

## What it does

**After a restart** nothing is lost. Quitting the app stops no session: it
ends only the terminals attached to them. When it starts again, the app loads
the projects and team records ([[data-on-disk]]), lists the sessions, reads
each team's event log from the start, and the reconciler goes on where it
stopped: a hand-off that has a `handoff-delivered` event is not delivered
again. The terminals attach again when an agent's project is selected.

**After a reload of the window** (View > Reload) the window's xterms are gone,
but the terminals and their programs are not, and a program is not told to
draw again. So the main process keeps each terminal's latest output, and a
new xterm draws it first (#118). A program that printed once and never draws
again still shows what it printed.

## Where the code is

- `src/main/ipc/index.ts`: `sendEventsOnceLoaded` holds the events for the
  window while its page loads, and before the window exists (#92), and
  sends them on `did-stop-loading`.
- `src/main/sessions/terminals.ts`: `TerminalManager`, the open terminals.
  `replay(id)` gives a new xterm the latest output with its size;
  `pageLoading()` marks a reload.
  `closeAll()` ends them all at a quit, and `busy` says whether one is open
  or opening.
- `src/main/index.ts`: the `will-quit` listener and `QUIT_WAIT_MS`.
  `src/main/platform/pty.ts`: `quitWaitsForTerminals`.
- `src/main/sessions/history.ts`: `OutputHistory`, the output kept per
  terminal, `KEEP_CHARS` and `LASTING_MODES`. Pure.
- `src/main/sessions/agents.ts`: attaches a terminal to each session of the
  selected project.
- `src/renderer/src/terminals/registry.ts`: makes each xterm, asks for its
  replay, and sends its size.
- `src/renderer/src/terminals/writer.ts`: `OutputWriter` writes the replay
  and the live output into an xterm, nothing twice (#118, #127). Pure.
- `src/renderer/src/terminals/early.ts`: `EarlyOutput`, output for a terminal
  that has no xterm yet, and `MAX_ENDED`. Pure.
- Tests: `e2e/recover.spec.ts`, `e2e/reload.spec.ts`,
  `e2e/early-output.spec.ts`, and the unit tests beside each file above.

## How it works

**Quitting (#582).** At `will-quit` the app kills its attach terminals with
`closeAll` and opens no more. On the Mac it then exits at once, since a kill is
a signal. On Windows it holds the quit until every terminal's program has
ended, one still opening included, at most 5 s (`QUIT_WAIT_MS`), and then calls
`app.exit()`. There node-pty keeps a `kill` for later while the console is
starting, and the process cannot end while a program in one runs, so an app
that quit just after it opened a terminal never went away. With no terminal
open there is no wait. Everything else that stops at `will-quit`, such as keep
awake, stops at once, before the wait. An exit of a terminal during a quit is
not passed on, since an answer to it could start a session.

**Output before the window is ready.** A terminal attached at start can print
before the window has loaded. The main process holds its events until the
page has loaded, then sends them in order, so the first output is kept (#92).
The window keeps each terminal's output until it has made that terminal's
xterm, then writes it there. A terminal whose command ended meanwhile keeps
its output too, followed by its exit line, for the 20 most recently ended
terminals that have no xterm yet (#97).

The held events reach only what has subscribed by `did-stop-loading`, when
the page's scripts have run. A subscription made at module level, as the
page's scripts run, is sure to have: `terminals/registry.ts`'s, and
`projects/openFailures.ts`'s for a folder that opened nothing
([[hecaton-command]], #303). A React effect may subscribe later and miss
them. A view the window follows with `useMainView` does not lose anything,
since it also asks for the view with a request ([[architecture]]). A one-off
event that a component shows, such as `projects.openFailed`, needs a
module-level subscription that keeps it until the component subscribes.

**The replay (#118).** Each terminal keeps at least the last half a MiB of
characters it printed. What is kept starts at a line or an escape sequence,
never inside one. Before it go the modes the program set in output no longer
kept, such as bracketed paste, the alternate screen and mouse reports, so
keys and pastes still reach the program as it expects. A new xterm asks for
the replay and writes it first.

- Each `terminal.data` event carries its offset: where its output starts in
  everything the terminal printed. So output that is in the replay and also
  comes as an event, such as output held while the page loaded, is written
  once.
- A terminal that is not on screen takes the size its program was last
  given, so the replay draws as the program drew it.

**Answers are not sent twice (#127).** A program asks its terminal questions,
such as Claude Code's device attributes query when it starts, and xterm
answers each one it writes. So the replay also says how far the output
already went into an xterm: from the replay a page's xterm asked for, until
that page starts loading again. A new xterm drops its answers to what it
writes up to there, since the old one answered that, and a stale answer can
read as a key. What no xterm had yet is answered: a terminal attached before
the window first loads gets its answers from the first xterm, and so does
output held while a reloaded page loads.

## Decisions

- 2027-01-01 (#582): on Windows the quit waits for the terminals, at most 5 s.
  In a small app that quit while a terminal was starting, 2 of 6 quits hung
  without the wait and 0 of 6 with it. The Mac quits as before. Left alone:
  Electron's own slow shutdown on an overloaded PC, which happens with no
  terminal too ([[checks-on-windows]]).

## Gotchas

- A reload keeps no development terminal tab: those live in the window only.
- A terminal's size is not changed by a reload, which is why a program is
  not told to draw again, and why the replay is needed.

## Known debt

- 2027-01-01 (#587): the wiring of the wait at quit, in `will-quit` in
  `src/main/index.ts`, has no test of its own. `terminals.test.ts` covers the
  waiting in `closeAll`.
