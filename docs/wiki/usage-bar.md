---
title: The usage bars
summary: The two bars at the top of the window that show how much of the subscription's session and weekly limits is used, where their figures come from, what they show when the figures are missing, old or past their reset, and when a window counts as used up.
updated: 2026-12-22
---

## What it does

At the right end of the strip, before **Settings** ([[project-tabs]]), two bars
show how much of the subscription's limits is used, like claude.ai's usage
page: **Session**, the five-hour window, and **Week** (#28). Each has its
percent and a tick for how far through the window the clock is, so it is
plain whether use runs ahead of it. Its tooltip, and its name for a screen
reader, say it in full, with when the window resets: "Current session: 42%
used, resets at 19:00", "This week: 18% used, resets Monday 12:00".

The figures come from the status line command every session the app starts
gets, and from nothing else. What was checked by hand about that command
and its JSON is on [[claude-code-status-line]].

## Where the code is

- `src/cli/statusline.ts`: the status line command. `statusLineCommandLine`
  in `src/main/events/command.ts` is its command line, and `startArgs` in
  `src/main/sessions/claude.ts` gives it to every session with `--settings`.
- `src/main/usage/service.ts`: `UsageService`, which reads the snapshots in
  the usage folder and sends the view on, and `usedUpUntil` (#518).
  `src/main/usage/view.ts`: `usageView`, `newestSnapshot`, `usedUpUntil`
  and `STALE_AFTER_MS`.
- `src/main/index.ts` gives `UsageService.usedUpUntil` to `PairService` as
  `PairServiceOptions.usedUpUntil`.
- `src/shared/usage.ts`: `UsageView` and `UsageWindowView`, whose `short` is
  the name the bar draws (#380).
- `src/renderer/src/usage/UsageBar.tsx`: `UsageBar` and `UsageMeter`.
  `UsageBar` follows the view with `useMainView` ([[architecture]]).
  `ProjectTabs.tsx` places it before **Settings**. Its styles are `.usage`,
  `.usage-meter`, `.usage-fill` and `.usage-tick`.
- IPC: `usage.get` and the event `usage.changed`.
- Tests: `view.test.ts` and `service.test.ts` in `src/main/usage/`, and
  `src/main/sessions/claude.test.ts`; end to end, `e2e/usage.spec.ts`.

## How it works

**The snapshots.** Every session the app starts gets the status line command
through `--settings` on the command line, so your own settings files are not
touched. Claude Code pipes it the session's state as JSON, and it keeps the
five-hour and seven-day windows of `rate_limits`, the model and effort the
session runs ([[models-and-effort]]), and the time, in
`usage/<session-id>.json` ([[data-on-disk]]), written atomically, and
prints one short line.

**The newest wins.** The limits belong to the account, so the newest
snapshot from any session wins, the newest with at least one window in it.
`UsageService` watches the usage folder with `watchFolder`
([[watching-a-folder]]): it reads it 200 ms after a change and every 15
seconds in case the file system gives no notice, and deletes snapshots older than eight days. Snapshots outlive a restart, so
the bars show at once.

**What the bars show.** The pure `usageView` turns the newest snapshot and
the time into the bars:

- No data yet: "Usage shows once a session has answered."
- Figures more than five minutes old: "as of 14:32" after the bars.
- A window whose reset time has passed: shown as "reset", not its old figure.
- A window missing from the data: "none".

Each bar shows its short name, which the main process sends as
`UsageWindowView.short` ("Session" or "Week", set in `windowView`), its fill with the tick, and its value: the
percent, "reset" or "none". The reset time is in its tooltip and its
accessible name only.

**Used up (#518).** The pure `usedUpUntil` reads the same newest snapshot:
while its five-hour or seven-day window is at 100% or more and its reset is
still ahead, it gives that reset in milliseconds, the later of the two when
both are. With no figures, or with that window missing from the snapshot,
nothing counts as used up, and it gives null. `UsageService.usedUpUntil()`
asks it with the newest snapshot it last read and the time now. A team's
line that tells an agent whose turn broke off to continue waits for that
reset, since it would fail on the limit again ([[interrupted-agents]]).

## Decisions

- 2026-12-12 (#28): the status line JSON is the only source of the figures.
  No token or credential is read or stored. Ruled out: the usage endpoint
  behind Claude Code's `/usage` and the stored login; and a per-model or
  "Claude Code" bar, since that data is not in a documented place.

## Gotchas

- `newestSnapshot` takes the newest snapshot that has a window. If it lacks
  the other window, that bar shows "none", even when an older snapshot has a
  figure for it.
- The bars show "Session" and "Week", but their accessible names start
  "Current session" and "This week". The end-to-end tests find the bars by
  those names.
- A test that needs both bars at once, with no session and no status line,
  writes a snapshot into its own data folder before it launches the app:
  `usage/<any name>.json` with `capturedAt` (milliseconds), and `fiveHour`
  and `sevenDay`, each with `usedPercentage` and `resetsAt` (seconds), as
  the right-end test in `e2e/project-tabs.spec.ts` does (#485). Snapshots
  outlive a restart, so the bars show at once.

## Known debt

Nothing yet.
