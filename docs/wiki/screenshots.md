---
title: Screenshots
summary: How a picture of the window is made, never from a real project, with a window that is never shown; the README's picture from demo data with `npm run screenshot`, which no check runs, its scene and why it is made from `main`; and screenshots for a pull request, committed for one commit only.
updated: 2026-12-27
---

## What it does

Two kinds of picture show the window, and both are made the way the
[[end-to-end-tests]] run the app: the built app, launched with `launchApp`,
with `HECATON_E2E=1`, a data folder of its own and the fakes first on the
`PATH`, so the window is never shown. Neither is ever made from your own
Hecaton or its data folder.

- **The README's picture** (#554), `docs/images/window.png`, shown after the
  first paragraph of `README.md`: a project with its issues, a led team at
  work on one of them, and its worker's terminal with the strip and the
  timeline under it. Everything in it is demo data ([[glossary]]).
  `npm run screenshot` makes it again whenever the window changes.
- **Screenshots for a pull request** (#182, #485), when an issue asks for
  them: made by a spec that is thrown away, and kept on the branch for one
  commit only.

## Where the code is

- `e2e/window.screenshot.ts`: the README's picture. `ISSUES`, the demo
  issues of `example/bookshelf`, built with `ghIssue` and `ghLabels`
  ([[fake-gh-helpers]]); `TRANSCRIPT`, what the worker's terminal shows; and
  the one test, which builds the scene and calls `page.screenshot` with the
  path `PICTURE`.
- `playwright.screenshot.config.ts`: its own Playwright config. It spreads
  `playwright.config.ts`, so the global setup and its check for leftover
  folders still apply ([[test-folders]]), and sets `testMatch` to
  `*.screenshot.ts`, one worker, a 120-second timeout and the `list`
  reporter. `tsconfig.node.json` includes it, so it is type checked.
- `package.json`: the script `screenshot`, which runs `npm run build`, then
  `playwright test -c playwright.screenshot.config.ts`.
- `docs/images/window.png`: the picture, and the `![...]` line of
  `README.md` that shows it, whose alt text says it is demo data.

## How it works

**Not a test.** A `*.screenshot.ts` file in `e2e/` is a script that Playwright
runs, not a spec. Playwright's default match, which `playwright.config.ts`
keeps, takes only `*.spec.ts` and `*.test.ts`, and Vitest's `include` does not
reach `e2e/`, so `npm run e2e`, `npm run test` and the pre-PR checks never run
it. Nothing compares the picture: it is `page.screenshot({ path })`, not
`toHaveScreenshot`. Run it by hand with `npm run screenshot` once the window
has changed, and commit the new `docs/images/window.png`.

**The scene of the README's picture.** One test in
`e2e/window.screenshot.ts` sets it up from the fakes:

- **Two projects** under `<temp>/Users/demo/projects/`: `bookshelf`, whose
  origin names `https://github.com/example/bookshelf.git` and fetches from a
  local bare repository through `url.<bare>.insteadOf`, and `garden`, with
  nothing running in it. The project box shows the base folder's full
  path, cut at its start ([[projects-and-repos]]), so the folders sit deep
  enough that the part it shows, `...Users/demo/projects/bookshelf`, holds
  no random temporary name.
- **The issues** from the fake `gh`, with rules for
  `issue list -R example/bookshelf`, an empty list for `example/garden` and
  no pull requests. Each issue passes its own `url` and `updatedAt`, since
  `ghIssue`'s defaults name `fredsoe-io/app`.
- **The usage bars** from `scenario.statusLine`, with a session and a weekly
  window ([[usage-bar]]).
- **The team**, played by the fake `claude` from `script` ([[fake-agents]]):
  every built-in role on (`addProject` with `fullSuite`,
  [[end-to-end-setup]]), the taskmaster skips the before step and names
  itself, the worker reports `implementing` and names itself. The script
  then waits for the worker's session to go idle and sets it busy, so its
  badge says "working" ([[fake-agents]]).
- **The terminal** from `scenario.attachPrints(TRANSCRIPT)`: a made-up
  session on #42, drawn on the alternate screen with the cursor hidden, in
  at most 80 x 24 ([[end-to-end-terminal-helpers]]).
- **Dark, with the appearance left at System.** `page.emulateMedia({
  colorScheme: 'dark' })` draws the dark theme, the `:root` theme of
  `styles.css` ([[colours-and-themes]]), whatever the Mac making the
  picture is set to, and the switch's knob stays on the default.
- **The capture** of the page at the window's own size: the 1400 x 900
  that `createMainWindow` asks for ([[window]]) leaves a page of
  1400 x 868, taken at 2x as a Mac screenshot is, 2800 x 1736, with
  `animations: 'disabled'` and the style `.dev-opener { display: none }`.

**Three things to set in a picture made from source:**

- **The development opener** over the terminal pane: the window shows
  `DevTerminalOpener` in `TerminalPane.tsx` only when `appInfo.development`
  is true, which it is in any run from source and in every test
  ([[terminal-pane]]). Hide it with `page.screenshot`'s `style` option.
- **A `-dev` version** in the status bar: a build from a branch, or with
  changes to tracked files, gets one (`scripts/version.mjs`,
  [[stack-and-tooling]]). So the README's picture is best made from a build
  of `main`'s tracked files, where the status bar shows a plain version
  such as `Hecaton 1.1.115`.
- **Light or dark from the Mac.** `launchApp` sets `colorScheme: null`, so
  the window follows the Mac that runs it. `page.emulateMedia({ colorScheme
  })` picks one for the picture without changing View > Appearance.

**Screenshots for a pull request** (#182, #485). Take them in a throwaway
Playwright spec that launches the built app with `launchApp`: the hidden
window still draws, at 2x. View > Appearance gives light and dark, or
`page.emulateMedia` does without moving the switch. Commit them under
`pr-screenshots/<issue>/`, link them in the pull request body by that
commit's SHA, as
`https://github.com/<owner>/<repo>/blob/<sha>/pr-screenshots/<issue>/<name>.png?raw=true`,
and remove them in the next commit, so they never reach `main`. The
throwaway spec is not committed. To show a team agent's count of what needs
you, set its session idle first, as with
`scenario.updateSession(..., { status: 'idle', state: 'done' })`: a busy
session counts as working, whatever it reported, so its `needs-you` report
shows nothing (#88, [[badges]], #502).

## Decisions

- 2026-12-27 (#554): the README's picture is made from demo data by a
  script anyone can run again. Ruled out: a screenshot of Jacob's own
  Hecaton, which shows his real projects and issues and which nobody else
  can make again.
- 2026-12-27 (#554): a `*.screenshot.ts` file in `e2e/` with a config of its
  own, so no check runs it. Ruled out: a project in `playwright.config.ts`,
  which `npm run e2e` would run too unless its command changed; and a file
  in `scripts/`, which `tsconfig.node.json` does not include and which would
  import everything from `e2e/` anyway.
- 2026-12-27 (#554): a scene of its own, not `setup()`
  ([[end-to-end-setup]]), whose origin and the fake `gh` helpers name
  `fredsoe-io/app`, which the picture must not show.
- 2026-12-27 (#554): dark through `page.emulateMedia`, with the appearance
  left at System, so the picture does not depend on the Mac that makes it.
  Ruled out: choosing Dark in View > Appearance, which would move the
  switch's knob off the default.
- 2026-12-27 (#554): 2x and no recompression, 398 KB. Chromium's PNG,
  deflated again at zlib level 9, came out larger, and a lossy palette would
  need a new dependency. Ruled out: `scale: 'css'`, a quarter of the pixels
  but blurrier on a Retina screen.

## Gotchas

- **What the fake `claude attach` prints reaches the terminal at 80 x 24,**
  before the terminal is fitted to its pane. On the alternate screen the
  lines that scroll off its top are lost, so a transcript for a picture
  fits 80 x 24 ([[end-to-end-terminal-helpers]]).
- **A scripted agent shows "interrupted" once its step ends.** Its step ends
  its turn after a report of work, and an idle agent that owes a report is
  interrupted ([[interrupted-agents]]). Set its session busy only after it
  has gone idle, or the step's own end undoes it ([[fake-agents]]).

## Known debt

- 2026-12-27 (#558): the origin-and-`insteadOf` trick of
  `e2e/window.screenshot.ts`, a GitHub URL as origin sent to a local bare
  repository, is the third copy, next to `setup` in `e2e/pair-setup.ts` and
  one in `e2e/flow.spec.ts`. Filed as #559, for one helper in
  `test/helpers/git.ts`.
- 2026-12-27 (#558): the README's picture shows the version of the build
  that made it in the status bar, which ages between remakes. It could be
  hidden like the development opener. A matter of taste.
- 2026-12-27 (#558): `page.screenshot({ scale: 'css' })` would make a
  1400 x 868 picture with a quarter of the pixels, if the 398 KB ever
  matters.
