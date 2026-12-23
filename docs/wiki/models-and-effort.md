---
title: Models and effort
summary: Where an agent's model and effort come from, the Model and Effort fields, the model line that says what each agent really runs on, and how Model and effort restarts an agent on the same conversation.
updated: 2026-12-23
---

## What it does

Every session runs on a model and an effort: the ones chosen for that agent,
the project's for its role, the taskmaster's choice where the project lets
it ([[lead-choice]]), the role file's, or your Claude Code default.
You choose them with two fields that look and work the same in the agent
bar, in **Model and effort** on an agent, and for a role in a project's
settings. Each agent's model line says what it really runs on. A change on
an agent restarts it on the same conversation, once it is idle.

What was checked by hand about `--model`, `/model`, `--effort` and
`CLAUDE_EFFORT` is on [[claude-code-models-and-effort]]. The project's
settings for each role are on [[project-settings]].

## Where the code is

- `src/main/roles/model.ts`: `chooseModel` and `chooseEffort`, the order of
  the sources (`ModelSources`, `EffortSources`), the `lead` source among
  them (#432).
- `src/shared/projects.ts`: `roleSetting`, the one read of what a project
  saved for a role (#377). `src/main/pairs/assignment.ts`: `roleAssignment`,
  the one place a team role's `{ role, model, effort }` is chosen, from the
  project's setting, the lead's choice and the role file, and `startsOn`,
  what a team's agent starts on ([[lead-choice]]). `clarifyAssignment`,
  `defaultAssignment`, and `addStepAgent` and `askLibrarian` in
  `src/main/pairs/service.ts` call it ([[new-team-agent]]). The agent bar's
  start in `AgentService` (`src/main/sessions/agents.ts`) calls
  `chooseModel` and `chooseEffort` itself, since the agent's own choice
  comes first there.
- `src/main/sessions/claude.ts`: `startArgs`, which adds `--model`,
  `--effort` and `--resume` only when they are given.
- `src/shared/models.ts`: `MODEL_ALIASES`, `MODEL_NAME`, `ModelAndEffort`,
  `modelLine`, `sameModel` and `pendingLine`. `src/shared/effort.ts`:
  `EFFORT_LEVELS` and `isEffort`.
- `src/shared/agent-types.ts`: `ROLE_CHOICE_EMPTY`, the note under a role's
  fields in the agent bar.
- `src/renderer/src/models/`: `ModelInput` (with `modelProblem`),
  `EffortSelect`, `FieldArrow`, and `modelList.ts`: `listEntries`,
  `shownEntries`, `listAfter`, `listView` and `listPlace`. They are used by
  `AgentColumn` in `AgentBar.tsx`, `ModelChanger` in `AgentsPane.tsx` and
  `SettingsDialog.tsx`. Their look is `.model-input`, `.model-list` and
  `.effort-select` in `src/renderer/src/styles.css`.
- `src/main/usage/service.ts`: `runningModel` and `runningEffort`, what a
  session runs, from its status line ([[claude-code-status-line]]).
  `ModelLine` in `AgentsPane.tsx` shows it.
- `src/main/sessions/agents.ts`, on `AgentService`: `changeModel`,
  `applyModelChanges`, `applyModelChange` and `restartOnModel`, with
  `modelChanges`, the pending changes; and `whenToRestart`.
- `src/main/pairs/service.ts`: `restartOnModel` and `restartAgentOnModel`
  for a team's agent, and the `model-changed` event. The resume is
  `TeamAgentStarts.resumeOnModel` in `src/main/pairs/agent-start.ts`.
- Tests: `src/main/roles/model.test.ts`, `src/shared/models.test.ts`,
  `src/renderer/src/models/modelList.test.ts`, `claude.test.ts`,
  `agents.test.ts` and `src/main/pairs/service.test.ts`; end to end,
  `e2e/models.spec.ts`, `e2e/effort.spec.ts`, `e2e/model-list.spec.ts` and
  `e2e/agent-bar.spec.ts`.

## How it works

**Where they come from (#39, #103).** A session starts with
`--model <model>` and `--effort <level>` when they are chosen, and without
them for your Claude Code default. Each comes from, the strongest first: the
choice for this one agent (under an icon of the agent bar, #113, or in
**Model and effort**), the project's setting for its role (`roleModels`,
`roleEfforts`), the taskmaster's choice for a role the project leaves at
Default (#432), the role file's `model` and `effort`, and else your default.
`chooseModel` and `chooseEffort` decide the order, and `startArgs` writes
the command line. The project's setting is read with `roleSetting`, and a
team's role gets its model and effort from `roleAssignment`, which does
that read and the two choices (#377). A team's assignment keeps one model
and one effort per role, with the taskmaster's choice as `chosen`, and each
agent in the team's record keeps the ones it runs on ([[team-records]]).
The taskmaster chooses only in a project that lets it, for an agent not
started yet, and its choice counts from that agent's first start
([[lead-choice]], decision 35 in [[decisions]]).

**Models and levels.** The app keeps no list of model names. It offers
Claude Code's aliases, `MODEL_ALIASES` (`fable`, `opus`, `sonnet`, `haiku`),
and takes a full model name as text. `MODEL_NAME` checks it in the field,
in the settings, in `changeModel` and in `startArgs`. The field and the
settings say "`"<x>" is not a model. Use an alias such as opus, or a full
model name such as claude-opus-5-5.`"; `changeModel` and `startArgs` throw
"`Not a model: <x>`". The levels
are a fixed list, `EFFORT_LEVELS`: `low`, `medium`, `high`, `xhigh` and
`max`. The app offers exactly these and accepts nothing else.
`CLAUDE_EFFORT` in the app's environment does not reach a session
([[claude-code-models-and-effort]]), so the app leaves it alone
(`isSessionMarker` does not match it) and "default" means your own setting.

**The Model field (#164)** is a text field with an arrow at its right end
and a list of the default and the aliases, in the ARIA combobox pattern.
Empty means the default, which the placeholder says: "Default model" in the
agent bar, "Default" in **Model and effort**, and "Role file: opus" or
"Default" in the settings.

- The list's first entry is that default (#169), with the placeholder's
  text, so there is a way back to it. It looks like the aliases under it.
  Picking it empties the field, which then shows its placeholder, and it is
  the current entry while the field is empty. An agent started while the
  field is empty gets no `--model` from the field: the order above decides,
  and with nothing else chosen it gets none (see Gotchas).
- Opening the list, by the arrow ("Show all aliases"), Alt+Down, or Down
  while it is closed, offers every entry, whatever the field holds, with
  the current one marked and highlighted. Typing narrows it to the entries
  whose text contains what was typed, so "def" offers the default, and
  clearing the field offers them all again. When what was typed is already
  the one alias it matches, the list closes.
- Enter or a click picks the highlighted entry. Escape, Tab, Alt+Up and a
  click outside close the list and keep what is in the field. Escape does
  not close the dialog the field is in.
- The list is a popover in the top layer, so no bar, dialog or pane edge
  cuts it off. It goes under the field, or over it when only there it fits,
  and is moved left so it never runs past the window's right edge. It is
  drawn in the window's colour variables, in light and
  dark mode. `listEntries`, `shownEntries`, `listAfter` and `listPlace`
  decide what it holds, what it offers, what is highlighted and where it
  goes.

**The Effort field (#179)** is a select whose first choice is the default:
"Default effort" in the agent bar, "Default" in **Model and effort**, and
"Role file: high" or "Default" in the settings. It looks like the Model
field next to it:

- While the default is chosen its text is muted, as the Model field's
  placeholder is; a chosen level is normal text.
- It drops the system's look (`appearance: none`), so its text starts at the
  form's padding, where the Model field's does.
- It has the Model field's arrow, the same 8 by 5 chevron in the same place,
  with 18 px kept on the right so the text never runs under it. The arrow is
  muted, and normal text while the pointer is on the field. It is only
  drawn: a click anywhere on the field opens the system's list, whose
  choices keep the normal text colour.
- Disabled, as in the agent bar with no project, its text is muted, and its
  focus ring, tooltip and accessible name are the select's own.

**The model line.** Each agent shows the model and effort it really runs
on, from its status line (`model.display_name` and `effort.level`): "Opus
5.5, high effort". Until that arrives it shows the ones asked for: "opus,
high effort, not confirmed yet". If they differ it shows both: "Sonnet 5.5
(asked for opus)", "Opus 5.5, low effort (asked for high)". An alias counts
as the same when the running model's id has it as a part (`sameModel`), so
`opus` matches `claude-opus-5-5`. A status line that names no effort shows
the effort asked for, or none for your default. `modelLine` decides.

**Restarting on another model or effort.** Typing `/model` into a session
asks a question on screen ([[claude-code-models-and-effort]]), so the app
never changes a running session that way. **Model and effort** on an agent
restarts it instead:

- It starts from the model and effort the agent was asked to run on, so
  changing one keeps the other. Empty means your default: no `--model` or
  `--effort`, even for an agent with a role.
- The app stops the session, starts it again under the same name on the
  same conversation, with `--resume <sessionId>` and the new `--model` and
  `--effort`, and removes the old session, so the agent is listed once. A
  restart passes the effort again, since a start without `--effort` runs at
  your default, and so are an agent's brief, the brief of a chat (#144), a
  talk and an explainer (#532), with the same key for its name file, a
  role's skills folder, a project role's repo skills plugin (#538) and the
  allow rules, an explainer's Read rule and the
  chat-name command's among them (#305, #532), which a copy started with
  `--resume` does not keep ([[sessions]]). The record follows the new
  session with the name the agent gave itself ([[chat-names]]).
- It does so only when the session is `idle` or stopped, by a fresh session
  list right before (`whenToRestart`: now, pending or gone). While it is
  `busy` or `waiting` the change shows as pending on the agent, naming what
  changes (`pendingLine`): "Restarts on sonnet when idle", "Restarts on high
  effort when idle". Nothing is typed and nothing is stopped meanwhile. The
  pending changes are tried again each time the session list changes, a
  newer change for the same agent replaces one, and they last while the app
  runs.
- A team's agent is restarted in its project's reconciler run
  (`restartAgentOnModel`), which records the new session, model and effort
  on the agent and writes a `model-changed` event with them. The window
  keeps showing the agent across the restart, although its session id is
  new.
- A session that is gone drops the change, for any agent, a team's too:
  "Could not restart on <model>, <effort>: its session is gone."

## Decisions

- 2026-12-17 (#377): a project's setting for a role, in `roleModels`,
  `roleEfforts`, `rolesOn` and `roleSkills`, is read only with `roleSetting`
  (`Object.hasOwn`), in the main process and in the settings dialog. Those
  are plain objects keyed by the role's name, and a role of your own can be
  named `constructor`: `roleModels['constructor']` is `Object`'s function,
  and `chooseModel` threw on it when the role was started from the agent
  bar. It lives in `src/shared/` so the window uses the same rule. A team
  role's model and effort are built in one function, `roleAssignment`, which
  replaced four copies. Ruled out: a flag on `roleAssignment` for the agent
  bar's start, which puts the agent's own choice first, because that would
  make it a function with a mode; the bar keeps its own `chooseModel` and
  `chooseEffort` call and reads the setting through `roleSetting`. Writes
  into the saved settings (`src/main/projects/settings.ts`) stay as they
  are: `ROLE_NAME` decides which names reach them.
- 2026-12-13 (#164): the Model field is a combobox of its own, not a
  browser datalist. A datalist offers only the entries that match what the
  field holds, so a field holding `opus` offered nothing else. Ruled out:
  the datalist.
- 2026-12-13 (#179): the Effort field stays a native select and drops the
  system's look, so it lines up with the Model field. macOS added 4 px of
  its own before the text.

## Gotchas

- Never read a saved role setting as `settings.roleModels[name]`. Use
  `roleSetting`. A role named `constructor`, the one property of
  `Object.prototype` that `ROLE_NAME` lets through (lower-case words with
  dashes), reads the prototype's function off a plain object
  ([[project-settings]]).
- Empty does not mean the same everywhere. Under a role's icon in the agent
  bar, and in the settings, it falls through to the project's setting and
  the role file (`ROLE_CHOICE_EMPTY` says so), though the agent bar's
  placeholder reads "Default model". In **Model and effort** it means your
  Claude Code default, with no flag at all.
- A pending change lives in memory only: it is lost when the app quits.
- A restart of a team's agent passes the brief file written at its start,
  not one written again ([[agent-start]]).

## Known debt

Nothing yet.
