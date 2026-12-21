---
title: Claude Code in a terminal
summary: What was checked by hand about Claude Code in the app's terminals: the screen, typing, resizing, scrolling, the alternate screen of `claude attach`, its OSC 8 links and a click on one, Shift+Enter, `/theme` and the colour queries.
updated: 2026-12-21
---

## What it does

The app shows every session in a real terminal (decision 9, see
[[decisions]]): xterm.js 6 in the window, fed by node-pty in the main process,
running `claude attach <id>` for a background session, or the interactive
`claude` when it asks you to trust a folder. This page holds what was checked
by hand about Claude Code in those terminals. The terminals' light theme,
and what to do about Claude Code's own colours in light mode, are on
[[colours-and-themes]]. How the terminal pane works, and what the app does
about Shift+Enter, is on [[terminal-pane]], and how a click on a link opens
on [[terminal-links]].

The sessions themselves are on [[claude-code-sessions]]. The other hand checks
are listed there.

## Where the code is

- `src/renderer/src/terminals/`: the terminals in the window. `keys.ts` says
  what a key sends where it differs from xterm: `terminalKeyAction`, and
  `NEW_LINE`, ESC and a carriage return, for Shift+Enter. `registry.ts` keeps
  the terminals and applies it, and opens a link with `openLink`.
- `src/renderer/src/theme/terminal.ts`: the terminals' colours,
  `DARK_TERMINAL_THEME` and `LIGHT_TERMINAL_THEME`. Their background and text
  are the window's own.
- `src/main/platform/pty.ts`: runs a program in a pseudo-terminal with
  node-pty.
- `src/main/sessions/agents.ts`: `typeWhenIdle`, the one place the app types
  into a session. Its check is on [[claude-code-permissions]].

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The checks ran on macOS.

**The screen and typing**, with the interactive `claude` in the app's terminal
pane (xterm.js 6, node-pty):

