---
title: Testing
summary: Where the tests and their helpers are, how a test reads a shipped skill, how to tell a red main from your own failure, and why an end-to-end test must not depend on the window's size.
updated: 2026-12-15
---

## What it does

Unit and integration tests run with Vitest; end-to-end tests launch the app
with Playwright. No test calls the real `claude` or `gh`. There is no CI on
GitHub (#158): the pre-PR checks in [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks)
are the only gate. How each kind of test works is in section 19 of
[`docs/design.md`](../design.md#19-testing) until it moves here (#267).

## Where the code is

- `src/**/*.test.ts(x)`: unit and integration tests, next to the code they
  test. `test/*.test.ts` holds a few more, such as the tests of the built agent
  commands ([[agent-commands]]).
- `test/helpers/`: what more than one test file uses, one file per kind:
  - `fakes.ts`: the fake programs in `test/fakes/`. `FAKES_BIN`,
    `FAKE_LOGIN_SHELL`, `createFakeScenario` (a scenario folder that says what
    the fake `claude` and `gh` answer), `createFakeShell` and `isRunning`.
  - `fake-forge.ts`: `FakeForge`, an in-memory `Forge`.
  - `fake-runner.ts`: `FakeSessionRunner`, an in-memory `SessionRunner`.
  - `fake-pty.ts`: `FakePty` and `fakePtySpawner`, an in-memory
    pseudo-terminal.
  - `git.ts`: `git`, `tempFolder`, `createRepo` and `createRepoWithOrigin`,
    for temporary git repositories.
  - `skills.ts`: `shippedSkill(name)`, a shipped skill read for the tests that
    check it.
  - `issues.ts`: `rowPair(fields)`, the row's view of a pair
    (`IssueRow['pair']`) for the issue list's tests ([[issue-list]]).
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs.
- `e2e/`: the Playwright tests. They launch the app through `e2e/launch.ts`.
- `.github/workflows/ci.yml`: runs only when started by hand (#158).

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. What several files share goes in
  `test/helpers/`, such as `rowPair()`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use. Each file there opens with a one-line
  comment that says what it holds, and finds the folders it needs from its
  own `__dirname`, as `fakes.ts` and `skills.ts` do. Tests import it by relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38, see
  [[decisions]]), such as #281, which made three copies of the row's view of
  a pair one `rowPair()`.
- A test that checks a shipped skill ([[glossary]]) reads its `SKILL.md` with
  `shippedSkill(name)`, which returns `{ text, facts, body, flat }`:
  - `text`: the whole file.
  - `facts`: the front matter between the two `---` lines, such as
    `name: wiki`.
  - `body`: everything after the front matter.
  - `flat`: the body with every run of white space made one space.
  The tests of the shipped skills are in `src/main/roles/skills.test.ts` and
  `src/main/roles/builtin.test.ts`.

## Decisions

- 2026-12-15 (#248): the front matter of a shipped skill is split in one
  place, `shippedSkill` in `test/helpers/skills.ts`, moved there from
  `builtin.test.ts` with the `{ text, facts, body, flat }` shape #246 gave
  it, so the tests already using it did not change. Ruled out: the five
  copies of the split in `skills.test.ts` and `builtin.test.ts`, which had to
  change together.
- 2026-12-15 (#280): the test of Done keeping its place (#170), in
  `e2e/agents-scroll.spec.ts`, checks that each row that was in view is still
  in view at the same pixel, and ignores a row that comes into view above
  them. When a running chat finishes, its row leaves what runs, so Done starts
  higher by that row's height and can show one more row on top. The pane is
  right to do that ([`docs/design.md`](../design.md#16-the-window), section
  16), and whether it happens depends on the window's height. Ruled out:
  checking that exactly the same rows are in view, which passed on one Mac and
  failed on another; and pinning the test to one window size, since the
  comment on #280 asks for a check that gives the same result on any screen,
  without depending on how many rows fit.

## Gotchas

- **Check a failing test against `main` before you treat it as yours.** With
  no CI, a test that breaks on `main` stays red until someone runs the checks,
  and then it fails the pre-PR checks of every pull request. First look under
  Known debt below and in the open issues for the test's file name: a known
  red test is there. If it is not, run it alone on `origin/main`, in a
  scratch worktree of its own:
  `npm ci && npm run build && npx playwright test e2e/<file>.spec.ts`.
  An end-to-end test can pass on `main` on one screen and fail on another (see
  the window's size below), so say which display the run used, such as an
  external 1920 x 1080 monitor, and do not take a pass on your screen as proof
  that `main` is green.
- **When your brief makes every other folder read-only**, as a worker's does
  (`resources/roles/worker.md`), you cannot make that worktree, so the look
  comes first. If it finds nothing, check in your own checkout. Commit your
  work, then take `main`'s side of the files you changed:
  `git restore --source=origin/main --staged --worktree -- <changed paths>`.
  Run `npm run build` and the spec alone, then bring yours back:
  `git restore --source=HEAD --staged --worktree -- <changed paths>`.
  `git diff --name-only origin/main...HEAD` lists the changed paths, and a
  folder works too. This pair handles files your branch changed, added or
  deleted, and leaves `git status` clean. `git checkout <ref> -- <paths>`
  does not: a path the ref does not have, such as a file your branch added,
  makes it fail and take nothing, and a file your branch deleted comes back
  from `main` and stays. Only the files you changed get `main`'s side, so if
  `main` has moved on since your branch, the rest are still your branch's.
  If your branch changed `package.json`, run `npm ci` after each restore.
- **The window in an end-to-end test may not be 1400 x 900.** The app asks
  for that size (`createMainWindow` in `src/main/window.ts`), and macOS
  shrinks a window created taller than the work area of the screen it opens
  on, even one a test never shows. So a test that counts how many rows or
  lines fit, or which ones are in view, can pass on one Mac and fail on
  another, or on the same Mac with another display as the main one (#280).
  Check where the elements you care about are instead, as the Done test in
  `e2e/agents-scroll.spec.ts` does (see Decisions). Or set the size with
  `setSize` before you measure, as the second test in that file does
  (1200 x 560) and `e2e/agent-bar.spec.ts` does (the window's minimum size).
  On the hidden window of a test, macOS keeps a size set this way, even one
  past the work area: checked with Electron 45.7.0 on 2026-12-15 (#296).
- A change only to unit test files (`*.test.ts` and `*.test.tsx`) is not in
  the build, and no end-to-end test imports one, so it cannot make an
  end-to-end test fail. A change to `e2e/`, `test/helpers/` or `test/fakes/`
  can: the specs import `test/helpers/fakes.ts` and `test/helpers/git.ts`,
  and run the programs in `test/fakes/bin/`.
- The rules in a `SKILL.md` are wrapped to fit the file, so a sentence can
  break across lines. A test that looks for a sentence matches `flat`, not
  `body`.
- `shippedSkill` does not throw when the split fails. A `SKILL.md` that does
  not start with `---` and a line break, or that has Windows line endings,
  gives an empty `facts` and `body`, so a test fails on what it checks in
  them, not on the read.

## Known debt

- 2026-12-15 (#295): a pair as the agents pane shows it, `PairAgentsView`,
  has a test builder in three files that would change together when it gains a
  field, as `clarify` did: `pair()` at
  `src/renderer/src/agents/PairStrip.test.tsx:8`, `view()` at
  `src/main/pairs/team-status.test.ts:50` and `pair()` at
  `src/main/projects/activity.test.ts:7`, plus literals written out in
  `src/main/sessions/agents.test.ts`. Not filed: it is for the #237 sweep.
- 2026-12-15 (#282): `src/main/roles/skills.test.ts:116` (each skill's name
  matches its folder) and `:155` (the rule of three) still read
  `resources/skills/<name>/SKILL.md` themselves, and line 117 keeps a second,
  smaller front matter regular expression for the name. Both could use
  `shippedSkill(name).text` and check what they check now.
- 2026-12-15 (#282): the folder of the shipped skills is resolved on its own
  in four test files: `test/helpers/skills.ts:6`,
  `src/main/roles/skills.test.ts:16`, `src/main/roles/builtin.test.ts:38` and
  `src/main/pairs/service.test.ts:34`. `test/helpers/skills.ts` could export
  it. One line in each, so it was let go.
- 2026-12-15 (#296): `rowsInView` in `e2e/agents-scroll.spec.ts:54` finds
  Done's rows in view the same way as `placeOf` in
  `src/renderer/src/agents/DoneArea.tsx:10`. Two copies, and the test's is the
  independent measure the app is checked against, so it was let go.
- 2026-12-15 (#296): a scratch copy of the Done test in
  `e2e/agents-scroll.spec.ts` that took Chat 40 from idle straight to done,
  without the "working" step the spec has, sometimes did not show
  "Done (33)" within 20 s: 5 of 12 runs, run one at a time. With the step, 6
  of 6 passed. Not chased: it may come from the fake `claude` or from how the
  app lists sessions.
