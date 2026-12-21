---
title: Links in a terminal
summary: How a click on a link a program prints in a terminal, such as the pull request link Claude Code prints as an OSC 8 link, opens it in the system browser with `openLink`, through the window-open handler every link takes, only `http` and `https`, with no dialog, and why xterm's own default opened nothing.
updated: 2026-12-21
---

## What it does

A program in a terminal can print a link as an OSC 8 link ([[glossary]]).
Claude Code prints every link that way, such as the pull request link a
worker prints ([[claude-code-terminal]]). xterm draws it with a dashed
underline, and a plain click on it opens it in the system browser, with no
question first, as the window's other links open, such as the strip's
"PR #N" and the issue view's **Open on GitHub** (#513). Only `http` and
`https` links open. Before #513 a click on one opened nothing.

## Where the code is

- `src/renderer/src/terminals/registry.ts`: `createTerminalInstance` gives
  every xterm a `linkHandler`, whose `activate` calls `openLink`. `openLink`
  runs `window.open(uri, '_blank', 'noopener')`.
- `src/main/window.ts`: `hardenWebContents`, whose window-open handler gets
  the URL, and `openExternally`, which opens it with `shell.openExternal`
  when `isOpenableExternally` in `src/main/security.ts` lets it
  ([[security]]).
- xterm's own: `OscLinkProvider` in `@xterm/xterm`, which makes the links,
  and its `defaultActivate`, which the app no longer reaches (Gotchas).
- Test: the last test of `e2e/terminal.spec.ts`, "opens a link a program
  prints in the system browser, with mouse reports on".

## How it works

- **One path for every link.** `openLink` opens the link as a new window.
  The main process gets it in the window-open handler with the URL itself,
  as it gets an `<a target="_blank">` of the window. It opens the URL in the
  system browser if it is `http` or `https`, and denies the window, so no
  window opens in the app.
- **Only `http` and `https`, in two layers.** xterm's OSC 8 link provider
  makes no link of any other scheme while the link handler's
  `allowNonHttpProtocols` is unset, and the app leaves it unset. A `file:`
  link is still drawn with xterm's dashed underline, as every OSC 8 link is:
  xterm's parser gives each OSC 8 cell that underline whatever its scheme,
  and only the link provider checks the scheme. So it looks like a link, but
  it is none: it gets no pointer, and a click on it opens nothing. The main
  process checks again whatever URL it gets. The window has no check of its
  own, so there is no third copy of the rule ([[security]]).
- **Mouse reports do not swallow the click.** `claude attach` turns mouse
  reports on ([[claude-code-terminal]]), but xterm's link layer listens on
  its screen element, which sits inside the one that sends mouse reports, so
  it sees the click first. The click opens the link and also reaches the
  program as a mouse report. Claude Code does nothing with it.
- **Only OSC 8 links are links.** A plain URL with no OSC 8 around it is
  text: the app has no web links addon.
- **The test** runs the fake tty with mouse reports on, as `claude attach`
  turns them on (`?1000h`, `?1002h`, `?1003h`, `?1006h`), and has it print a
  `file:` and an `https:` OSC 8 link. With `shell.openExternal` stubbed, it
  clicks both, and checks that only the `https` one was opened, that no
  dialog was shown, and that the click reached the program as a mouse
  report. How it makes the fake tty print the links and clicks them is on
  [[end-to-end-terminal-helpers]].

## Decisions

- 2026-12-21 (#513): a terminal's link opens through `window.open` into the
  window-open handler the window's other links reach, on a plain click, with
  no dialog, no modifier key and no `http`/`https` check in the window. So
  every link in the window has one path, and the main process keeps its
  check. The click also reaches the program as a mouse report, and nothing
  stops it: a hand check showed Claude Code does nothing with it. Ruled out:
  a new request or preload method, a second way to open a link that would
  need its own check; xterm's default, which asks with `confirm()` and then
  opens nothing (Gotchas); a modifier key, which the window's other links do
  not need; and xterm's web links addon for plain URLs, since Claude Code
  wraps every link it prints.

## Gotchas

- **An xterm with no `linkHandler` opens nothing.** xterm 6's default,
  `defaultActivate`, asks with `confirm()`, then calls `window.open()` with
  no URL, and sets the link as the new window's location only after that.
  Electron hands that window to the window-open handler as `about:blank`,
  which is not `http` or `https`, so it is denied. `window.open()` returns
  null, and xterm only logs "Opening link blocked as opener could not be
  cleared" to the console. A link handler must give `window.open` the URL
  itself.

## Known debt

- 2026-12-21 (#516): the `linkHandler` in `createTerminalInstance` has no
  `hover`, so a terminal's link shows no URL under the pointer, only xterm's
  underline and pointer. The issue did not ask for one.
