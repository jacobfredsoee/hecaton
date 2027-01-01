---
title: Project settings
summary: Every setting of a project with its default, the Review token file's check on each system, its Merge gates part, keeping agents in their checkout, auto queue and the labels it leaves alone, the one-time rename of `needs:jacob` to `needs:human` in saved labels, the wiki folder and the dialog's error lines; its Roles part is on its own page.
updated: 2027-01-01
---

## What it does

Each project has its own settings, kept in `projects.json` ([[data-on-disk]])
and changed in the settings dialog. They apply to teams started afterwards,
except the gate switches, which apply to running teams too, from the
reconciler's next run ([[merge-gates]]). The dialog's Roles part, a row per
role with its switch, model, effort and more skills, the built-in roles
first and then the Custom roles section, is on [[settings-roles]].

| Setting | In the dialog | Default |
| --- | --- | --- |
| `pairsAtOnce` | Teams at once, 1 to 8 (`PAIRS_AT_ONCE_MAX`, #389) | `1` |
| `autoMerge` | Auto-merge by default | `false` |
| `mergeMethod` | Merge method: `squash`, `merge` or `rebase` | `squash` |
| `firstPairUsesMainCheckout` | Let the first team use the main checkout | `false` |
| `keepInCheckout`: whether a team's agents start with the edit guard, which refuses their edits outside the team's checkout (#300, [[edit-guard]]). Counts from an agent's next start | Keep agents in their checkout | `true`, also for a project saved before #300 |
| `reviewAccount` (GitHub login) and `reviewTokenFile` (a full path of the system, [[full-paths]]) | Review account and Review token file, set together | unset |
| `hiddenLabels`: issues with one of these labels are left out of the list | Hidden labels, comma-separated | `[]`: none (#77) |
| `autoQueue`: whether the app queues every open issue a team can take, also new ones (#430, [[auto-queue]]). Also the switch at the top of the issue list | Auto queue | `false`. A project saved before #430 has it off |
| `autoQueueLeaveAlone`: the labels whose issues auto queue never queues (#430) | Labels auto queue leaves alone, comma-separated | `idea` and `needs:human` (`DEFAULT_LEAVE_ALONE`, #552), also for a project saved before #430 |
| `maxRounds`: the most `request-changes` verdicts before the round limit, counted from the start or from the latest `planned` that ended a round at the limit, not one the taskmaster began below it (#212). With a role at `before` on, reaching it starts a planning round, else the team stops at the round limit (#207, [[round-limit]]) | Maximum review rounds, 1 to 10 (`MAX_ROUNDS_MAX`, #389) | `3` |
| `roleModels`: a model per role, an alias or a full name | Model for `<role title>`, one field per role | `{}`: each role's own `model`, or your Claude Code default |
| `roleEfforts`: an effort per role, `low`, `medium`, `high`, `xhigh` or `max` (#103) | Effort for `<role title>`, one field per role | `{}`: each role's own `effort`, or your Claude Code default |
| `leadChoosesModels`: whether the taskmaster may choose the model and effort of a role left at Default (#432, [[lead-choice]]) | The taskmaster picks the model and effort of roles left at Default | `false`. A project saved before #432 has it off |
| `rolesOn`: whether each role is on, by role name (#195) | The switch of each role | `{}`: each role's default, below |
| `roleSkills`: more skills for each role, by role name, added to the role's own in its brief (#196) | More skills for `<role title>`, one field per role, comma-separated | `{}`: none |
| `gates`: whether each merge gate is on, as `approved`, `checks`, `blockers` and `mainHealthy` (#197) | Merge gates | each `true`. A project saved before #197, or a gate missing from it, has that gate on |
| `wikiFolder`: the folder inside each repo of the project where it keeps its wiki, the same for all of them (#214) | Wiki folder | `docs/wiki`. A project saved before #214 has it, and its file is not changed for it |
| `rolePacks`: the role packs the project loaded, role files from anywhere on this Mac, each by its path in full, as picked, in the order loaded, each once (#600, [[role-packs]]) | **Load role…** in the Custom roles section of Roles, and **Remove** on a pack's row ([[settings-roles]]) | `[]`: none, also for a project saved before #577, and for one saved with #577's packs, which are dropped |

## Where the code is

- `src/shared/projects.ts`: `ProjectSettings`, `DEFAULT_WIKI_FOLDER`,
  `DEFAULT_LEAVE_ALONE`, `PAIRS_AT_ONCE_MAX` and `MAX_ROUNDS_MAX`, the limits of Teams at once and
  Maximum review rounds (#389), `ALL_GATES_ON`, the `RoleRow` the dialog
  draws, and `roleSetting`, the one read of what a project saved for a role
  (#377).
- `src/main/projects/store.ts`: `settingsSchema` (looser on purpose, see the
  limits below), the defaults as read from `projects.json`, and `ProjectStore`, which keeps the settings and
  `agentChoices`, whose `saveRoleSwitchesOnce` saves the role switches
  of the projects added before #326 ([[settings-roles]]), whose `replaceNeedsJacobOnce`, with the
  pure `withNeedsHuman`, renames `needs:jacob` in the saved labels (#552),
  and whose `setAutoQueue` saves the switch on the issue list alone.
- `src/main/projects/settings.ts`: `checkSettings`, which checks what the
  dialog sends before anything is saved, with `checkLabels`, its one check
  of a list of labels, and `FULL_TOKEN_FILE`, the token file's message for
  each `PathStyle`. `checkSettings` takes `ProjectSettings`, as both
  its callers in `src/main/ipc/handlers.ts` give it: saved settings parsed by
  `settingsSchema`, and the window's parsed by `settingsArg`.
- `src/main/projects/roles.ts`: the rows of the Roles part and the rule of
  which roles are on ([[settings-roles]]).
- `src/main/platform/token-file.ts`: `checkTokenFile` and its result
  `FileCheck`, the token file's check by stat only, which the handlers of
  `projects.getSettings` and `projects.updateSettings` pass to `checkSettings`.
- `src/main/roles/wiki.ts`: `checkWikiFolder` and `wikiFolderOf`.
- `src/main/roles/model.ts`: `chooseModel`, `chooseEffort` and the skills of
  a brief, from the agent, the project and the role file.
- `src/main/ipc/handlers.ts`: `projects.getSettings` sends the settings,
  the rows of the Roles part and its invalid files ([[settings-roles]]),
  and `newTeamApprovers` ([[approval]]). `settingsArg`, the schema of the
  settings the window sends, gives `keepInCheckout` its default too.
- `src/renderer/src/projects/SettingsDialog.tsx`: the dialog, with `field`
  and `errorLine`.
- Tests: `src/main/projects/settings.test.ts`, `store.test.ts` for the
  one-time rename, `src/main/platform/token-file.test.ts`, and
  `e2e/settings.spec.ts` and `e2e/gate-switches.spec.ts`. The Roles part's
  are on [[settings-roles]].

## How it works

**Roles (#195)**, under Merge gates: a row per role the project has, the
built-in roles first, then **Custom roles** with **Load role…** (#610). It
is on [[settings-roles]].

**The limits of Teams at once and Maximum review rounds (#389).** Teams at
once is 1 to `PAIRS_AT_ONCE_MAX` (8) and Maximum review rounds 1 to
`MAX_ROUNDS_MAX` (10), each written once in `src/shared/projects.ts`.
`checkSettings` reads them for its check and its message, and the dialog for
its inputs' `max`, so the two cannot drift apart. The check stays in the main
process: the dialog's `max` only guides the input. `settingsSchema` does not
read them but keeps `max(20)`, a looser check that a hand-edited
`projects.json` is sane (see Decisions).

**Merge gates (#197, decision 29).** Above Roles, a switch per gate, each a
checkbox with the role `switch`, saved with **Save** like the other settings.
Under each, what off means, which is also its description for a screen
reader:

- Approved: "Off: a pull request can merge without an approval, also while a
  reviewer still reviews it or has asked for changes."
- Checks: "Off: checks are not waited for. A conflict still stops the merge."
- Blockers: "Off: open "Blocked by" issues do not stop the merge."
- Main healthy: "Off: the default branch's latest run is not looked at."

The part ends with "Gate switches apply at once, also to teams that are
running." In fact a changed switch is picked up by the reconciler's next run,
within 10 seconds, since saving does not run the reconciler. The gates
themselves, and what each switch leaves out, are on [[merge-gates]].

**Auto-merge by default is not offered** when the Approved gate is on and a
new team would have nobody whose approval counts ([[approval]]). It is then
disabled and shown off, with "Not offered: no role in this project gives
approvals, so your click on Merge is the approval. Switch the Approved gate
off to let pull requests merge by themselves." A saved "on" is kept, and
auto-merge never merges such a team. The dialog asks `whoApproves` with
`newTeamApprovers`, worked out from the saved role switches, and the
Approved switch as it is in the dialog. So with the reviewer switched off,
the note shows once that is saved, the next time the dialog opens.

**Keep agents in their checkout (#300).** Under Let the first team use the
main checkout, a switch, a checkbox with the role `switch`, with "A team's
agents may edit files only inside the team's checkout. Shell commands are
not checked." under it (`KEEP_IN_CHECKOUT_HELP`). On, every start of a
team's agent gives its session the edit guard; off, agents start as they did
before #300. The setting is read at each start, so a change counts from an
agent's next start and a running session keeps what it started with. What
the guard allows and refuses is on [[edit-guard]].

**The Review token file (#460).** `checkSettings` asks for a full path of
the system it runs on ([[full-paths]]). On macOS and Linux that starts with
`/`, or the field says "Enter the full path of the token file, starting with
/.". On Windows it starts with a drive, `C:\Users\you\token` or
`C:/Users/you/token`, or the field says "Enter the full path of the token
file, such as C:\Users\you\token". Then `checkTokenFile` looks at the file
with stat, never reading it: "There is no file at this path." or "This path
is not a file." On macOS and Linux a file its group or others can read is
saved with the warning "Other users on this computer can read this file. Run
chmod 600 on it." On Windows there is no such warning, since every file's
mode there is `0o666` and `chmod` means nothing: who can read the file is in
its access lists, which the app does not check. Whether the file is there
when a reviewer starts is on [[approval]].

**Auto queue (#430).** Under Hidden labels, a switch, **Auto queue**, a
checkbox with the role `switch`, with "Queues every open issue a team can
take, also new ones, each time the issue list is fetched. Off leaves the
queue as it is." under it (`AUTO_QUEUE_HELP`). Then **Labels auto queue
leaves alone (comma-separated)**. The switch at the top of the issue list
sets the same `autoQueue`, with `issues.setAutoQueue`. A save that turns it
on fetches the project's list once, so auto queue looks at once. What it
does is on [[auto-queue]].

`checkLabels` checks the hidden labels and the labels auto queue leaves
alone by one rule: each label trimmed, an empty one and a second copy
dropped, at most 50 characters a label ("A label can be at most 50
characters: ..."), and at most 50 labels ("At most 50 hidden labels." or
"At most 50 labels to leave alone."). An empty list is kept: auto queue
then leaves no label alone, though it still never sees an issue with a
hidden label.

**`needs:jacob` became `needs:human` (#552).** The label for an issue that
waits on a person was renamed on GitHub, so on the first load of
`projects.json` since #552, `replaceNeedsJacobOnce` replaces `needs:jacob`
with `needs:human` in every project's `autoQueueLeaveAlone` and
`hiddenLabels`. `withNeedsHuman` keeps every other label in its place, and
`needs:human` once, where it first stood, so a list that held both names
holds `needs:human` once. The match is exact, as auto queue and the hidden
labels match ([[auto-queue]]). The file is written only when a label was
replaced; either way the flag `needsJacobReplaced` is set and goes into the
file with its next write ([[data-on-disk]]), so it runs once, and a
`needs:jacob` you save later stays. The issue list's label filter
(`labelFilter`, [[label-filter]]) is not rewritten.

**The wiki folder (#214).** A text field under Maximum review rounds,
holding `docs/wiki` in a new project, with "Where each repo keeps its wiki.
The librarian writes here, and every agent reads it." under it as its
description. `checkWikiFolder` keeps a folder inside the repo: no leading
`/` or `~`, no part made only of dots such as `..`, and only letters,
digits, dots, dashes, underscores and slashes, with a slash at the end
dropped. Anything else is refused next to the field, which is marked
invalid, with "Enter a folder inside the repo, such as docs/wiki." An empty
field saves the default. A saved folder that breaks the rule, from a hand
edit, is read as the default by `wikiFolderOf`, so a brief never points
outside a repo. A folder per repo of one project is not built: #214 left it
out.

**Error lines (#404).** A field's error is drawn by one inner function of
`SettingsDialog`, `errorLine(name)`: a `settings-error` paragraph with the
role `alert` and the id `setting-<name>-message`, which the field's
`aria-describedby` points to. It returns `null` when the field has no error.
`field()` uses it for the ordinary fields, and falls back to the field's
warning when there is no error (`errorLine(name) ?? warning`). The four
role fields (`rolesOn`, `roleModels`, `roleEfforts`, `roleSkills`) call it
at the end of the Roles part, after Custom roles ([[settings-roles]]).
`roleSkills` shows there only when no role's row shows it,
as the per-role "more skills" message has its own id and stays apart, like
the dialog's failure line, which has no id.

**The agent bar's choices (#113)** are kept in `projects.json` too, but are
not settings: the bar sets them, one icon at a time ([[agent-bar]]).

## Decisions

- 2026-12-12 (#77): a new project hides no label, so an issue labelled
  `needs:human` (then `needs:jacob`) is listed. Before, `hiddenLabels`
  defaulted to `["needs:jacob"]`, and a project saved then keeps it, renamed
  `needs:human` by #552: a new default never changes what an existing
  project does. Clear the field to see those issues. The app has written a
  stored setting on its own twice: #326 wrote the old defaults, to keep that
  rule ([[settings-roles]]), and #552 broke it on purpose (below).
- 2026-12-17 (#372): `checkSettings` takes `ProjectSettings`, not looser
  input, and checks only what can fail in the app: the defaults for a field a
  project saved before #195, #196, #197 or #214 lacks, the merge method and
  the effort levels are the two schemas' work, once per entry point, and
  `checkSettings` copies the efforts and passes the gates on as given. A
  gate left out is on by the schemas' `.prefault({})` and each gate's
  `.default(true)`, and `handlers.test.ts` tests that, where it can happen.
  Ruled out: keeping the looser `SettingsInput` and its fallbacks, which only
  `settings.test.ts` reached, so a reader had to work out which branches were
  real.

- 2026-12-17 (#389): the limits of Teams at once and Maximum review rounds
  are one constant each, `PAIRS_AT_ONCE_MAX` and `MAX_ROUNDS_MAX`, read by
  `checkSettings` and the dialog, after the same 8 and 10 had been written
  in the check, the dialog and the schema. `settingsSchema` keeps its bound
  of 20 and does not read them: with the limits there, one value past them
  in a hand-edited file would fail the parse, and the whole file would be
  set aside with every project in it. A comment above `settingsSchema` says
  so. Ruled out: the schema reading the limits. Whether a value between the
  limit and 20 should load is a question of behaviour, left open.

- 2026-12-20 (#430): the hidden labels' check became `checkLabels`, which
  checks the labels auto queue leaves alone too, with the list's name in
  its message, rather than a second copy of that loop.

- 2026-12-21 (#300): `keepInCheckout` is on by default also for a project
  saved before it, as Jacob asked: `settingsSchema` and `settingsArg` default
  it to `true`, and the file is not written for it. So, against the rule of
  #77, a new default changes what an existing project does: the guard is
  there to protect your working copies in every project. Ruled out: off for
  older projects, as `autoQueue` (#430) and `leadChoosesModels` (#432) are.

- 2026-12-27 (#552): `needs:jacob` is replaced with `needs:human`, once,
  in every saved project's leave-alone and hidden labels. Hecaton is going
  public, and Jacob renamed the label on GitHub in all his repos, so the old
  name left nothing alone: with auto queue on, those projects would have
  queued their `needs:human` issues. This breaks the rule of #77 on purpose,
  at Jacob's word. Unlike #326, the file is written only when a label was
  replaced, so a load with nothing to do still writes nothing. Only the two
  settings the issue names are rewritten, not `labelFilter`. Ruled out:
  saved projects keeping `needs:jacob`, a label that no longer exists; a
  `*` at the end of a leave-alone label to match any `needs:` label, a new
  feature, when Jacob chose one fixed label; and `needs:owner`, which reads
  as the owner of the GitHub repo.

- 2026-12-18 (#404): the five copies of the error line in `SettingsDialog`
  became one `errorLine`, an inner function of the component so that it reads
  `errors` from state like `field()`. The warning stays in `field()`, since
  a mode flag in the helper would serve one caller. Ruled out: a separate
  component, which would need `errors` passed in, and folding the per-role
  skills message and the failure line into the helper, as they have their own
  ids and reasons to change.
- 2026-12-28 (#460): the token file's check moved whole, `checkTokenFile`
  and `FileCheck`, into `src/main/platform/token-file.ts`, since what a
  file's mode tells depends on the system. That leaves `checkSettings` pure
  apart from the check passed in. On Windows the check never says others
  can read the file. Ruled out: moving only the mode bits and keeping the stat
  in `settings.ts`; `platform/files.ts`, which is about writing the app's own
  data files; and checking a Windows file's access lists, which #460 left
  out.

## Gotchas

- The settings in the file are read with their defaults filled in, and the
  file is only written again on a change, once on the first load since
  #326, and once on the first load since #552 if it had a `needs:jacob` to
  replace (above).

## Known debt

- 2026-12-28 (#562): in `src/main/projects/settings.test.ts`, the block
  `describe('checkTokenFile')` now holds a test of `checkSettings` with the
  real file check, on macOS and on Windows, so its name is stale.
  `checkTokenFile` itself is tested in `src/main/platform/token-file.test.ts`.
- 2026-12-27 (#555): `replaceNeedsJacobOnce` does not rewrite the issue
  list's label filter, so a `needs:jacob` in a project's `labelFilter` keeps
  the old name ([[label-filter]]). No saved project had one.
- 2026-12-17 (#437): the doc comment of `checkSettings` in
  `src/main/projects/settings.ts` says "Checks settings as the window sent
  them", but `projects.getSettings` also calls it on saved settings, for the
  warnings.
- 2026-12-17 (#437): the comment before the efforts loop in `checkSettings`,
  "The levels are an enum by now (#103)", could name the two schemas that
  check them.
- 2026-12-15 (#294): the dialog's "Gate switches apply at once, also to teams
  that are running." (`settings-gates-note` in
  `src/renderer/src/projects/SettingsDialog.tsx`) says "at once", but a
  change applies on the reconciler's next run, within 10 seconds. App text,
  so #266 left it.
- 2026-12-15 (#289): `settingsSchema` in `src/main/projects/store.ts`
  accepts up to 20 teams at once and 20 review rounds from `projects.json`,
  but `checkSettings` in `src/main/projects/settings.ts` allows
  `PAIRS_AT_ONCE_MAX` and `MAX_ROUNDS_MAX` (8 and 10): a hand edit can go
  past them. Kept on purpose since #389 (see Decisions).
- 2026-12-17 (#389): `MAX_ROUNDS_MAX` in `src/shared/projects.ts` reads
  twice as "max". It follows the field name `maxRounds`. Taste.
- 2026-12-18 (#404): the id `setting-<name>-message` is still written in more
  than one place in `SettingsDialog.tsx`: in the warning line of `field()`
  and in the literal `aria-describedby` lists of two controls. The issue
  asked only for the error line, so it was let go.
