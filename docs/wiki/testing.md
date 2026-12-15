---
title: Testing
summary: Where the shared test helpers live, what each holds, and how a test reads a shipped skill.
updated: 2026-12-15
---

## What it does

Unit and integration tests run with Vitest, end-to-end tests with Playwright
launching the app. The rules every test keeps, such as never calling the real
`claude` or `gh`, are in [`CLAUDE.md`](../../CLAUDE.md), under Testing. What
each kind of test covers, and the end-to-end specs one by one, are in
[`docs/design.md`](../design.md), section 19, until #267 moves them here.

This page holds what those do not: where the helpers that tests share live,
and how to use them.

## Where the code is

- `test/helpers/`: the helpers shared by the unit and integration tests, one
  file per kind:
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
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs.
- `e2e/`: the Playwright specs. `e2e/launch.ts` launches the app for them.

## How it works

- A helper that more than one test file needs goes in `test/helpers/`. Each
  file opens with a one-line comment that says what it holds, and finds the
  folders it needs from its own `__dirname`, as `fakes.ts` and `skills.ts` do.
  Tests import it by relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`.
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

- The rules in a `SKILL.md` are wrapped to fit the file, so a sentence can
  break across lines. A test that looks for a sentence matches `flat`, not
  `body`.
- `shippedSkill` does not throw when the split fails. A `SKILL.md` that does
  not start with `---` and a line break, or that has Windows line endings,
  gives an empty `facts` and `body`, so a test fails on what it checks in
  them, not on the read.

## Known debt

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
- 2026-12-15 (#282): `e2e/agents-scroll.spec.ts:89`, "Done scrolls on its
  own", fails on `main` on every run, since the emblems of #200. Until #280 is
  fixed, `npm run e2e` fails for every pull request: when it is the one red
  test, check #280 before you chase it.
