---
title: Claude Code in a terminal
summary: What was checked by hand about Claude Code in the app's terminals: the screen, typing, its delay on Windows and the cursor that flashes there, resizing, scrolling, the alternate screen of `claude attach`, its OSC 8 links and a click on one, Shift+Enter, `/theme` and the colour queries.
updated: 2027-01-01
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
its issue. The checks ran on macOS, except the typing delay and the chat under
"On Windows".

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

**On Windows**, with a chat started from the agent bar in a hidden window of a
build of 1.2.5 from the source folder, on Windows 11 (build 26300):

- `claude attach` opens in the app's terminal over ConPTY and draws correctly.
  A line typed in the window, then Enter, was answered. (2.1.358, 2027-01-01,
  #464)
- When the window was made smaller, the screen reflowed to the new width and
  height, with nothing left over from the old size. Jacob saw the same in the
  installed app. (2.1.358, 2027-01-01, #464)

**The typing delay and the cursor on Windows**, measured with throwaway
`hecaton-probe-586-` sessions on Windows 11 (build 26300) with no tests
running, 30 keys a row, 230 ms apart. "PowerShell" is Windows PowerShell in a
console of 120 x 40 through node-pty, timed from the key until its output
arrives, without a terminal window's own drawing. "Hecaton" is a hidden
window of a build from the source folder, timed from the key until the
character is in xterm's rows, so with drawing. (2.1.358, 2027-01-01, #586)

| Where | Median | 90% within | Slowest |
| --- | --- | --- | --- |
| A program that echoes, in a console | 1 ms | 4 ms | 6 ms |
| Plain `claude` in PowerShell | 2 ms | 6 ms | 7 ms |
| `claude attach`, short session, PowerShell | 4 ms | 10 ms | 34 ms |
| `claude attach`, long session, PowerShell | 4 ms | 7 ms | 17 ms |
| A program that echoes, in Hecaton | 29 ms | 35 ms | 44 ms |
| `claude attach`, short session, Hecaton | 31 ms | 36 ms | 53 ms |
| `claude attach`, long session, Hecaton | 32 ms | 46 ms | 51 ms |

The long session was a copy of a worker's, with a 5 MB transcript.

- **The character itself is quick.** Hecaton adds about 27 ms: output is in
  the window about 17 ms after the key, `FLUSH_DELAY_MS` in
  `src/main/sessions/terminals.ts` included, and the rest is drawing. The
  300 ms in the report was an estimate, and was not seen.
- **The cursor is late, and that is `claude attach`.** On each key it repaints
  the whole screen with the cursor hidden (`ESC [?25l`), and shows the cursor
  again (`ESC [?25h`) 106 to 123 ms after the key, and about 335 ms after the
  last key of a row. Plain `claude` prints only the character, and hid the
  cursor only on the first key, for under 1 ms. This is most likely the delay
  you feel, in PowerShell too, but nobody has confirmed that by feel.
- **The uneven flashing has the same cause.** In Hecaton an idle session's
  cursor blinked about every 500 ms. While keys were typed, or while the agent
  printed, it kept going away for about 110 to 150 ms. This was seen with
  another checkout's end-to-end tests running. The late "show cursor" above
  was there without them too, but Jacob saw the cursor blink normally once the
  tests had stopped.
- **Nothing tried in the app changes it.** The newer ConPTY that node-pty
  ships (`useConptyDll`) gives the same gap, and so does
  `CLAUDE_CODE_ALT_SCREEN_FULL_REPAINT=0`, for the attach or for the session.
- **Load makes typing slower.** With those tests running (27 to 44% CPU), the
  medians of `claude attach` were 10 to 22 ms in PowerShell and 31 to 43 ms in
  Hecaton, with one key at 145 ms. Two runs in a shown window under that load
  were no slower than the hidden one.
- **The app's own work does not delay keys.** Starting `claude agents --json
  --all` held the main process for 3 to 5 ms each time, and it was rarely held
  for more than 30 ms.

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

- 2027-01-01 (#586): the app leaves the late cursor of `claude attach` on
  Windows as it is, since the cause is in Claude Code and nothing small in the
  app avoids it. Ruled out: replacing or wrapping `claude attach`, and ignoring
  its "hide cursor", which would show the cursor where each repaint ends, at the
  bottom of the screen, until it moves back.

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

- 2027-01-01 (#592): how visible the flashing cursor is on a quiet Windows PC
  is open: it was measured only under load. Typing in a shown window was not
  timed on a quiet PC either.
- 2027-01-01 (#592): in one early console run on Windows, the first keys typed
  about 4 seconds after attaching took up to 808 ms. Seven more runs did not
  show it again (slowest key 149 ms), and it is not explained.
- 2027-01-01 (#586): not checked whether `claude attach` also shows the cursor
  late on macOS, or in a Claude Code newer than 2.1.358.
- 2026-12-16 (#329): no one has checked whether the interactive `claude`, which
  the app runs to ask you to trust a folder, also draws on the alternate
  screen on 2.1.345. If it does, "The mouse wheel scrolls back through earlier
  output" (2.1.332) under "The screen and typing" is out of date.
