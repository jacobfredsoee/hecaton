---
title: Recording notifications
summary: How an app the end-to-end tests launch keeps its system notifications and Dock badge off your screen by itself, how a spec reads what the app would have shown and clicks a notification with `recordNotifications`, and how to check on Windows that a run showed no toast.
updated: 2027-01-01
---

## What it does

An app the end-to-end tests launch shows no system notification and sets no
Dock badge: it silences both itself, so a spec is quiet without calling
anything. A spec that wants to read or click what the app would have shown
calls `recordNotifications`, which puts a recorder in their place. It is one
of the helpers the specs share ([[end-to-end-helpers]]).

## Where the code is

- `e2e/launch.ts`: `recordNotifications(app)`, next to `launchApp`. It
  returns a function that reads what it has recorded so far, a `Recorded`:
  each notification's `title` and `body`, and each badge count, in order. It
  keeps the notifications shown in the app as `globalThis.shown`, so a test
  can click one (#322).
- `src/main/platform/notifier.ts`: `electronNotifier`, what the app notifies
  with ([[notifications]]), and `silenceNotifications`, which replaces the
  Electron calls it makes.
- `src/main/index.ts`: calls `silenceNotifications` near the top, when
  `launchedByTest()` (`src/main/window.ts`, [[end-to-end-tests]]).
- `e2e/app.spec.ts`: the test that a launched app is quiet with nothing
  called (#581).

## How it works

**The app silences itself (#581).** When a test launched it,
`silenceNotifications` makes `Notification.prototype.show` and
`app.setBadgeCount` do nothing. That happens as `src/main/index.ts` loads,
before anything can notify, and in every process started with
`HECATON_E2E=1`, so also in one that `startAgain` starts and in an app a spec
restarts. The installed app and `npm run dev` notify as always.

**`recordNotifications` records on top of that.** It replaces the same calls
again, once the app has started. Four specs call it, each right after
`launchApp`, before anything they check can notify:

- Reading what is recorded: `e2e/needs.spec.ts` and `e2e/questions.spec.ts`
  check the notifications and the badge counts, and `e2e/agent-name.spec.ts`
  the notifications. `e2e/flow.spec.ts` maps them to their bodies at the
  call, as its assertion compares bodies.
- Clicking a notification the app showed:
  `globalThis.shown[0]?.emit('click')` inside `app.evaluate`, as in
  `e2e/needs.spec.ts` and `e2e/questions.spec.ts`. The app then opens that
  agent's terminal.

## Decisions

- 2026-12-16 (#322): the system notifications and the Dock badge are
  recorded in one place, `recordNotifications` in `e2e/launch.ts`, next to
  `launchApp`, which every spec already imports. It is the recorder
  `e2e/needs.spec.ts` had, the widest of the copies: titles, bodies, badge
  counts and the shown notifications for a click. It has one shape: a spec
  that needs only the bodies maps them at the call. Ruled out: the copies in
  `needs`, `questions` and `flow`, and the no-op `show` of `activity`, which
  had to change together with how the app shows a notification; a "bodies
  only" or "record nothing" option; and a `clickNotification` helper while
  the click is written in two specs.
- 2027-01-01 (#581): the app silences itself when a test launched it, in one
  place, since specs that missed a call showed real toasts on a Windows PC.
  It replaces Electron's calls and not `electronNotifier`, so the specs still
  run the real notifier and the recorder still works. Ruled out: a call in
  each spec, a list with no end; a call from `launchApp`, which comes after
  the app has started and could miss an early notification; and a silent
  notifier in place of `electronNotifier`, which would leave
  `recordNotifications` nothing to record.

## Gotchas

- `silenceNotifications` and `recordNotifications` replace exactly what
  `electronNotifier` calls: the notification's `show()` and
  `app.setBadgeCount`. The recorder also makes the
  `Notification.isSupported()` guard return true. When the notifier calls
  something else, both have to change with it, or notifications from the
  tests reach your screen and are not recorded.
- A spec does not need `recordNotifications` to be quiet. Call it only to
  read or click what the app would have shown.
- **To check that a run showed no toast on a Windows PC**, without watching
  the screen, compare the toasts Windows holds before and after it. They are
  in `%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db`, a
  SQLite file: copy it with its `-wal` and `-shm` files, and look at the
  count and the newest id of the `toast` rows of the handler
  `electron.app.Electron`. A full `npm run e2e` left both unchanged on
  2027-01-01 (#581).
- A toast from an app run from the source folder is headed "Electron".
  Clicking one left by a test opened Electron's default welcome page,
  probably because Windows starts the bare `electron.exe` once the app that
  showed it has closed (inferred, not checked, #581).

## Known debt

- 2026-12-16 (#342): the click on a shown notification,
  `globalThis.shown[0]?.emit('click')` with its cast, is written in
  `e2e/needs.spec.ts` and `e2e/questions.spec.ts`. Two copies, fine. A third
  becomes a `tech-debt` issue for a small `clickNotification(app)` next to
  `recordNotifications`.
- 2027-01-01 (#591): the test in `e2e/app.spec.ts` that a launched app is
  quiet waits a fixed 2 seconds on every run, to show that no `show` event
  comes.
- 2027-01-01 (#591): the badge half of that test can fail only where Electron
  supports a badge count ([[notifications]]).
