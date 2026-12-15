---
title: Testing
summary: Where the tests and their helpers are, and how to tell a red main from your own failure.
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
  test. `test/*.test.ts` holds a few more, such as the report command's.
- `test/helpers/`: what more than one test file uses: `FakeForge`,
  `FakeSessionRunner`, `FakePty`, temporary git repositories (`git.ts`) and
  helpers around the fake programs (`fakes.ts`).
- `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate` programs.
- `e2e/`: the Playwright tests. They launch the app through `e2e/launch.ts`.
- `.github/workflows/ci.yml`: runs only when started by hand (#158).

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. What several files share, such as the
  fakes and the temporary repositories, is in `test/helpers/`.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38 in
  [`docs/design.md`](../design.md#3-decisions)), such as #281.

## Decisions

Nothing yet.

## Gotchas

- **Check a failing test against `main` before you treat it as yours.** With
  no CI, a test that breaks on `main` stays red until someone runs the checks,
  and then it fails the pre-PR checks of every pull request. First look under
  Known debt below and in the open issues for the test's file name: a known
  red test is there. If it is not, run it alone on `origin/main`, in a
  scratch worktree of its own:
  `npm ci && npm run build && npx playwright test e2e/<file>.spec.ts`. A
  worker cannot make that worktree, since its brief makes every folder but
  its checkout read-only (`resources/roles/worker.md`), so for a worker the
  look comes first.
- A change only to unit test files (`*.test.ts` and `*.test.tsx`) is not in
  the build, and no end-to-end test imports one, so it cannot make an
  end-to-end test fail. A change to `e2e/`, `test/helpers/` or `test/fakes/`
  can: the specs import `test/helpers/fakes.ts` and `test/helpers/git.ts`,
  and run the programs in `test/fakes/bin/`.

## Known debt

- 2026-12-15 (#277): `e2e/agents-scroll.spec.ts`, "Done scrolls on its own,
  newest first, and keeps its place while the list updates", fails on `main`
  since 7f9cf66, the emblems of #200 (#225). Until #280 is fixed,
  `npm run e2e` fails for every pull request.
