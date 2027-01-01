---
title: Checks on Linux
summary: How the CI workflow runs the checks on GitHub's Linux runner, only when started by hand, how to start it on a branch and never on `main`, what is different there from the Mac, a hidden window that draws one frame a second under `xvfb-run` and a run folder under `/tmp`, and how to read a failed run's traces without the Playwright UI.
updated: 2027-01-01
---

## What it does

The CI workflow ([[glossary]]) runs the pre-PR checks on GitHub's Linux
runner, `ubuntu-latest`. It runs only when started by hand (#158), so it is
not a gate: the pre-PR checks on your own Mac are ([[testing]]). Since #616
every job passes there: on 2027-01-01, at `41b28d2`, 148 end-to-end tests
passed over the four parts, none skipped and none flaky, the same 148 as on
the Mac.

Running it on every push and pull request again is a decision of Jacob's of
its own, not taken (#616). It would change `CLAUDE.md` and this wiki.

## Where the code is

- `.github/workflows/ci.yml`: two jobs, on `workflow_dispatch` only.
  - **Checks**: `npm ci`, then typecheck, lint, format:check and the unit
    tests.
  - **End-to-end**, in four parts (`matrix.shard`): each allows the
    unprivileged user namespaces Chromium's sandbox needs
    (`kernel.apparmor_restrict_unprivileged_userns=0`), so the app runs with
    its sandbox on, then runs
    `xvfb-run --auto-servernum npm run e2e -- --shard=<n>/4`. A part that
    fails uploads `playwright-report/` and `test-results/` as the artifact
    `playwright-report-<n>`.
- `playwright.config.ts`: `trace: 'retain-on-failure'`, and with `CI` set,
  as on the runner, an HTML report next to the list and `forbidOnly`.
- `e2e/launch.ts`: `CHROMIUM_SWITCHES` ([[end-to-end-tests]]).
- `src/cli/guard.ts`: the edit guard's temp folders, `tmpdir()` and `/tmp`
  ([[edit-guard]]).

## How it works

**Starting a run**, on your own branch:

```sh
gh workflow run CI --ref <branch>
gh run list --workflow CI --limit 1
```

**The hidden window draws about one frame a second under `xvfb-run`**, as
it does on Windows ([[checks-on-windows]]). A click waits for two frames, so
before #616 each took about 2 s and each mouse step about 1 s, and specs that
add several projects or drag a scrollbar ran out of time: `tab-order` adds
three projects, about 18 clicks. `launchApp` lifts Chromium's frame rate
limit on every system but macOS ([[end-to-end-tests]]), and clicks there now
take 60 to 150 ms.

**The run folder is under `/tmp`.** The runner has no `TMPDIR`, so
`tmpdir()` is `/tmp`, and the run folder ([[test-folders]]), with every
test's project in it, is `/tmp/hecaton-run-XXXXXX`. On the Mac it is under
`/var/folders`. So code that allows `/tmp`, as the edit guard always does,
allows every test folder on the runner, whatever `TMPDIR` a test gives it
([[edit-guard]], Gotchas).

**Keep awake is hidden on Linux** ([[keep-awake]]), so its specs make it
available with `HECATON_E2E_KEEP_AWAKE` and test it against the fake
`caffeinate` ([[end-to-end-tests]]).

**Reading a failed run.** `gh run download <run-id>` fetches the artifact of
each part that failed. A failed test keeps its trace,
`test-results/<test>/trace.zip`. Without the Playwright UI, unzip it and read
`test.trace`: one JSON event per line, where a `before` and an `after` with
the same `callId` are one step, so the `before`'s `startTime` and the
`after`'s `endTime` time it. That is how #616 found every click in seven
specs taking about 2 s, the same in each: slow frames, not the window's size.

## Decisions

- 2027-01-01 (#616): the seven specs that timed out were fixed by the frame
  rate, not by the screen `xvfb-run` gives, and `ci.yml` stays as it was.
  The traces showed every click at about 2 s in all seven, which pointed at
  frames, not at where things sat on the screen. Ruled out: a larger
  `xvfb-run` screen, the issue's first lead, and any change that makes a
  test depend on the window's size ([[measuring-the-window]]).

## Gotchas

- **Never start it on `main`.** The Main healthy gate reads the newest run
  of any workflow on the default branch ([[merge-gates]]), so a red run there
  closes that gate for every team in the app until a green one follows.
- **A spec that passes on the Mac can fail only on the runner**, from one of
  the differences above, or from timing the runner's speed brings out, as
  #616 found in `e2e/questions.spec.ts` ([[question-wait]]). Read the trace
  before you change the spec.
- **A failure from the run folder under `/tmp` can be shown on the Mac:** run
  the spec with `TMPDIR` set to a folder you made under `/tmp`, such as
  `TMPDIR=/tmp/hecaton-616-probe npx playwright test e2e/keep-in-checkout.spec.ts`,
  as #616 did to see the guard test fail first. The frame rate cannot be
  shown on the Mac, where the hidden window already draws about 60 frames a
  second, so the runner's trace is the evidence.

## Known debt

Nothing yet.
