---
title: Keep awake
summary: How the keep-awake toggle keeps the Mac from sleeping with `caffeinate`, and how it is kept across a restart.
updated: 2026-12-15
---

## What it does

The keep-awake toggle (#114) keeps the Mac from going to sleep while it is
idle, so agents keep working while you are away. On, the app runs
`caffeinate`; off, it stops it. It is one toggle for the whole app, not one
per project, and it is on again after a restart if it was on when the app
quit. It works on macOS only: elsewhere the toggle is hidden and nothing
starts.

The toggle in the window, its cup and its tooltip are in
[`docs/design.md`](../design.md#16-the-window), section 16, until #274 moves
them here.

## Where the code is

- `src/main/platform/keep-awake.ts`: `caffeinateStarter` finds `caffeinate`
  on the command `PATH` and starts it with `caffeinateArgs(pid)`, an argument
  array; `startAwakeProcess` runs it with no input or output;
  `keepAwakeSupported` is true on macOS only. Other systems can come later
  behind the same `AwakeStarter`.
- `src/main/keep-awake/service.ts`: `KeepAwakeService` holds the state, reads
  and writes `keep-awake.json`, and decides at start with the pure
  `startsOnLaunch`.
- `src/shared/keep-awake.ts`: `KeepAwakeView`, what the window draws:
  `supported`, `on` and `problem`.
- `src/main/index.ts`: creates the service, loads it without waiting, and
  calls `quit()` on `will-quit`. `keepAwakeAvailable` lets an end-to-end test
  say whether the computer can be kept awake.
- Tests: `src/main/platform/keep-awake.test.ts`,
  `src/main/keep-awake/service.test.ts`, `e2e/keep-awake.spec.ts`, and the
  fake `test/fakes/bin/caffeinate`.

## How it works

**The process.** On, the app runs `caffeinate -i -w <the app's process id>`,
and nothing else starts or stops it.

- `-i` stops the Mac from going to sleep when it is idle. The display can
  still turn off and lock, and closing the lid still puts it to sleep.
- `-w` makes it end by itself when the app's process ends, so a crash or a
  forced quit never leaves the Mac kept awake.

**The state.** `KeepAwakeService` says on only once the process runs. The
window sends on or off and draws what comes back. Turning on and off run one
after another, in the order asked for.

- It cannot start: the toggle stays off, with "Could not keep this Mac awake:"
  and the reason.
- It ends without being stopped: the toggle turns off, with "Turned off:
  caffeinate ended with code 1." or the signal that ended it.
- Off, the app stops it first, so its exit is not taken for it ending by
  itself.

**Across a restart.** `keep-awake.json` is `{ "version": 1, "on": true }`,
written atomically ([[data-on-disk]]). It says what the toggle shows, and
changes when you turn it on or off, when `caffeinate` ends by itself, and
when it cannot start. A quit is the exception: `quit()` ends the process and
leaves the file as it is, so a toggle that was on when the app quit is turned
on again when it starts. No file is off. At start, `startsOnLaunch` turns it
on only if the file says on and the computer can be kept awake.

## Decisions

Nothing yet.

## Gotchas

- The window hears of a change even when saving the file fails, such as on a
  full disk: the toggle shows whether the process runs, whatever the file
  says. The change still fails.
- At start the app does not wait for the toggle: it turns on in the window
  once `caffeinate` runs.
- End-to-end tests set `HECATON_E2E_KEEP_AWAKE` to `1` or `0`, so a run on
  any system turns the toggle on and off against the fake `caffeinate`. It
  is read only when the app was launched by a test.

## Known debt

- 2026-12-15 (#289): line 7 of the opening comment of
  `src/main/keep-awake/service.ts` is the one word "atomically.", left from
  a rewrap.
