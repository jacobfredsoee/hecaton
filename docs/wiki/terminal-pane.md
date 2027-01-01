---
title: The terminal pane
summary: The middle of the window: the selected agent's terminal, a stopped agent's Restart or a failed agent's reason, the strip under a team agent's terminal with its questions and timeline, Shift+Enter, and a click on a link in a terminal. The side panes' widths and the strip's height are on pane-sizes.
updated: 2027-01-01
---

## What it does

The middle of the window shows the selected agent's terminal, taking most of
the window: the one selected last in this project, or the selected issue in
its place ([[issue-view]]). A stopped agent shows "Chat 1 is stopped. Its
conversation is kept." with **Restart**, the same name as in the agents
pane ([[agents-pane]]), so one action has one name. One that Claude Code
could not start shows "Chat 1 failed. Claude Code could not start it, and
it cannot be restarted." with "Claude Code: <reason>" under it when there is
a reason, and no Restart ([[chats-and-talks]], #574).

Under a team agent's terminal, a strip says where its team stands. The
side panes can be made wider or narrower by dragging their inner edge (#75),
the strip given a largest height by dragging its top edge (#522), and the
terminal takes what is left ([[pane-sizes]]). In every terminal,
Shift+Enter starts a new line (#147), and a click on a link a program
prints opens it in the system browser (#513). How a session's terminal is started is on
[[sessions]], how it keeps its output across a reload on
[[restart-and-reload]], how a hidden terminal is kept in the page and shown
again on [[hidden-terminals]], and how a link in it opens on
[[terminal-links]].

## Where the code is

- `src/renderer/src/terminals/TerminalPane.tsx`: `TerminalPane`, which puts
  the terminals and the strip in `.terminal-body`, the height they share,
  with its `stopped` and `failed` props for a selected agent that has no
  terminal, which `App.tsx` sets, and
  `DevTerminalOpener`, which opens a development terminal ([[glossary]]), its
  tab named by `programName` in `program-name.ts`: the program without its
  folder and its `.exe`. `TerminalView.tsx`: `TerminalView`, which fits a
  terminal to its pane. `registry.ts`: `createTerminalInstance`,
  `disposeTerminalInstance` and `holdTerminalFits`, `whenRendererRuns` and
  `syncScrollbar` for a terminal shown again ([[hidden-terminals]]), and
  `openLink` for a click on a link ([[terminal-links]]). `keys.ts`:
  `terminalKeyAction` and `NEW_LINE`.
- `src/renderer/src/agents/PairStrip.tsx`: `PairStrip`, with `StuckLine`,
  `OpenQuestion`, `QuestionList` and `MergeGates`.
- `src/main/pairs/describe.ts`: `describePair`, the strip's phase, round,
  questions and timeline, worded by `agentText` and `appText`.
- The strip's frame and handle, and the side panes' handles: see
  [[pane-sizes]].
- IPC: `terminal.write`, `terminal.resize`, `terminal.replay`, `pairs.merge`
  and `pairs.setAutoMerge`.
- Tests: `keys.test.ts`, `PairStrip.test.tsx` and `describe.test.ts`; end
  to end, `terminal.spec.ts`, `strip.spec.ts`, `shift-enter.spec.ts` and
  `questions.spec.ts`
  ([[end-to-end-terminal-helpers]]), and `scrollbar.spec.ts` for a terminal
  shown again ([[hidden-terminals]]).

## How it works

**The strip.** Under a team agent's terminal, not a chat's, and hidden while
an issue is shown. It is at most its chosen height ([[pane-sizes]]) and
scrolls as one. From the top:

1. Whether the team is stuck, and on which gate ([[stuck]]), and what else
   it needs you for, its attention ([[team-attention]]).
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

**Sizes.** The side panes' widths (#75) and the strip's height (#522) are
chosen with handles, and the terminal takes what is left: see
[[pane-sizes]].

**A terminal shown again (#188, #500).** A hidden terminal stays in the
page, and is fitted only once it is on screen again and xterm's renderer
runs, then its scrollbar is synced: see [[hidden-terminals]].

**A click on a link (#513).** A link a program prints as an OSC 8 link
([[glossary]]), such as the pull request link Claude Code prints, opens in
the system browser on a plain click, through the main process, as the
window's other links do. Only `http` and `https` links open, and no dialog
asks first: see [[terminal-links]].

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

- 2026-12-12 (#147): Shift+Enter sends ESC and a carriage return, and the
  choice is the pure `terminalKeyAction`. Ruled out: xterm's plain carriage
  return, with which Claude Code cannot tell Shift+Enter from Enter.

## Gotchas

- **On Windows a program runs in a console (ConPTY)**, which sits between it
  and xterm: it takes some escape sequences for itself and answers some
  queries before xterm sees them. What a test saw of it is on
  [[checks-on-windows]].

## Known debt

Nothing yet.
