---
title: How the edit guard reads a path
summary: How the edit guard resolves an edited path and its allowed folders part by part from their root, links and `..` included, on macOS, Linux and Windows, when a path is inside a folder, and the gaps it leaves.
updated: 2027-01-01
---

## What it does

The edit guard ([[edit-guard]]) decides by where an edit really lands, not
by how its path is written. It resolves the edited path as the system would,
links and `..` included, resolves each allowed folder the same way, and
allows the edit when the path is inside one of them. So a link out of the
checkout counts where it leads, and the path the agent and the timeline see
is the resolved one.

It reads a path by the rules of the system it runs on: from `/` on macOS and
Linux, from a drive on Windows, where `\` and `/` both end a part (#563).

## Where the code is

- `src/cli/guard-decision.ts`:
  - `resolvedPath(path, cwd, realPath, paths)`: the path resolved.
  - `isInside(path, folder, paths)`, private: whether a resolved path is the
    folder or under it.
  - `guardDecision`, which resolves the edited path and each allowed folder
    with them ([[edit-guard]]).
  - `RealPath`: the type of the function that gives a path's real path, or
    null when there is none.
- `src/cli/guard.ts`: `realPath`, the guard's `RealPath`, with
  `realpathSync.native`; and `main`, which gives the allowed folders.
- Tests: in `src/cli/guard-decision.test.ts`, "resolvedPath (#300)", and
  "guardDecision on Windows (#563)", which passes `win32` against a file
  system (`windowsRealPath`) that finds a path in any case and gives back its
  real one, as `realpathSync.native` does on Windows. `test/guard-cli.test.ts`
  runs the built guard against real folders and a real link.

## How it works

**Part by part from the root.** A relative path is first read from `cwd`,
the session's folder from the hook's JSON. The root is the one `parse`
gives: `/` on macOS and Linux, and on Windows the drive, `C:\` or `C:/`, or
`\\server\share\`. From the root, `resolvedPath` takes the path a part at a
time:

- an empty part and `.` are skipped;
- `..` goes to the folder above with `dirname`, which never climbs past the
  root: `dirname` of `C:\` is `C:\`;
- any other part is joined on, and replaced by its real path, so a `..`
  after a link leaves the folder the link points to;
- from the first part that does not exist, the rest is read as written,
  with `resolve`, so a new file or folder gets a path too.

A part ends at `/`, and on Windows at `\` too, so `C:/code/app` and
`C:\code\app` are the same path there. On macOS and Linux a `\` is part of a
name.

**The allowed folders** are resolved the same way, from `/`, so `/tmp` is
`/private/tmp` on macOS. They are the team's checkout, the temp folders and
`~/.claude` ([[edit-guard]]).

**Inside.** A path is inside a folder when `relative` from the folder to it
is empty, or does not climb out with `..` and is not a full path. So a
sibling whose name starts with the checkout's, such as `hecaton-10` next to
`hecaton-1`, is outside, and so is a path on another drive, for which
`relative` gives the full path back.

**The path rules are passed in.** `resolvedPath` and `guardDecision` take
them as their last parameter, `paths`, which the guard leaves to the
system's own from `node:path` and a test sets to `win32` or `posix`
([[full-paths]]). So the Windows rules are unit tested on the Mac.

## Decisions

- 2026-12-21 (#300): the path is resolved part by part from the root, and
  the resolved path is the one shown. Ruled out: `path.resolve`, which reads
  `<checkout>/link/../x` as inside.
- 2026-12-28 (#563): `resolvedPath` starts from the root `parse` gives and,
  on Windows, ends a part at `\` as well as `/`, with the path rules
  passed in ([[full-paths]]). Ruled out: keeping the split on `/` from `/`,
  which read `C:\code\app\a.ts` as the one name `\C:\code\app\a.ts` under
  `/`, so every edit on Windows would have been refused, even inside the
  checkout. `editOf` kept the system's own `isAbsolute` for `cwd`, which is
  right on each system.

## Gotchas

- **On Windows the guard relies on `win32.relative` ignoring case.** A part
  that exists comes back in its real case from `realpathSync.native`, but
  from the first part that does not exist the rest is kept as written. So a
  new file in `c:\CODE\...` under the checkout `C:\code\...` can keep its
  other case, and is still inside only because `relative` ignores case
  there. A check that compares the strings itself would refuse it.
- **A test of the guard passes its path rules,** `posix` or `win32`, as the
  #300 cases of `guard-decision.test.ts` do. With none it takes the system's
  own, and a PC reads POSIX data the Windows way, `/tmp/a/../b` as `\tmp\b`
  on the current drive ([[tests-on-windows]]).

## Known debt

- 2026-12-28 (#571): on Windows, the guard's `/tmp` (in `main` in
  `src/cli/guard.ts`) resolves to `\tmp` on the current drive, such as
  `C:\tmp`, so edits there are allowed. Harmless. Passing `/tmp` only on
  macOS and Linux would close it.
- 2026-12-28 (#571): `resolvedPath` reads a drive-relative path such as
  `C:foo` from the session's `cwd`, where Windows reads it from drive C's own
  current folder, which differs when the session runs on another drive.
  Claude Code's edit tools take full paths, so this needs a crafted path,
  like the gaps of #514 below.
- 2026-12-21 (#514): two gaps in `resolvedPath`, both confirmed against
  `guardDecision`. Once a part of the path does not exist, the rest is read
  as written, so `<checkout>/missing/../link-out/x` is allowed, although
  `link-out` leads outside. And a dangling link in the checkout that points
  outside is allowed, because `realpath` fails on it. Each needs a crafted
  path or a planted link, and shell commands are not guarded anyway, so
  neither weakens the guard against a slip. Resolving on after a missing part
  (`resolved = real ?? next`) and reading a dangling link with
  `readlinkSync` would close both.
