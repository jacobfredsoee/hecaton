---
title: Security
summary: What keeps the window, the commands and your working copies safe: no port, a locked window, a strict content policy, links in the system browser, the one shell command line, text from GitHub drawn as text, a project role's drawing read as data, no tokens on disk, and the edit guard that keeps a team's agents in their checkout.
updated: 2026-12-28
---

## What it does

The window holds terminals that run as you, so whatever could run code in it
could run code as you. The app keeps it shut:

- **No network port** (decision 15, see [[decisions]]). The window and the
  main process talk over Electron's IPC only.
- **A locked window.** It runs with `contextIsolation: true`,
  `nodeIntegration: false` and `sandbox: true`, and gets a small, typed API
  from the preload script and nothing else.
- **Only the app's own page.** A strict Content Security Policy is set.
  Navigation, new windows and webviews are blocked. Links open in the system
  browser, and only `http` and `https` links.
- **No shell for text from GitHub.** Commands run with argument arrays
  ([[architecture]]). The one shell command line is fixed.
- **Text from GitHub is drawn as text**, never as HTML. An issue's
  description is Markdown, drawn by the app's own renderer.
- **No tokens** in the app's data or its logs.
- **A session's own name is data.** An agent writes it, and the app only
  shows it.
- **A project role's drawing is data** (#534). The window never gets the
  file's markup, only the shapes the main process keeps of it.
- **A team's agents edit only in their checkout** (#300), while the
  project's setting **Keep agents in their checkout** is on, as it is by
  default: the edit guard ([[edit-guard]]).

## Where the code is

- `src/main/security.ts`: the window's rules as pure functions, with no
  Electron imports, so they are unit tested (`security.test.ts`) and the
  build config can use them. `contentSecurityPolicy(mode)`,
  `isAppPage(url, page)` and `isOpenableExternally(url)`.
- `src/main/window.ts`: `createMainWindow`, with the web preferences, and
  `hardenWebContents`, which `src/main/index.ts` gives every web contents on
  `web-contents-created`.
- `electron.vite.config.ts`: `cspMetaTag` puts the policy into the window's
  HTML as a meta tag.
- `src/preload/index.ts`: the API the window gets, `window.hecaton`.
- `src/main/ipc/registry.ts`: `createRequestDispatcher`, which every request
  from the window goes through.
- `src/main/platform/environment.ts`: `resolveLoginEnvironment`, the one
  shell command line.
- `src/main/projects/remote.ts`: `withoutCredentials`, which takes the user
  and password out of a remote URL.
- `src/renderer/src/issues/markdown.tsx`: `Markdown`, the renderer for an
  issue's description, with `parseMarkdown` and `isWebLink`.
- `src/renderer/src/terminals/registry.ts`: `openLink`, which opens a link
  a program prints in a terminal ([[terminal-links]]).
- `src/main/sessions/chat-names.ts`: `parseChatNameFile`, which reads the
  name a session gave itself.
- `src/main/roles/drawing.ts`: `readDrawing` and `readDrawingFile`, which
  read a project role's drawing ([[role-drawings]]).
- `src/cli/guard.ts` and `src/cli/guard-decision.ts`: the edit guard
  ([[edit-guard]]).

## How it works

**The window.** Next to the three settings above, its web preferences keep
`webSecurity` on and turn off `allowRunningInsecureContent`, `webviewTag`
and `navigateOnDragDrop`. The preload script gives the window two functions,
`request(name, arg)` and `subscribe(name, handler)`, and nothing else: no
raw `ipcRenderer`, and a handler gets the payload only, never Electron's
event.

**Requests.** The dispatcher refuses a request from any page but the app's
own (`untrusted-sender`), a name it has no handler for (`unknown-request`)
and an argument its schema rejects (`invalid-argument`). The app's own page
is the built `index.html`, with any query or hash, or the dev server's
origin, which only an unpackaged app run by `npm run dev` honours.

**The Content Security Policy.** The built app gets `default-src 'none'`,
`script-src 'self'`, `style-src 'self' 'unsafe-inline'`,
`img-src 'self' data:`, `font-src 'self'`, `connect-src 'self'`,
`object-src 'none'`, `base-uri 'none'` and `form-action 'none'`. Scripts
must be the app's own files. Inline styles are allowed because xterm.js
writes its own `<style>` elements. The dev server's page also gets inline
scripts and `ws://localhost:*` and `http://localhost:*` connections, which
hot reload needs.