- The screen draws correctly, with 16-colour, 256-colour and truecolour text.
  (2.1.332, 2026-12-11, #5)
- Typing, Enter, arrow keys and slash commands work. A multi-line prompt works
  with a backslash before Enter. (2.1.332, 2026-12-11, #5)
- Resizing the window reflows the screen correctly. (2.1.332, 2026-12-11, #5)
- The mouse wheel scrolls back through earlier output. (2.1.332, 2026-12-11, #5)

**The screen of `claude attach`**, which is how the app shows every session,
with a `hecaton-probe-` session attached in a pseudo-terminal of 120 x 40, then
stopped and removed:

- `claude attach <id>` switches to the alternate screen (`ESC [?1049h`), turns
  on mouse reports (`?1000h`, `?1002h`, `?1003h` and `?1006h`) and turns on
  bracketed paste (`?2004h`). (2.1.345, 2026-12-16, #327)
- A session's terminal shows Claude Code's own full-screen view. The
  alternate screen has no scrollback, so xterm draws no scrollbar, and the
  mouse wheel goes to Claude Code, which scrolls its own view. (2.1.345,
  2026-12-16, #327)

So the terminal pane's scrollbar only matters for output outside the alternate
screen ([[hidden-terminals]]).

**Links in `claude attach`**, with a `hecaton-probe-links` session attached in
a pseudo-terminal of 160 x 40 with `TERM=xterm-256color`, with and without
`TERM_PROGRAM=iTerm.app`, and a `hecaton-probe-513` session attached in a
development terminal of the app run from the source folder with its own
`--user-data-dir` and `shell.openExternal` stubbed. Each was then stopped and
removed.

- Claude Code prints every link in a reply as an OSC 8 link ([[glossary]]),
  a Markdown link and a bare URL alike: `ESC ]8;id=…;<url> BEL`, then the
  link's text, then `ESC ]8;; BEL`. The URLs in the echoed prompt are not
  links. (2.1.352, 2026-12-21, #513)
- A click on such a link in the app's terminal opens it once
  ([[terminal-links]]), and also reaches Claude Code as a mouse report, since
  mouse reports are on. Claude Code does nothing with it: a link to a
  throwaway server on 127.0.0.1 got no request in the 10 seconds after the
  click, so Claude Code did not open it a second time, by `open` or any other
  way, and its screen did not change. (2.1.352, 2026-12-21, #513)

**Typing into a background session**

- Text written to the terminal of `claude attach <id>`, followed by a carriage
  return, is received as a prompt and answered. (2.1.332, 2026-12-11, #1)
- There is no command for sending text to a session from outside. Typing into
  its terminal is the only way, and the session sees that as the user typing.
  (2.1.332, 2026-12-11, #1)

**Shift+Enter**, with a `hecaton-probe-147` session started with no prompt and
attached in a development terminal of the app run from the source folder:

- Shift+Enter, which the app's terminals send as ESC and a carriage return
  (`\x1b\r`), starts a new line in the prompt. A line, Shift+Enter, a second
  line and Enter showed both lines in the prompt before Enter, and arrived as
  one message with two lines: the transcript held one user message with a line
  break between them, and the session answered it once. (2.1.332, 2026-12-12,
  #147)
- In one of Claude Code's own menus, `/model`, Shift+Enter does nothing: the
  menu ("Enter to save · Esc to cancel") stays open on the same choice, and
  nothing is saved. Escape then closes it as usual, with "Kept model as Opus
  5.5". (2.1.332, 2026-12-12, #147)

**Colours and `/theme`**, with a `hecaton-probe-157` session started with no
prompt, attached in a development terminal of the app run from the source
folder with its own `--user-data-dir`. Asked for a short Markdown sample with
inline code and a TypeScript block, it used no tools and touched no files. The
themes were looked at in `/theme`, whose preview redraws as the cursor moves,
and the dialog was left with Escape, so your own theme setting did not change.

- xterm.js 6 answers the background and text colour queries, OSC 11 and
  OSC 10 (`ESC ] 11 ; ? BEL`), with the terminal theme's colours:
  `rgb:ffff/ffff/ffff` and `rgb:1f1f/2323/2929` in light mode,
  `rgb:1616/1818/1d1d` and `rgb:e3e3/e5e5/eaea` in dark mode. (2.1.332,
  2026-12-13, #157)
- `/theme` offers Auto (match terminal), Dark mode, Light mode, each of the
  two again colorblind-friendly and with ANSI colours only, and New custom
  theme. (2.1.332, 2026-12-13, #157)
- Auto follows the terminal in an interactive `claude` run in the app's
  terminal: its preview is light, with the "GitHub" syntax theme, when the
  window is light, and dark, with "Monokai Extended", when it is dark. Through
  `claude attach` on a background session, which is how the app shows every
  session, it previews dark in a light terminal too, also when the attach was
  opened in light mode. So Auto does not follow the app's light mode for the
  sessions the app runs. (2.1.332, 2026-12-13, #157)
- A dark theme, Dark mode (colorblind-friendly), on the light terminal: text,
  bold, headings and code blocks read well. Inline code, paths and flags are
  pale blue, the "auto mode on" line is yellow, and a menu's title and chosen
  item are pale blue, which is hard to read on white. Those are 24-bit colours
  the theme picks, so the terminal's ANSI colours do not change them.
  (2.1.332, 2026-12-13, #157)
- Light mode and Light mode (colorblind-friendly) read well on the light
  terminal: inline code is dark blue, and a diff's lines have pale red and
  green or blue backgrounds. (2.1.332, 2026-12-13, #157)

## Decisions

Nothing yet.

## Gotchas

- Claude Code's own theme picks the colours of most of what it prints, as
  24-bit colours. The terminal's theme sets only the background, the text and
  the ANSI colours, so changing the app's ANSI colours does not fix a theme
  that is hard to read.
- `/theme`'s Auto reads the terminal's colours in an interactive `claude`, but
  not through `claude attach`, which is how the app shows its sessions.
- A session's terminal has no scrollbar. That comes from Claude Code, which
  draws on the alternate screen (above), not from a change in the app.

## Known debt

- 2026-12-16 (#329): no one has checked whether the interactive `claude`, which
  the app runs to ask you to trust a folder, also draws on the alternate
  screen on 2.1.345. If it does, "The mouse wheel scrolls back through earlier
  output" (2.1.332) under "The screen and typing" is out of date.
