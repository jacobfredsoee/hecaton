---
title: Role files
summary: The format of a role file and each of its facts, what makes one invalid, the built-in roles and their facts, the rules for your own roles, and the example the app puts in your roles folder.
updated: 2026-12-21
---

## What it does

A role is one Markdown file, a role file, with a few facts at the top and a
brief below them. The built-in roles ship with the app; your own are files
in your roles folder. Both are loaded into one role library ([[roles]]). A
file that breaks a rule is never loaded and never dropped in silence: it is
listed as invalid, with the reason, under the rows of the settings' Roles
part ([[project-settings]]). What each fact decides is on [[teams]], and
what the brief holds on [[briefs]].

## Where the code is

- `src/main/roles/format.ts`: `parseRoleFile`, a role file's facts and
  brief, with `STEPS`, `ROLE_NAME` and `SKILL_NAME`.
- `src/main/roles/loader.ts`: `loadRoles`, which reads the built-in folder,
  then yours, and lists each file that breaks a rule; `betaRuleBroken` and
  `RESERVED_NAMES`, the rules for your own roles.
- `src/main/roles/example.ts`: `EXAMPLE`, `ensureExample` and
  `EARLIER_EXAMPLES`. `src/main/index.ts`: `openRolesFolder`.
- `resources/roles/`: the built-in role files. `roles/` in the app's data
  folder: your own ([[data-on-disk]]).
- Tests: `src/main/roles/format.test.ts`, `loader.test.ts`,
  `example.test.ts`, "the built-in roles" in `builtin.test.ts`, and
  `e2e/roles-settings.spec.ts`.

## How it works

**The facts** sit between two lines of three dashes:

```
---
name: reviewer
title: Reviewer
description: Reviews the pull request and gives a verdict
step: review
edits-files: false
approval-counts: true
skills: [hecaton:reviewing]
---
You are the reviewer for {{issue}} ...
```

| Fact | Values | Meaning |
| --- | --- | --- |
| `name` | Lower-case letters and digits, with single dashes between | The role's id. Unique. |
| `title`, `description` | Text | Shown in the app. |
| `step` | `lead`, `before`, `build`, `review` or `after` | The step of an issue's path the role works at (decision 26, see [[decisions]]), with `lead` for the role that leads the team. Left out: the role is in no issue's path, and starts from the agent bar. |
| `edits-files` | `true` or `false` | Whether the role may change files. Its brief says so; the app does not enforce it. The edit guard keeps every team agent's edits in its checkout, whatever this fact says ([[edit-guard]]). |
| `read-only-from-bar` | `true` or `false` | Whether the role is read-only when started from the agent bar, whatever `edits-files` says (#214). On an issue, `edits-files` holds. Left out: `false`. |
| `approval-counts` | `true` or `false` | Whether the Approved gate reads this role's verdict ([[approval]]). |
| `skills` | A list of Claude Code skill names | The skills the role uses ([[skills]]). A project can add more, not change or remove these. Left out: none. |
| `model` | An alias (`opus`, `sonnet`, `haiku`, `fable`) or a full name such as `claude-opus-5-5` | The model it runs on (#39). Left out: your Claude Code default. A project's setting for the role overrides it ([[models-and-effort]]). |
| `effort` | `low`, `medium`, `high`, `xhigh` or `max` | The effort it runs at (#103), overridden the same way. Left out: your Claude Code default. |

- `name`, `title`, `description`, `edits-files` and `approval-counts` are
  required. A list is `[a, b]`, or one indented `- item` a line under the
  fact; a value may be quoted; a line that starts with `#` is a note.
- An unknown fact, a fact given twice, or a value it does not allow makes
  the file invalid, with the reason, so a typo is caught: `worker.md: "step"
  must be lead, before, build, review or after, not "biuld".`
- The brief must not be empty. Its placeholders are written `{{name}}`
  ([[briefs]]).
- `belongs-to` and `started-by`, which `step` replaced (#194), are read and
  ignored, whatever they say.

**The built-in roles** ship in `resources/roles/`. None names a model or an
effort:

| Role | `step` | `edits-files` | `approval-counts` | `skills` |
| --- | --- | --- | --- | --- |
| `taskmaster` (#211) | `lead` | `false` | `false` | `hecaton:leading-an-issue` |
| `planner` (#205) | `before` | `false` | `false` | `hecaton:interviewing`, `hecaton:writing-issues` |
| `worker` | `build` | `true` | `false` | `hecaton:implementing` |
| `reviewer` | `review` | `false` | `true` | `hecaton:reviewing` |
| `librarian` (#214) | `after` | `true` | `false` | `hecaton:wiki` |

The librarian alone has `read-only-from-bar: true`. Which of them make up an
issue's team, and when the planner joins, is on [[teams]]. Each is on in a
new project, the worker always ([[roles]]). Their briefs and steps are on
[[taskmaster]], [[planner]], [[worker]], [[reviewer]] and [[librarian]].
Two built-in files with one name: the second is invalid.

**Your own roles** are role files in `roles/` in the app's data folder.
`loadRoles` reads them after the built-in ones, and `betaRuleBroken` keeps
them to decisions 21 and 43. A file that breaks a rule is listed as invalid,
with the reason:

- No step yet (until #222): "Your own roles cannot have a step yet. Remove
  the "step" line. The role then starts from the agent bar."
- `approval-counts: false`, so their approval never counts ([[approval]]).
- Not the name of a built-in role or of another of yours, and not `chat`,
  `talk` or `explain` (`RESERVED_NAMES`): `chat` would give the same session
  names as chats, `talk`, as a pair's role, the same as talks, such as
  `hecaton-memini-12-talk`, and `explain` the same as a team's explainer,
  such as `hecaton-memini-12-explain` (#123, #140, #305,
  [[session-names]]).

Then they start from the agent bar, while a project has them on, and from
nowhere else ([[roles]]).

**The example.** **Open roles folder**, under the rows of the settings'
Roles part, puts `example.md.txt` in your roles folder and shows the
folder; in a test run it opens nothing on screen. Its name does not end in
`.md`, so it is never loaded: it shows the format, with a researcher that
looks something up and reports what it found, with no step, its approval not
counting, and a model and an effort as notes. Saved under a name ending in
`.md`, it is a valid role of yours. A file already there is kept, unless it
is one of the app's earlier examples, unchanged: those taught the retired
facts, so `ensureExample` replaces one whose hash is in `EARLIER_EXAMPLES`.

## Decisions

- 2026-12-14 (#194): `step` took the place of the facts `belongs-to` and
  `started-by`. Whether an agent belongs to an issue, and who started it, is
  a matter of how it was started, not of its role. Every valid role of yours
  had `belongs-to: project` and `started-by: you`, which is what no step
  means, so nothing changed for it. Ruled out: refusing a file with the old
  facts, which would have set aside every role of yours.

## Gotchas

- A list item must be indented, such as `  - hecaton:wiki`. `parseRoleFile`
  reads a line that starts with `-` as a fact, so an item at column 0 makes
  the file invalid: `Line 9: write each fact as "name: value".`
- A role of yours whose brief uses a placeholder the agent bar does not
  fill in loads, but cannot start ([[brief-values]]).

## Known debt

Nothing yet.
