---
title: Keep awake
summary: How the keep-awake toggle keeps the computer from sleeping, with `caffeinate` on a Mac and Electron's power save blocker on a Windows PC, how it is drawn in the agent bar, its name and tooltip, and how it is kept across a restart.
updated: 2027-01-01
---

## What it does

The keep-awake toggle (#114) keeps the computer from going to sleep while it
is idle, so agents keep working while you are away. On a Mac the app runs
`caffeinate`; on a Windows PC it holds Electron's power save blocker (#461).
Off, it stops either. It is one toggle for the whole app, not one per
project, and it is on again after a restart if it was on when the app quit.
It works on macOS and Windows: elsewhere the toggle is hidden and nothing
starts.

The toggle is a coffee cup at the right end of the agent bar
([[agent-bar]]), drawn like an agent type's icon ([[icons-and-emblems]]). It
is enabled whether or not a project is selected, and off by default.

## Where the code is

- `src/main/platform/keep-awake.ts`. The first three are given the platform,
  which defaults to `process.platform`:
  - `keepAwakeSupported`: true on macOS and Windows.
  - `keepAwakeComputer`: what the toggle calls the computer, `pc` on Windows
    and `mac` everywhere else.
  - `keepAwakeStarter(platform, blocker)`: the one `AwakeStarter` the
    service gets. On Windows it is the private `powerSaveBlockerStarter`, and
    everywhere else `caffeinateStarter`. `blocker` is a `PowerSaveBlocker`,
    just Electron's `start` and `stop`, and defaults to Electron's
    `powerSaveBlocker`, so a test passes a fake.
  - `caffeinateStarter` finds `caffeinate` on the command `PATH` and starts
    it with `caffeinateArgs(pid)`, an argument array, and
    `startAwakeProcess` runs it with no input or output.
  - `AwakeProcess` is what either starter gives back: caffeinate's process,
    or the app's own, which holds the power save blocker.
- `src/main/keep-awake/service.ts`: `KeepAwakeService` holds the state, reads
  and writes `keep-awake.json`, and decides at start with the pure
  `startsOnLaunch`.
- `src/shared/keep-awake.ts`: `KeepAwakeView`, what the window draws:
  `supported`, `computer`, `on` and `problem`; `KeepAwakeComputer`, `mac` or
  `pc`, and `KEEP_AWAKE_COMPUTER_NAMES`, "Mac" or "PC" in the text;
  `KEEP_AWAKE_NAMES`, `keepAwakeTooltip`, and the cup,
  `KEEP_AWAKE_EMBLEMS`, `KEEP_AWAKE_CUP_PAINT` and `STEAM`.
- `src/renderer/src/keep-awake/`: `KeepAwakeToggle` and `KeepAwakeButton`,
  drawn with `EmblemButton`, and `useKeepAwake`, which follows the view
  with `useMainView` ([[architecture]]), `keepAwake.get` then
  `keepAwake.changed`, and asks for on or off with `keepAwake.set`, one at a time with
  `useOneAtATime` ([[window]], #394).
- `src/main/index.ts`: creates the service with `keepAwakeStarter()` and
  `keepAwakeComputer()`, loads it without waiting, and calls `quit()` on
  `will-quit`. `keepAwakeAvailable` lets an end-to-end test say whether the
  computer can be kept awake.
- Tests: `src/main/platform/keep-awake.test.ts`, which tests the Windows
  path with a fake power save blocker, and the macOS path with an empty
  `PATH`, so `caffeinate` is looked for and not found ([[testing]]);
  `src/main/keep-awake/service.test.ts`, `src/shared/keep-awake.test.ts`,
  `src/renderer/src/keep-awake/KeepAwakeToggle.test.tsx`,
  `e2e/keep-awake.spec.ts`, and the fake `test/fakes/bin/caffeinate`.

## How it works

**On a Mac.** On, the app runs `caffeinate -i -w <the app's process id>`,
and nothing else starts or stops it.

- `-i` stops the Mac from going to sleep when it is idle. The display can
  still turn off and lock, and closing the lid still puts it to sleep.
- `-w` makes it end by itself when the app's process ends, so a crash or a
  forced quit never leaves the Mac kept awake.
- Checked by hand on macOS 26.6 on 2026-12-12, on the built app: turned
  on, `pmset -g assertions` lists `pid <n>(caffeinate):
  PreventUserIdleSystemSleep named: "caffeinate command-line tool"`,
  "caffeinate asserting on behalf of Process ID <the app's>". Turned off,
  after a normal quit, and after `kill -9` of the app, the process and the
  assertion are gone.

**On a Windows PC (#461).** On, the app calls
`powerSaveBlocker.start('prevent-app-suspension')`, and off calls `stop` with
the id it gave. So does `quit()` on `will-quit`.

- `prevent-app-suspension` does what `-i` does: the PC does not go to sleep
  when it is idle, and the display can still turn off.
- The app's own process holds the power save blocker, so it ends with that
  process, as `-w` makes caffeinate do. That is the `pid` of its
  `AwakeProcess`.
- Only stopping it ends it while the app runs, so "Turned off: ..." does not
  happen on Windows.
- Checked on a Windows 11 PC with Hecaton 1.2.5: with the toggle on,
  `powercfg /requests` listed `Hecaton.exe` under
  `EXECUTION`, and before that it listed nothing. Nobody waited for an idle PC
  to stay awake (2027-01-01, #464). The unit tests check the rest.

**The toggle (#114, #141, #154, #172).** A square emblem button the size of
Generalist's, its top in line with it, with no Model or Effort under it: the
appearance switch is there instead ([[colours-and-themes]]). Its picture is
a coffee cup on a saucer, low in the square so the steam has room above it,
with no arms.

- On and off differ in shape, not only in colour. On, the cup is gold and
  full, with wavy lines of steam above it, and the button has a steady
  outline in the accent colour, so on is clear without hovering. Off, the cup
  is grey (`--emblem-grey`) and empty, with no steam, and the button has its
  normal border.
- Off is not dimmed: the tile stays purple, the name cream, and the gold rim
  and glow come on hover, so it reads as something you can click and does
  not look like the agent bar's disabled icons.
- Its name, under the cup, is "Keeping awake" while on and "Keep awake"
  while off. It is the button's accessible name, so what you see is what
  voice control can say (WCAG 2.5.3), and `aria-pressed` says on or off.
- Its tooltip says "Keep this Mac awake: on" or "Keep this Mac awake: off",
  then "Closing the lid still puts it to sleep.", then why it turned off or
  could not start, if it did. On Windows it says "Keep this PC awake: on" or
  "off", and "Closing the lid may still put it to sleep.". The main process
  says which computer it is, in `KeepAwakeView.computer`, and the window
  only looks up the text by it.
- The cup and the name follow what the main process says, not the click, so
  they change when it starts or stops, also when `caffeinate` ends by
  itself. While a change runs they stay as they were, the emblem dims under
  the turning ring, and a second click does nothing.
- Where the computer cannot be kept awake, the toggle is hidden, and the
  appearance switch keeps its place.

**The state.** `KeepAwakeService` says on only once `caffeinate` runs, or
the power save blocker is held. The window sends on or off with
`keepAwake.set` and draws what `keepAwake.changed` says, which the service
sends before it answers. The answer only ends the busy state. Turning on and
off run one after another, in the order asked for.

- It cannot start: the toggle stays off, with "Could not keep this Mac
  awake:", or "this PC" on Windows, and the reason.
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

- 2026-12-13 (#172): the name says the state, "Keeping awake" while on.
  Ruled out: #141's one name, "Keep awake", on and off.
- 2026-12-13 (#154): off, the cup is grey and empty, and on, gold, full and
  steaming. Ruled out: #141's cream cup, on and off, which kept off in full
  colour so it would not look like a disabled button; the grey cup on an
  undimmed purple tile does that now.
- 2026-12-17 (#365): the toggle draws only what `keepAwake.changed` says,
  and the answer to `keepAwake.set` only ends the busy state, since
  `useMainView` owns the view. Ruled out: writing the view from that answer
  too, a second writer of the view.
- 2026-12-28 (#461): on Windows the toggle holds Electron's power save
  blocker with `prevent-app-suspension`, behind the same `AwakeStarter` as
  `caffeinate`, which `keepAwakeStarter` picks by platform, so
  `KeepAwakeService` did not change how it starts or stops. It matches
  `caffeinate -i` and ends with the app's process. Ruled out:
  `prevent-display-sleep`, which keeps the display on, out of scope.
- 2026-12-28 (#461): the main process says what to call the computer, in
  `KeepAwakeView.computer`, and on Windows the text says "PC", with the lid
  line "Closing the lid may still put it to sleep.", since there the lid
  depends on the power settings. Ruled out: the window checking the OS
  itself, which would hold truth in the window.
- 2026-12-28 (#461): `AwakeProcess` kept its name, with the app's process
  as its `pid` for a power save blocker, since the issue asked for the
  blocker behind the same `AwakeStarter`. Ruled out: renaming the
  interface.

## Gotchas

- The window hears of a change even when saving the file fails, such as on a
  full disk: the toggle shows whether the computer is kept awake, whatever
  the file says. The change still fails.
- At start the app does not wait for the toggle: it turns on in the window
  once the computer is kept awake. So `keepAwake.changed` can come before the answer
  to `keepAwake.get`, and the window keeps it over that older answer
  ([[architecture]]).
- What it cannot do: a MacBook still sleeps when you close the lid, unless
  it is on power with an external display connected. That is how macOS
  works, and `caffeinate -i` does not change it, so the tooltip says so. On
  Windows, what closing the lid does depends on the PC's power settings, so
  the tooltip says it "may" still put it to sleep.
- End-to-end tests set `HECATON_E2E_KEEP_AWAKE` to `1` or `0`, so a run on
  macOS or Linux turns the toggle on and off against the fake `caffeinate`.
  It is read only when the app was launched by a test. A run on Linux is
  called a Mac (`keepAwakeComputer`), so the end-to-end text is the Mac's. A
  run on Windows would hold a real power save blocker (Known debt).

## Known debt

- 2026-12-28 (#566): the "end once, run the exit listeners once" logic has
  two copies in `src/main/platform/keep-awake.ts`, in
  `powerSaveBlockerStarter` and `startAwakeProcess`. A third would go to a
  `tech-debt` issue.
- 2026-12-28 (#566): `AwakeProcess` also stands for a power save blocker,
  which is not a process. Its `command`, "the power save blocker", is read
  only by the "Turned off: ..." text, which a power save blocker never
  reaches.
- 2026-12-28 (#566): `e2e/keep-awake.spec.ts` assumes a Mac: it expects
  `computer: 'mac'` and the Mac's tooltip. On Windows, a run with
  `HECATON_E2E_KEEP_AWAKE=1` would hold a real power save blocker, not start
  the fake `caffeinate`. #463 should skip it on Windows with the other
  macOS-only tests.
