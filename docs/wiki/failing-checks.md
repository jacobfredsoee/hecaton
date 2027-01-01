---
title: Failing checks
summary: How to tell a test that fails on `main`, on a Mac under load or on one that slept from a failure of your own change, when to wait for the load to fall, how to run it on `main` when your brief makes other folders read-only, how to bisect over a fix that is not merged yet, which changes can fail an end-to-end test, the errors that are not a part of any test and fail an end-to-end run, the git error a passing unit run prints, and the specs that failed under load.
updated: 2027-01-01
---

## What it does

There is no CI on GitHub (#158), so the pre-PR checks ([[glossary]]) on
your own Mac are the only gate ([[testing]]). A test that fails there is not
always yours: `main` can be red, and a Mac under load or one that slept fails
tests your change does not touch. This page says how to tell, before you
change code or bisect.

## Where the code is

- `e2e/launch.ts`: `launchApp`, whose wait for the window,
  `app.firstWindow()`, is where a launch under load times out
  ([[end-to-end-tests]]).
- `playwright.config.ts`: the 30-second limit of a test, and the three
  workers.
- `test/global-setup.ts`: the teardown that fails a run that left temporary
  folders behind ([[test-folders]]).

## How it works

- **Check a failing test against `main` before you treat it as yours.** With
  no CI, a test that breaks on `main` stays red until someone runs the checks,
  and then it fails the pre-PR checks of every pull request. First look under
  Known debt below and in the open issues for the test's file name: a known
  red test is there. If it is not, run it alone on `origin/main`, in a
  scratch worktree of its own:
  `npm ci && npm run build && npx playwright test e2e/<file>.spec.ts`.
  An end-to-end test can pass on `main` on one screen and fail on another
  ([[measuring-the-window]]), so say which display the run
  used, such as an external 1920 x 1080 monitor, and do not take a pass on
  your screen as proof that `main` is green.
- **A Mac under load fails tests that pass on `main` when it is quiet.** In
  a full `npm run e2e` it shows as timeouts in
  `electronApplication.firstWindow` while specs your change does not touch
  launch the app, often with the teardown's "The tests left temporary
  folders behind" error at the end ([[test-folders]]), as in the first run
  of #501's checks at a load average of 34 to 45. Look at the load average
  (`uptime`), and run the failed specs again on their own, with
  `--repeat-each 3`, before you trust a failure, and above all before you
  bisect. #500's text says load made a bisect blame 58283ba. Load did not:
  every step of that bisect failed at `git remote add origin` because of
  `GIT_DIR` ([[testing]], #508).
- **On a Windows PC** full end-to-end runs have failed a few specs, different
  ones each time, with no cause found yet: see Known debt and the gotchas in
  [[checks-on-windows]].
- **On the CI workflow's Linux runner** a spec can fail that passes on the
  Mac, from what is different there. How to tell, and how to read a run's
  traces without the Playwright UI, is on [[checks-on-linux]].
- **At a load average of a few hundred, running again alone does not help;
  waiting does.** During #544's checks, other sessions' iOS simulators and
  Android emulators drove it to 268 to 594 on 12 cores. Single unit tests
  took 13 to 17 minutes and timed out, the git-heavy ones failed (the
  `service`, `slots`, `version`, `handlers`, `request-args`, `agents` and
  `claude` tests), and 53 of 146 end-to-end specs failed over 3.5 hours.
  The failed files run again alone failed the same way. Wait until the
  5-minute load average in `uptime` is below twice the core count
  (`sysctl -n hw.ncpu`), then run everything: on #544 it all passed, 3179
  unit tests and 146 end-to-end tests in 3.9 minutes.
- **A failure that comes only with load can still be a real bug** that load
  brings out: #500's scrollbar test failed only on a busy Mac, and the app
  was wrong ([[hidden-terminals]]). When the failure shows a symptom the app
  could have, find the order of events it needs and force that order in a
  scratch copy of the test: CPU throttling and a load average of 26 did not
  bring #500 out, and the forced order did every time.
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
- **To run `git bisect run` over a fix that is not merged yet**, as #508's
  check did, run it in your own checkout over local empty commits placed
  after the fix (`git commit --allow-empty`), so every commit it checks out
  holds the fix. "Passes on `main`" cannot be checked before the merge.
  Never push those commits: take them off first, such as with
  `git reset --keep <the fix's commit>`.
- A change only to unit test files (`*.test.ts` and `*.test.tsx`) is not in
  the build, and no end-to-end test imports one, so it cannot make an
  end-to-end test fail. Nor can a change only to TypeScript types, such as a
  field of an interface made required, as #595 did to `StuckInput.hold`: the
  build (`electron-vite build`) strips the types one file at a time without
  checking them (`isolatedModules` in `tsconfig.base.json`), so the
  JavaScript it makes is the same. The repo has no `enum`, the one kind of
  type the build would turn into code. `npm run typecheck` is the check that
  reads such a change. A change to `e2e/`, `test/helpers/`, `test/fakes/` or
  `test/global-setup.ts` can: the specs import `test/helpers/fakes.ts` and
  `test/helpers/git.ts`, run the programs in `test/fakes/bin/`, and run under
  the global setup.

## Decisions

Nothing yet.

## Gotchas

- **A Mac that sleeps stalls the checks.** In a background session the Mac
  can go to sleep while the checks run, and wake only for short dark-wake
  windows. The run then fails with timeouts only, in different tests each
  time and in specs the change did not touch: a test that takes seconds
  reports 10 minutes or more, such as about 1,000 seconds against a
  30-second limit. `pmset -g log` shows "Sleep" and "DarkWake" lines across
  the run. It cost three runs on #213 and three on #276. `caffeinate -i`,
  which is what keep awake runs ([[keep-awake]]), does not stop it. On #213,
  `caffeinate -s -i <the checks>` on AC power kept the Mac awake and the run
  passed, but `-s` holds only on AC power. On #276 the Mac was on battery
  with its lid closed, and then it sleeps whatever an agent runs, so running
  the checks again does not help until it is on power or its lid is open.
  Before you chase a timeout in a spec you did not change, look at the log.
- **"N errors were not a part of any test" fails `npm run e2e`**, also when
  every test passed. Playwright prints it under the summary for the errors it
  could not give to a test, and marks the run failed, so it exits 1 and the
  checks did not pass. Such an error comes from the global teardown, such as
  "The tests left temporary folders behind" ([[test-folders]]); from a
  worker's teardown, where Playwright closes an app a test left open, and
  `removeOwn` in `launchApp` (`e2e/launch.ts`) then removes what that launch
  made on the app's `close` event; or from an uncaught exception or
  unhandled rejection in a worker between tests (`unhandledError` in
  Playwright's `lib/worker/workerProcessEntry.js`, version 1.66.0). Each is
  printed in full above the summary, with its stack. Read them before you
  run again, and say in the pull request what they were: a rerun without
  them passes, and nothing else keeps them (Known debt).
- **A passing `npm run test` prints
  `fatal: Not a valid object name <sha>^{commit}`.** It is git's own error
  output from `src/main/checkouts/trial-merge.test.ts`, "fetches the head
  first, so a commit pushed since the last fetch is found", which checks that
  the commit is not there before the fetch. The `git` helper in
  `test/helpers/git.ts` runs git with `execFileSync`, which passes git's
  stderr through. The test passes: read the run's summary, not that line.

## Known debt

- 2027-01-01 (#603): the first `npm run e2e` of #594's checks, on
  `c6e17e6`, ended with "10 errors were not a part of any test", and a rerun
  had none. #594 changed only unit test files, so it did not cause them. The
  pull request does not say what they were, nor whether the 9 of the 152
  end-to-end tests its "143 passed" leaves out were skipped. If they come
  again, record their text here.
- 2026-12-18 (#471): under load, a full `npm run e2e` run times out
  launching the app in specs the change does not touch, which pass when run
  again (How it works): `round-limit`, `scrollbar` and `settings` in #471's
  checks, not caused by #399, nine specs in the first run of #501's,
  several during #500's work, at a load average of 74, and seven in the
  full run of #601's (`questions`, `recover`, `rename`, `stuck`,
  `tab-order`, `talk` and `taskmaster`) at about 9 on 12 cores, with
  other teams running: it comes below twice the core count too.
  If it happens on a quiet Mac, look at the launch in `e2e/launch.ts`
  first.
- 2027-01-01 (#601): #593's worker ran the seven failed specs again on
  their own once, not with `--repeat-each 3` as How it works says. The
  reviewer let it go: the change did not touch them and the failures
  were launch timeouts.
- 2027-01-01 (#617): `e2e/questions.spec.ts`, "a question the taskmaster
  does not answer comes to you after the wait, saying so", gave the Team
  status alert 5 seconds after the notification, and failed now and then
  (#341, and the CI runner in #616). The strip can come up to about 10
  seconds after the notification ([[question-wait]]), so #616 gave it the
  spec's `SLOW`, 30 seconds. That rests on one trace from the runner: it
  passed 12 of 12 on the Mac before the change, so the fix was not seen
  failing first there. If it fails again, look at it here first.
