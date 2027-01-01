---
title: Watching a folder
summary: How the app reads a folder again after a change and on a poll, the one helper for it in the platform module, the two safeguards it always has, and who uses it.
updated: 2027-01-01
---

## What it does

Four services read a folder of files that someone else writes: the names
sessions give themselves ([[chat-names]]), the usage snapshots ([[usage-bar]]),
your own role files ([[roles]]) and the project role files in each repo of
a project with the role files projects loaded ([[project-roles]],
[[reading-role-packs]]). Each reads the folder again a moment after a
change, so a new file shows at once, and again on a poll, because the file
system does not always give notice. One helper, `watchFolder`, does both
for all four, so they cannot drift apart again (#375).

## Where the code is

- `src/main/platform/watch.ts`: `watchFolder(dir, onChange, timing)` and the
  type `WatchTiming` (`debounceMs`, `pollMs`). It returns the function that
  ends both. It is imported from that file; `src/main/platform/index.ts` does
  not re-export it, as it holds only what `src/main/index.ts` takes
  ([[architecture]]).
- Its callers: `ChatNameWatcher` in `src/main/sessions/chat-names.ts`,
  `UsageService` in `src/main/usage/service.ts`, `RoleLibrary` in
  `src/main/roles/loader.ts`, and `ProjectRoleLibrary` in
  `src/main/roles/project-roles.ts`, once per repo (#533) and once per
  role file a project loaded, on that file's folder, so two loaded files
  in one folder watch it twice (#600, [[reading-role-packs]]).
- Tests: `src/main/platform/watch.test.ts`. The services' own tests, such as
  `chat-names.test.ts`, `service.test.ts` and `loader.test.ts`, run through
  the helper unchanged.

## How it works

- **A burst is one call.** Each change the file system reports restarts a
  timer of `debounceMs`, and `onChange` is called when it runs out, so a save
  that reports several changes is read once.
- **The poll calls `onChange` every `pollMs`, whatever happens.** It is the
  fallback when the system reports nothing, such as an editor that saves by
  renaming a file.
- **Two safeguards, always.** The helper listens for the watcher's `error`
  event and ignores it, and it catches a `watch()` that throws. In both cases
  the poll goes on and does the work. Before the helper, the usage service
  had no `error` listener, so a watcher error would have been thrown in the
  main process, and the role library did not survive a `watch()` that threw.
- **The caller says how long and how often, and what to read.** The timings
  are `100 ms` and `10 s` for chat names, `200 ms` and `15 s` for usage, and
  `100 ms` and `5 s` for your roles, for project roles and for role
  packs. The poll is an
  option of all four services, and the delay of both role libraries is one
  too, so tests can shorten them.
- **Stopping ends all three:** the poll, a change that is waiting, and the
  watcher. `ChatNameWatcher.stop()` sets its `stopped` flag first, so a read
  that is already running ends quietly.
- **The helper does not read.** It never overlaps or orders reads. A caller
  that must not overlap them, such as `ChatNameWatcher`, does that itself.

## Decisions

- 2026-12-17 (#375): watching a folder is one function in a new file,
  `src/main/platform/watch.ts`, where three services each had a copy that had
  drifted. It is not in `platform/files.ts`, which holds the private files, the data
  files and `fileExists`, and none of them watches anything.
  It has only the two timings as options. `RoleLibrary.start()` therefore no
  longer rejects when `watch()` throws; its only caller, `src/main/index.ts`,
  creates the folder first and already catches a rejection. Ruled out: a
  helper with more options, such as one for the error or the fallback, since
  the two safeguards should never be off; and keeping the copies, which had
  already drifted once.
- The poll and the watcher start together inside the helper. Before, two of
  the services started the poll first and the role library the watcher
  first. It makes no difference to what you see.

## Gotchas

- The helper is for a folder. `followEventLog` in `src/main/events/log.ts`
  watches one log file and still calls `fs.watch` itself: a different job
  (see Known debt on [[event-log]]).
- A test of the helper over the real file system cannot be exact, because
  how soon the system reports a change differs. `watch.test.ts` tests the
  debounce, the poll, the error and the throw over a fake `fs.watch`, made
  with `vi.doMock('node:fs')`, and has one test on a real folder that
  rewrites a file every 25 ms until it is heard. A new test of the timing goes
  over the fake.

## Known debt

- 2026-12-17 (#440): the real-folder test in
  `src/main/platform/watch.test.ts` waits up to 5 seconds for the system to
  report a write. It rewrites the file every 25 ms until it does, which
  should keep it steady, but it is the one test of the helper that depends on
  the system's timing.
