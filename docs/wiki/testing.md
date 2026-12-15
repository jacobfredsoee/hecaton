---
title: Testing
summary: The three kinds of tests and what each covers, who runs the pre-PR checks and which files they read, the fakes, where the tests and their helpers are, how a test reads a shipped skill, and how to tell a red main from your own failure.
updated: 2026-12-15
---

## What it does

- **Unit tests** cover the pure logic, such as repo discovery, "Blocked by"
  parsing, the gates, the reconciler's decisions, filling in briefs and
  reading the event log.
- **Integration tests** run the real `GhCliForge`, `ClaudeBackgroundRunner`
  and checkout code against fake `claude` and `gh` programs on the `PATH`
  and temporary git repositories.
- **End-to-end tests** launch the real app with Playwright and the same
  fakes: see [[end-to-end-tests]].

Unit and integration tests run with Vitest. **No test calls the real
`claude` or `gh`**, so tests need no login, no network and no tokens. There
is no CI on GitHub (#158): the pre-PR checks in
[`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks) are the only gate, and the CI
workflow runs them on Linux only when started by hand.

What only the real Claude Code can show is checked by hand once, and written
on the `claude-code-*` page it belongs to: [[claude-code-sessions]],
[[claude-code-terminal]], [[claude-code-models-and-effort]],
[[claude-code-status-line]], [[claude-code-permissions]] and
[[claude-code-plugins]].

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
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs. Each
  runs `test/fakes/fake-program.cjs`, whose top says what they answer.
  `test/fakes/fake-tty.cjs`: a fake program for the terminal tests.
  `test/fakes/shell/fake-login-shell.sh`: a fake login shell.
- `vitest.config.mts`: which files are tests, and the `git` tag.
- `e2e/`: the Playwright tests ([[end-to-end-tests]]). The helpers that only
  they share are in `e2e/` too, most of them in `e2e/pair-setup.ts`, the rest
  in `launch.ts`, `fix-setup.ts` and `colours.ts`. The specs take the fakes
  and the git helpers from `test/helpers/`, as the unit tests do.
- `.github/workflows/ci.yml`: runs only when started by hand (#158).

## How it works

- **Who runs the pre-PR checks (#311):** the worker, which says on the pull
  request which passed on which head commit, for the reviewer to check. The
  librarian runs them only before a push that merges `main`. The rule is in
  [`CLAUDE.md`](../../CLAUDE.md#pre-pr-checks), and each role's steps in
  [`docs/design.md`](../design.md#13-roles), section 13, until #273 moves
  them.
- **What the checks read.** A push that changes only files in `docs/`,
  `README.md` or `CLAUDE.md` needs no checks, because none of them reads those
  files. Prettier skips every Markdown file (`*.md` in `.prettierignore`),
  ESLint and TypeScript read only code, and the tests that name such paths,
  such as `src/main/pairs/conflicts.test.ts` and
  `src/main/checkouts/trial-merge.test.ts`, use them as strings or in
  temporary repositories. The Markdown in `resources/` is code: the tests read
  the role files and each `SKILL.md`, and the snapshots in
  `src/main/roles/__snapshots__/` hold the briefs rendered from them.
- **The fake programs** read a scenario folder, which `createFakeScenario`
  makes and names in `HECATON_FAKE_DIR`. A list of rules per program says
  what it prints for which arguments, and every call is written down for the
  test to read. A call no rule matches prints its arguments and exits 99, so
  a test that forgot a rule fails loudly. With no rule the fake `claude`
  also keeps background sessions, as Claude Code does, and can play a team's
  agents from a script ([[end-to-end-tests]]).
- **A test file that runs many git commands**, such as
  `test/version.test.ts`, opts into the `git` tag with a
  `// @module-tag git` line. Its tests get 30 seconds instead of 5, since the
  unit run is about eight times slower when the Mac is busy with other
  teams' end-to-end tests (#177).
- **The commit of a change to tests alone** has no one rule yet.
  [`CLAUDE.md`](../../CLAUDE.md#conventions) asks only for a scope that names
  the module. The merged ones have the type `test` (#61, #277, #316),
  `refactor` (#282, #295) or `fix` (#59, #296), and as scope the module whose
  code the tests check, such as `forge`, `roles` or `ui`, or `e2e` for specs
  in `e2e/` (#61, #316).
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

## Gotchas

- **Check a failing test against `main` before you treat it as yours.** With
  no CI, a test that breaks on `main` stays red until someone runs the checks,
  and then it fails the pre-PR checks of every pull request. First look under
  Known debt below and in the open issues for the test's file name: a known
  red test is there. If it is not, run it alone on `origin/main`, in a
  scratch worktree of its own:
  `npm ci && npm run build && npx playwright test e2e/<file>.spec.ts`.
  An end-to-end test can pass on `main` on one screen and fail on another
  ([[end-to-end-tests]], the window's size), so say which display the run
  used, such as an external 1920 x 1080 monitor, and do not take a pass on
  your screen as proof that `main` is green.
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
- **A test that reads the repo's own `docs/`, `README.md` or `CLAUDE.md`**
  would make a push of only those files need the checks after all. Add one
  only with a change to "Pre-PR checks" in `CLAUDE.md`.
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

- 2026-12-15 (#313): "Pre-PR checks" in `CLAUDE.md` says the worker runs
  them "before every push", next to "a push that changes only files in
  `docs/` ... needs no checks", which reads a little at odds for the worker.
  Its brief always runs them, which costs only time.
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
