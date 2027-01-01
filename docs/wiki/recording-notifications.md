---
title: Recording notifications
summary: How an end-to-end spec keeps the system notifications and the Dock badge off your screen with `recordNotifications`, reads what the app showed and clicks a notification, and the specs that do not call it yet.
updated: 2027-01-01
---

## What it does

A spec in which something needs you makes the app show a system
notification and set the Dock badge, although its window is never shown
([[end-to-end-tests]]). `recordNotifications` replaces both inside the
launched app with a recorder, so none reaches your screen, and lets the spec
read and click what the app showed. It is one of the helpers the specs share
([[end-to-end-helpers]]).

## Where the code is

- `e2e/launch.ts`: `recordNotifications(app)`, next to `launchApp`. It
  returns a function that reads what it has recorded so far, a `Recorded`:
  each notification's `title` and `body`, and each badge count, in order. It
  keeps the notifications shown in the app as `globalThis.shown`, so a test
  can click one (#322).
- `src/main/platform/notifier.ts`: `electronNotifier`, what the recorder
  replaces.

## How it works

**Four specs call `recordNotifications`**, each right after `launchApp`,
before anything can notify, and use it in one of three ways, each at the
call. Other specs make something need you without it, and show real
notifications (Gotchas, Known debt).

- Reading what is recorded: `e2e/needs.spec.ts` and `e2e/questions.spec.ts`
  check the notifications and the badge counts. `e2e/flow.spec.ts` maps them
  to their bodies at the call, as its assertion compares bodies.
- Ignoring what is recorded: `e2e/activity.spec.ts` calls it only to keep
  the notifications and the Dock badge off your screen.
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
  that needs only the bodies maps them at the call, and one that needs
  nothing ignores the result, as with `typedByRole`. Ruled out: the copies in
  `needs`, `questions` and `flow`, and the no-op `show` of `activity`, which
  had to change together with how the app shows a notification; a "bodies
  only" or "record nothing" option; and a `clickNotification` helper while
  the click is written in two specs.

## Gotchas

- `recordNotifications` replaces exactly what the app calls to notify you,
  `electronNotifier` in `src/main/platform/notifier.ts`: the
  `Notification.isSupported()` guard, which it makes return true, the
  notification's `show()`, and `app.setBadgeCount`. When the notifier calls
  something else, the recorder has to change with it, or the notifications
  are no longer recorded and reach your screen.
- A spec that does not call `recordNotifications` shows real system
  notifications, and sets the real Dock badge, whenever something needs you,
  although its window is never shown ([[end-to-end-tests]]). The app uses
  `electronNotifier` when a test launched it too (`src/main/index.ts`), and
  nothing in `launchApp` replaces it. Most specs in which something needs
  you do not call the recorder yet (Known debt). `e2e/activity.spec.ts` used
  to replace only `show`, so it set the real Dock badge (#322).
- **On a Windows PC these notifications are toasts headed "Electron"**, with
  test data in them, as seen during `npm run e2e` on 2027-01-01 (#572).
  Clicking one opened Electron's default welcome page, probably because
  Windows starts the bare `electron.exe` (inferred, not checked). On the Mac
  Jacob has seen none, only the test app listed as open for a second, without
  taking focus.

## Known debt

- 2026-12-16 (#342): the click on a shown notification,
  `globalThis.shown[0]?.emit('click')` with its cast, is written in
  `e2e/needs.spec.ts` and `e2e/questions.spec.ts`. Two copies, fine. A third
  becomes a `tech-debt` issue for a small `clickNotification(app)` next to
  `recordNotifications`.
- 2026-12-16 (#342): specs in which something needs you and that do not
  call `recordNotifications` show real system notifications and set the real
  Dock badge: `e2e/strip.spec.ts`, `e2e/round-limit.spec.ts`,
  `e2e/taskmaster.spec.ts`, `e2e/answer.spec.ts` and `e2e/clarify.spec.ts`
  report `needs-you` or leave a taskmaster that needs you,
  `e2e/approved.spec.ts` has a pair ready to merge, and `e2e/stuck.spec.ts`
  a stuck pair. The list may not be whole: a pair ready to merge with
  auto-merge off needs you in other specs too. Filed as #581, which asks
  for one place that silences every app the tests start.
- 2026-12-16 (#342): `e2e/activity.spec.ts` builds notifications that it
  never reads, and the recorder's `shown` and the notifier's own `shown` set
  both keep them until the app closes. Harmless in a test.