**Navigation and links.** Every web contents has navigation prevented, new
windows denied and webviews refused. The URL of a navigation or a new window
goes to the system browser if it is `http:` or `https:`, and is dropped
otherwise. Every link in the window takes that path: an
`<a target="_blank">`, such as the issue view's **Open on GitHub**, and a
link a program prints in a terminal, which `openLink` opens with
`window.open` (#513, [[terminal-links]]). For a terminal's link the window
side relies on xterm's own filter, which makes no link of any scheme but
`http` and `https` while `allowNonHttpProtocols` is unset, and
`isOpenableExternally` checks again behind it.

**The one shell command line.** At startup the app runs your login shell
once, with `-l -i -c` and a command built only from the app's own executable
path, to read the shell's environment ([[architecture]]). The path goes in
single quotes, so a path that holds `'` or `\` is not used: the app falls
back to its own environment with the usual tool folders in front of `PATH`.
Windows has no login shell, so there the app always falls back. With no
shell the app cannot start a Windows `.cmd` or `.bat`, such as npm's `claude.cmd`, and it
does not reach one through `cmd.exe`: it finds only a `.exe` or `.com`
([[finding-programs]]).

**Text from GitHub.** Titles, labels, names and bodies are drawn as React
text, never put into the page as an HTML string. An issue's description
(#85) is GitHub-flavoured Markdown: `mdast-util-from-markdown` with the GFM
extensions parses it into a syntax tree, and the app's own renderer draws
that as React elements.

- Raw HTML in it is shown as the text it is.
- Images are not loaded. Each is a link named by its alt text, or "Image"
  when it has none.
- Only `http` and `https` links are links. Any other is shown as its text.
- A link opens in the system browser, through the main process.

**Tokens.** None is written to the app's data or its logs. A review
account's token is read from its file inside the reviewer's command, and the
project's settings hold only the file's path ([[approval]]). A remote URL
loses its user and password before it is shown or stored. If the login
shell fails, only the error's message is kept: its output may hold the whole
environment. An agent's report token is kept, in its team's record: it
guards against mistakes and is not a secret ([[data-on-disk]]).

**The name a session gives itself (#144, #532)**, a chat's or any other
agent's, is text from an agent, which the chat-name command writes to the
session's name file. The app reads it as data: one line,
trimmed, at most 60 characters, by the rules for a name from **Rename**
([[chat-names]]). It shows the name as text, and it never reaches a
shell or `claude`.

**A project role's drawing (#534)** is an SVG file from a repo, next to the
role file, and SVG can hold scripts, links, images and styles. So no
`<img>` points at it and its markup never reaches the window. The main
process reads it with an XML reader of the app's own, which expands no
entity and caps the size it reads and how deep elements nest, and keeps
only simple shapes. The window gets paints from a fixed list, a view box,
transforms written again from numbers, and path data of commands and
numbers, and `EmblemImage` sets them as attributes of `<path>` elements.
What it keeps, drops and refuses, and the limits, are on [[role-drawings]].

**Your working copies (#300).** A team's agents start in the base folder,
next to your own working copies of the repos (decision 2), and their brief
tells them where to work. While the project keeps agents in their checkout,
the edit guard also refuses their Edit, Write and NotebookEdit outside the
team's checkout, the temp folders and `~/.claude`, with a reason they read
and never with a prompt, and the team's timeline shows each refusal. It
guards against a slip, not against an agent that means to get out: shell
commands, reads, and chats, talks and agents from the agent bar are not
guarded. How it works is on [[edit-guard]].

## Decisions

- No network port (decision 15). See [[decisions]].
- 2026-12-22 (#534): a project role's drawing is read in the main process
  by a small XML reader that keeps an allow-list of shapes, and the window
  draws them from data, as it draws every emblem. Ruled out: a library that
  renders the SVG, an `<img>` that points at the file, and putting its
  markup into the page, since nothing in a file from a repo may run, load
  or link.
- 2026-12-21 (#300): a team's agents are kept in their checkout by the edit
  guard, a project setting, **Keep agents in their checkout**, on by
  default, also for a project saved before it. It refuses their Edit, Write
  and NotebookEdit outside the team's checkout, the temp folders and
  `~/.claude`, with the reason, never with a prompt, so the team does not
  stop to wait for you. Until then only a sentence in the worker's brief
  kept a worker that slipped out of your working copies. Decision 17 holds:
  no permission mode is bypassed, and an allowed edit still goes through
  yours. Ruled out: guarding shell commands with Claude Code's sandbox, a
  new idea that needs a hand check of its own, since npm, git and gh write
  caches and config in the home folder; guarding reads; and guarding chats,
  talks and agents from the agent bar.

## Gotchas

- The looser policy is only for the dev server. A run of the built app from
  the source folder, as the end-to-end tests do, gets the strict one.

## Known debt

- 2026-12-15 (#307): the rule that only `http` and `https` links are links
  is written twice, once on each side of the sandbox: `isWebLink` in
  `src/renderer/src/issues/markdown.tsx`, which decides what the window
  draws as a link, and `isOpenableExternally` in `src/main/security.ts`,
  which decides what the main process opens. The main process checks again
  whatever the window sends, so a change to one must go to both. Two copies
  are fine by the rule of three (decision 38, see [[decisions]]). They could
  be one function in `src/shared/`, which both sides can import.
