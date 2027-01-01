---
title: End-to-end terminal helpers
summary: How an end-to-end spec finds the shown terminal and reads it with `shownTerminal` and `terminalText`, types a line with `typeLine`, writes through the app with `writeToTerminal`, also to a hidden terminal, opens a development terminal on the fake tty with `openFakeTerminal`, reads a terminal's size from the fake tty or the fake `claude attach`, which prints at 80 x 24 before its terminal is fitted, makes the fake tty print escape sequences and reads its echo, clicks text in a terminal with `{ force: true }`, and types `window.hecaton` with `HecatonApi`.
updated: 2027-01-01
---

## What it does

The [[end-to-end-tests]] find the shown terminal, the one in the middle of
the window, read what it prints, type a line into it, write to a terminal's
program through the app, and open a development terminal on a fake program
([[glossary]]), all through five helpers the specs share
([[end-to-end-helpers]]). They change together with the terminal's markup
(`data-terminal-id`, xterm's `.xterm-rows`), how a terminal takes the
keyboard, the `terminal.write` request and the development opener, so each
is in one place (#363).

## Where the code is

- `e2e/pair-setup.ts`, next to `teamStrip`:
  - `shownTerminal(page)`: the shown terminal's element,
    `[data-terminal-id]:visible`.
  - `terminalText(page)`: what it prints, its `.xterm-rows`.
  - `typeLine(page, line)`: clicks the shown terminal, types the line and
    presses Enter.
  - `writeToTerminal(terminal, data)`: reads the terminal's id from its
    locator and sends `terminal.write` with it, typed with `HecatonApi`.
  - `openFakeTerminal(page, label)`: fills the development opener's Command
    field with the fake tty and clicks Open. `FAKE_TTY`, the program's
    path, is private to the file.
  - `DA1`, the device attributes query Claude Code sends when it starts, and
    `afterDa1Answer(line)`, what the fake `claude attach` reads for a line
    typed after the one answer to it.
- `test/fakes/fake-tty.cjs`: the fake tty. Run with a label, such as `A`, it
  prints `A:size=<cols>x<rows>` at start and on every resize, and
  `A:got=<line>` for every line it reads, with `\e` in the line printed as
  ESC and `\a` as BEL.
- `test/fakes/fake-terminal.cjs`: `readLines`, how both fakes read a
  terminal: by line on the Mac, key by key on Windows
  ([[checks-on-windows]]).
- `test/fakes/fake-claude.cjs`: the fake `claude attach`, in a team agent's
  terminal, prints `<session name>:size=<cols>x<rows>` the same way once a
  spec calls `scenario.attachReportsSize()` (#522, [[test-helpers]]). It is
  opt-in, so no other spec's output changes.
- `src/renderer/src/terminals/TerminalView.tsx`: `TerminalView`, the
  element with `data-terminal-id`. `TerminalPane.tsx`: `DevTerminalOpener`,
  the development opener ([[terminal-pane]]).
- `src/shared/ipc.ts`: `HecatonApi`, and `terminal.write` with its
  `{ id, data }`.

## How it works

- **The shown terminal.** Every terminal stays in the page while it is
  hidden ([[hidden-terminals]]), so `[data-terminal-id]` alone finds them all.
  `:visible` leaves out the hidden ones: `shownTerminal` is the one in the
  middle of the window, and has a count of 0 while an issue is shown in its
  place ([[issue-view]]). A spec asserts on its text with
  `terminalText(page)`, such as
  `toContainText('Attached to hecaton-')`.
- **Typing or writing.** `typeLine` goes through the keyboard, as you would:
  the click gives the shown terminal the keyboard. It reaches only the shown
  terminal. `writeToTerminal` goes through the app's `terminal.write`
  request, which the window sends for each key (`createTerminalInstance` in
  `src/renderer/src/terminals/registry.ts`), so it also reaches a hidden
  terminal, and sends `data` as it is: a line ends with `\r`, such as
  `'while-hidden\r'`. Enter alone, the trust prompt's default answer, is
  `typeLine(page, '')`.
- **A development terminal on the fake tty.** The app shows its development
  opener when it is not packaged, as in a test. `openFakeTerminal(page, 'A')`
  opens a terminal on `test/fakes/fake-tty.cjs A` with it, and a spec reads
  `A:size=` and `A:got=` from that terminal. `terminal`, `appearance`,
  `layout` and `scrollbar` open theirs this way. For the size of a team
  agent's terminal, under which the strip sits, `layout` reads `:size=` from
  the fake `claude attach` instead ([[pane-sizes]]).
- **Making the fake tty print what a real program would.** It prints back
  whatever line it reads, with `\e` as ESC and `\a` as BEL, so a spec writes
  escape sequences that way, as one line with `writeToTerminal`. Typed as
  they are, Windows' console takes some of them for itself (#582). The link
  test of `terminal.spec.ts` writes the switches that turn mouse reports on
  and two OSC 8 links this way ([[terminal-links]]). The pty also echoes the
  line as it is typed, with control characters drawn as `^[`, so the line shows
  twice: the printed one is the row with `A:got=`, such as
  `view.locator('.xterm-rows > div', { hasText: 'A:got=' })`. The echo also
  shows what the program was sent, such as a mouse report for a click,
  `^[[<0;`.
- **The answer to a query.** `early-output` and `reload` check that a query
  is answered once. Each has the fake `claude attach` print `DA1`, types a
  line, and expects `afterDa1Answer(line)`. On the Mac xterm answers; on
  Windows the console does, in a way of its own, and the query never reaches
  xterm (#582).
- **Typing `window.hecaton` in a spec.** The e2e files are checked with
  `tsconfig.node.json`, whose `lib` is `ES2023` alone
  ([[measuring-the-window]]). It includes `src/preload/index.d.ts`, which
  declares `Window.hecaton`, but with no DOM lib `Window` never reaches
  `globalThis`. So code that runs in the window through `evaluate` casts
  `globalThis as unknown as { hecaton: HecatonApi }`, with
  `import type { HecatonApi } from '../src/shared/ipc'`, as
  `writeToTerminal` does. A request is then checked against the contract.
  `e2e/app.spec.ts` keeps its loose `LooseWindow` on purpose: it sends
  requests the contract lacks.
- **What stays in specs.** A locator that picks a terminal by position means
  that terminal, not the shown one, and stays: `terminal(index)` in
  `terminal.spec.ts`, `.first()` in `layout` and `scrollbar`, and
  `appearance`'s `view`. `scrollbar.spec.ts` keeps its own `showChat`, which
  clicks a chat's row in the agents pane and returns `shownTerminal(page)`,
  and `showChatLate`, which does it while xterm cannot see the chat
  ([[hidden-terminals]]). `shift-enter.spec.ts` types by hand, since
  Shift+Enter between two typed parts is not a line. `project-selection`'s
  `say` calls `typeLine` and `terminalText`, and also waits for the fake
  chat's `heard:` answer.

## Decisions

- 2026-12-17 (#363): one name means one thing. `shownTerminal` is the
  terminal's element and `terminalText` its rows, and they, `typeLine`,
  `writeToTerminal` and `openFakeTerminal` are in `e2e/pair-setup.ts`, so a
  change to the markup, the keyboard, the request or the opener is one
  change. Every copy on `main` when the work began was folded in, the inline
  locators and typing in `needs`, `questions`, `recover`, `pairs`,
  `terminal` and `scrollbar` too, as the issue's comment settled. Ruled
  out: `visibleTerminal`, which was the rows in six specs and the element
  in three; and the fourteen local functions (`visibleTerminal` nine times,
  `typeLine` twice, `shownTerminal`, `shownText` and `openFakeTerminal`),
  about twenty inline copies, five writes and four openers this replaced.
- 2026-12-17 (#363): `writeToTerminal` takes the terminal's `Locator`, not a
  page, so a spec can write to a hidden terminal, and it is typed with
  `HecatonApi`, so a renamed or reshaped `terminal.write` fails at
  typecheck, not at run time. It throws when its locator has no
  `data-terminal-id`. Ruled out: a loose type of `window.hecaton` in each
  spec, which `tsc` cannot check.
- 2026-12-17 (#363): Enter alone is `typeLine(page, '')`. Ruled out: a click
  on `shownTerminal` and a press of Enter, a second way to answer a
  terminal.

## Gotchas

- **A hidden terminal is not `shownTerminal`.** To write to one, read its id
  while it is shown, with
  `shownTerminal(page).getAttribute('data-terminal-id')`, and give
  `writeToTerminal` ``page.locator(`[data-terminal-id="${id}"]`)``, as
  `e2e/issue-view.spec.ts` does while its issue is shown.
  `getAttribute` works on the hidden one, since it stays in the page.
- **What the fake `claude attach` prints at start reaches the terminal at
  80 x 24.** `attach` in `src/main/sessions/agents.ts` opens a team agent's
  terminal at that size, and the text `scenario.attachPrints` sets
  ([[test-helpers]]) is printed before the window fits the terminal to its
  pane. On the normal screen the lines that scroll off its top go to the
  scrollback. On the alternate screen they are lost, so text drawn there,
  as the README's picture does ([[screenshots]]), fits 80 x 24.
- **`typeLine` types into the shown terminal, not the one a spec holds.** In
  the first test of `terminal.spec.ts`, the terminal the spec checks,
  `terminal(0)`, is the shown one only because it is the one open. With
  several open, show the one you type into first, or write to it with
  `writeToTerminal`. A spec whose terminal is `shownTerminal(page)` itself,
  as `view` in the chat tests of `scrollbar.spec.ts` is with two chats
  open, types into that terminal whatever else is open.
- **A click on text in a terminal needs `{ force: true }`.** xterm's
  `.xterm-screen` lies over the rows it draws and takes every click, so
  Playwright's hit-target check never passes on a row's span, and a plain
  `click()` waits until it times out. A forced click lands where the text is
  drawn, on the screen element, as a person's click would, and that is where
  xterm's link layer listens. The link test of `terminal.spec.ts` clicks so
  (#513).

## Known debt

- 2026-12-21 (#516): the link test of `e2e/terminal.spec.ts` removes its
  dialog listener only when it passes. It is the spec's last test, so a
  failure leaves nothing behind that matters.
- 2026-12-17 (#425): `writeToTerminal` in `e2e/pair-setup.ts` ignores the
  `IpcResult` that `request` returns. A write the app refuses (`ok: false`,
  such as for an unknown id) passes, and the test fails later on an output
  assertion. The old copies did the same. Throwing on `!ok` would name the
  real cause.
- 2026-12-17 (#425): in `e2e/issue-view.spec.ts`, a `terminalId` of null
  would build `[data-terminal-id="null"]`, so `writeToTerminal` would wait out
  its timeout instead of failing at once. The spec asserts the id later
  anyway, so only the failure message is less clear.
- 2026-12-17 (#425): `e2e/keep-awake.spec.ts` keeps a loose type of
  `window.hecaton` for `keepAwake.get`, which `HecatonApi` could type as
  `writeToTerminal` does. One copy.
- 2026-12-17 (#425): `reportedSizes` is in both `e2e/layout.spec.ts` and
  `e2e/terminal.spec.ts`. Two copies are fine.
