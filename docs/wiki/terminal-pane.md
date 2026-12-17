---
title: The terminal pane
summary: The middle of the window: the selected agent's terminal or a stopped agent's Restart, the strip under a team agent's terminal with its questions and timeline, the side panes' widths and their handles, a hidden terminal kept in the page and shown again, and Shift+Enter.
updated: 2026-12-17
---

## What it does

The middle of the window shows the selected agent's terminal, taking most of
the window: the one selected last in this project, or the selected issue in
its place ([[issue-view]]). A stopped agent shows "Chat 1 is stopped. Its
conversation is kept." with **Restart**, the same name as in the agents
pane ([[agents-pane]]), so one action has one name.

Under a team agent's terminal, a strip says where its team stands. The
side panes can be made wider or narrower by dragging their inner edge (#75),
and the terminal takes what is left. In every terminal, Shift+Enter starts a
new line (#147). How a session's terminal is started is on [[sessions]], and
how it keeps its output across a reload on [[restart-and-reload]].

## Where the code is

- `src/renderer/src/terminals/TerminalPane.tsx`: `TerminalPane`, and
  `DevTerminalOpener`, which opens a development terminal ([[glossary]]).
  `TerminalView.tsx`: `TerminalView`, which fits a terminal once it is on
  screen. `registry.ts`: `createTerminalInstance`, `disposeTerminalInstance`,
  `syncScrollbar` and `holdTerminalFits`. `keys.ts`: `terminalKeyAction` and
  `NEW_LINE`.
- `src/renderer/src/agents/PairStrip.tsx`: `PairStrip`, with `StuckLine`,
  `OpenQuestion`, `QuestionList` and `MergeGates`.
- `src/main/pairs/describe.ts`: `describePair`, the strip's phase, round,
  questions and timeline, worded by `agentText` and `appText`.
- `src/shared/layout.ts`: `shownPaneWidths`, `maxPaneWidth`,
  `movePaneWidth`, `keyPaneWidths`, `resetPaneWidth`, `DEFAULT_PANE_WIDTHS`,
  `MIN_PANE_WIDTHS`, `TERMINAL_MIN_WIDTH` and `PANE_KEY_STEP`.
  `src/renderer/src/layout/`: `PaneHandle.tsx` and `usePaneWidths.ts`.
  `src/main/layout/store.ts`: `LayoutStore`, over `layout.json`
  ([[data-on-disk]]).
- IPC: `terminal.write`, `terminal.resize`, `terminal.replay`, `layout.get`,
  `layout.setPaneWidths`, `pairs.merge` and `pairs.setAutoMerge`.
- Tests: `keys.test.ts`, `src/shared/layout.test.ts`,
  `src/main/layout/store.test.ts`, `PairStrip.test.tsx` and
  `describe.test.ts`; end to end, `terminal.spec.ts`, `strip.spec.ts`,
  `layout.spec.ts`, `scrollbar.spec.ts`, `shift-enter.spec.ts` and
  `questions.spec.ts` ([[end-to-end-terminal-helpers]]).

## How it works

**The strip.** Under a team agent's terminal, not a chat's, and hidden while
an issue is shown. From the top:

1. Whether the team is stuck, and on which gate ([[stuck]]), and what else
   it needs you for.
2. Its open questions (below).
3. The issue number with the team's words ([[badges]]), the pull request,
   the round, "round 1 of 3", left out for a team with no review step,
   which has no rounds (#198), and the Auto-merge switch, or "No
   auto-merge: your click on Merge is the approval." in its place (#197,
   [[merging]]). Reports the app rejected are counted there too, "1 report
   was rejected (wrong token or not allowed)" ([[event-log]]).
4. The merge gates the project has on, with Merge ([[merge-gates]]). While
   the after step holds the merge, Merge is disabled with "Waiting for the
   librarian." next to it (#217). In a team led by a taskmaster it says
   "Waiting for the taskmaster." until the librarian is started, or the
   taskmaster's skip lets the merge go on (#219).
5. The Questions list (below).
6. The timeline: each line starts with the role, or "App" for the app's own.
   It shows each request of the taskmaster, the app's answer, and "Build step
   started" ([[requests]]).

**Planning and deciding.** During a planning round at the round limit
(#207) the strip says "planning" where it would say "round limit", and the
others' badges say "waiting for planner"; after `planned` the round is 1
again ([[round-limit]]). A led team (#211) says "deciding" until the app has
carried out the taskmaster's request about the before step, then "planning"
while a planner it brought in plans, and after that what any team says
([[led-teams]]). A planner the taskmaster brings in later on (#212) shows as
at the round limit, and below the limit the round number goes on after it.

**Questions (#213).** Where each question stands comes from `teamQuestions`
([[questions]]), and every text in it is drawn as text.

- An open question that needs you is an alert: "Worker asks: Include
  archived rows?", with the taskmaster's note under it, "Taskmaster:
  <note>", or why it came to you, "The taskmaster did not answer." or "The
  librarian did not answer." (#220) ([[question-wait]]).
- One with the taskmaster, or with a librarian it asked, is a plain line,
  "Worker asked the taskmaster: Include archived rows?", and needs nothing
  of you. One the taskmaster answered or sent to planning is in the list
  only.
- The **Questions** list, between the merge gates and the timeline, holds
  every question the team's agents asked, the newest first, also once
  closed: the time, who asked, the question, where it stands ("with the
  taskmaster", "with a librarian", "answered", "sent to planning", "passed
  to you", "with you" or "closed"), and under it what a librarian found,
  "Librarian: <answer>", then the answer or the taskmaster's note, each in
  full. A closed question keeps "answered", "sent to planning" or "passed to
  you"; only the others say "closed".
- The timeline shows a question asked of a librarian (#220) as "Taskmaster
  asked a librarian a question", the app's answer as "Done: asked
  librarian-q1 the question in 001-taskmaster-1-to-librarian-q1.md.", then
  "Librarian answered taskmaster-1", "Answer delivered to taskmaster-1" and
  "Stopped librarian-q1" ([[asking-a-librarian]]).

**A team that clarifies its issue (#206)** has its question, where it stands
("planning", "planned" from the planner's `planned` until the app marks it
done, "needs you", "done") and its timeline: no pull request, round, gates,
Merge or auto-merge ([[teams]]).

**Pane widths (#75).** Each side pane has a minimum width, the agents 180 px
and the issues 220 px, and the terminal keeps at least 320 px. The defaults,
240 px and 320 px, fit next to it at the window's smallest width.

- When the window is too narrow for the chosen widths, both side panes give
  up width in proportion to how far each is above its minimum, for as long
  as that lasts, and the chosen widths come back when there is room. The
  pure `shownPaneWidths` decides: the chosen widths and the width of the
  panes' area in, the shown widths out.
- A drag chooses what you see: the dragged pane follows the pointer, within
  its limits, and the other keeps the width it is shown at. Only in a window
  too narrow for the chosen widths does that differ from its chosen width.
- Double-clicking a handle sets that pane back to its default width. The
  other pane keeps its width.
- The handles are separators that take keyboard focus. The arrow keys move
  them 16 px at a time, 64 px with Shift; Home and End give the pane its
  smallest and its largest width.
- The widths are one layout for the whole app, not one per project, kept by
  the main process in `layout.json`, not in the window's storage.
- The terminal refits when a pane's width changes, as it does when the
  window is resized, but not on every pointer move: it waits until the drag
  ends, or the key is released, so the program in it gets one resize per
  drag.

**A terminal shown again (#188).** A hidden terminal stays in the page:
`TerminalPane` draws a `TerminalView`, with its id as `data-terminal-id`,
for every terminal it has, and all but the shown one are `hidden`. It keeps
its output, and its scrollbar works again when it is shown.

- A hidden terminal is not fitted. It fits its pane once xterm sees it on
  screen again, not before: xterm draws nothing while a terminal is off
  screen, and takes a size it gets meanwhile only later.
- Then its scrollbar is brought up to date, the thumb on the lines the view
  shows. The view stays where it was, or still follows its output.
- This also covers a new xterm sized while hidden, as the window makes for a
  project's terminals when the project is selected again: switching projects
  lets the other project's xterms go, and coming back gives each a new one,
  filled from the main process's replay ([[restart-and-reload]]).
- The scrollbar matters only outside the alternate screen, such as in a
  development terminal. `claude attach` draws on the alternate screen, with
  no scrollback, and takes the mouse wheel ([[claude-code-terminal]]), so a
  session's terminal has no scrollbar.

**Shift+Enter starts a new line (#147).** In every terminal of the app,
Shift+Enter starts a new line in Claude Code's prompt, as in a shell such as
fish, and Enter sends the message. xterm sends a plain carriage return for
both, so the terminal sends ESC and a carriage return (`\x1b\r`) for
Shift+Enter instead, what Option+Enter sends where Option is Meta. Claude
Code reads that as a new line ([[claude-code-terminal]]), and so do fish and
zsh.

- Only Shift+Enter with no other key held changes, and not while an input
  method is composing text. Enter, Ctrl+Enter, Option+Enter, Cmd+Enter and
  every other key send what xterm sends.
- It is your keystroke, sent as you type it. The rule that the app types into
  a session only when it is idle is about text the app writes itself
  ([[typing-into-sessions]]), so it does not apply.
- The pure `terminalKeyAction` decides, from the key event: the keydown
  sends the new line, and xterm sends nothing for that key, so no carriage
  return follows on the keypress.

## Decisions

- 2026-12-12 (#75): the pane widths are one layout for the whole app, kept
  by the main process, and a drag refits the terminal once, when it ends.
  Ruled out: a layout per project, the window's own storage, and a refit
  on every pointer move, which would flood the session with resizes.
- 2026-12-12 (#147): Shift+Enter sends ESC and a carriage return, and the
  choice is the pure `terminalKeyAction`. Ruled out: xterm's plain carriage
  return, with which Claude Code cannot tell Shift+Enter from Enter.

## Gotchas

- xterm 6.0.0 does not update its scrollbar after a hidden terminal is
  resized: the thumb kept the old height and sat at the top, and dragging it
  did not scroll. It has no public way to do it, so `syncScrollbar` reaches
  into xterm's private viewport, and does nothing if that changes. Then
  `e2e/scrollbar.spec.ts` would fail. `package.json` asks for `^6.0.0`, so
  only the lock file keeps a newer 6.x out.
- The chat in `scrollbar.spec.ts` runs the fake `claude`, whose `attach`
  prints plain lines and never switches screens, so it has a scrollbar that
  a real session's terminal does not ([[end-to-end-tests]]).
- The side panes' minimums win over the terminal's: `shownPaneWidths` never
  shows a side pane below its minimum, even if the terminal then gets less
  than 320 px. The window's minimum width of 900 px keeps that from
  happening.
- While a handle is held, no terminal refits, not even on a resize of the
  window.

## Known debt

Nothing yet.
