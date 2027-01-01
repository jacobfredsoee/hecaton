---
title: Role files
summary: The format of a role file and each of its facts, what makes one invalid, the built-in roles and their facts, the rules for your own roles, project roles in a project's repos with the drawing next to each and how one is made through an issue, and the example the app puts in your roles folder.
updated: 2027-01-01
---

## What it does

A role is one Markdown file, a role file, with a few facts at the top and a
brief below them. The built-in roles ship with the app; your own are files
in your roles folder. Both are loaded into one role library ([[roles]]). A
project role is a file in a repo of a project, with facts and no brief: a
variant of the built-in role at its step (#533). A
file that breaks a rule is never loaded and never dropped in silence: it is
listed as invalid, with the reason, in the Custom roles section of
Settings > Roles ([[settings-roles]]). What each fact decides is on [[teams]], and
what the brief holds on [[briefs]].

## Where the code is

- `src/main/roles/format.ts`: `parseRoleFile`, a role file's facts and
  brief, with `STEPS`, `ROLE_NAME` and `SKILL_NAME`; `parseProjectRoleFile`
  and `PROJECT_ROLE_STEPS`, a project role's. Both read the facts with
  `readFactBlock`, `namingFacts`, `runningFacts` and `stepFact`.
- `src/main/roles/loader.ts`: `loadRoles`, which reads the built-in folder,
  then yours, and lists each file that breaks a rule; `betaRuleBroken` and
  `RESERVED_NAMES`, the rules for your own roles.
- `src/main/roles/project-roles.ts`: `projectRuleBroken`, the rules of a
  project role that need the library, and `variantRole`, which makes it a
  variant of the built-in role at its step. `src/main/roles/drawing.ts`:
  the drawing next to its file ([[role-drawings]]).
- `src/main/roles/example.ts`: `EXAMPLE`, `ensureExample` and
  `EARLIER_EXAMPLES`. `src/main/index.ts`: `openRolesFolder`.
- `resources/roles/`: the built-in role files. `roles/` in the app's data
  folder: your own ([[data-on-disk]]).
- Tests: `src/main/roles/format.test.ts`, `loader.test.ts`,
  `project-roles.test.ts`, `example.test.ts`, "the built-in roles" in
  `builtin.test.ts`, `e2e/roles-settings.spec.ts` and
  `e2e/project-roles.spec.ts`.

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
| `planner` (#205) | `before` | `false` | `false` | `hecaton:interviewing`, `hecaton:writing-issues`, `hecaton:making-roles` |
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

- No step: "Your own roles cannot have a step yet. Remove the "step" line.
  The role then starts from the agent bar."
- `approval-counts: false`, so their approval never counts ([[approval]]).
- Not the name of a built-in role or of another of yours, and not `chat`,
  `talk` or `explain` (`RESERVED_NAMES`): `chat` would give the same session
  names as chats, `talk`, as a pair's role, the same as talks, such as
  `hecaton-memini-12-talk`, and `explain` the same as a team's explainer,
  such as `hecaton-memini-12-explain` (#123, #140, #305,
  [[session-names]]).

Then they start from the agent bar, while a project has them on, and from
nowhere else ([[roles]]).

**Project roles** (#533) are role files in a repo of a project, at
`.hecaton/roles/<name>.md`. Each is a variant of the built-in role at its
step: the same job and protocol, with knowledge of its own in skills. Only
that project has them. Another project has a file in this format, from
anywhere on this Mac, only by loading it as a role pack (#600,
[[role-packs]]); a role several projects need is kept outside
`.hecaton/roles/`, so the repo that holds it does not have it.

```
---
name: game-dev
title: Game dev
description: Builds gameplay in Godot, with game design and game feel in mind
step: build
skills: [game-dev]
---
```

- **Its facts.** `name`, `title`, `description` and `step` are required,
  and `skills`, `model` and `effort` are optional, with their meaning in any
  role file. `step` is `before`, `build`, `review` or `after`
  (`PROJECT_ROLE_STEPS`), never `lead`.
- **No brief of its own.** Nothing follows the facts. It runs as the
  built-in role at its step (`variantRole`): that role's brief and
  placeholders, and its `edits-files`, `approval-counts` and
  `read-only-from-bar`, so the file gives none of the three. Its own are its
  name, title, description, model and effort. Its skills are that role's,
  then its own: a Game dev at build has `hecaton:implementing`, then
  `game-dev`, on an issue and from the agent bar alike.
- **Invalid, with the reason**, which names the file and its repo, since two
  repos can each have a file of one name: `.hecaton/roles/tester.md in godot:
  A project role has no brief of its own. It runs on the Reviewer's. Put
  what it knows in a skill.` A file is invalid when it has text after its
  facts; has no step, or `step: lead`; gives `edits-files`,
  `approval-counts` or `read-only-from-bar` (`A project role takes
  "edits-files" from the built-in role at its step. Remove the line.`); has
  the name of a built-in role, `chat`, `talk` or `explain`, a role in your
  roles folder, or another project role of the project, in any of its
  repos; or names a `hecaton:` skill the app does not ship ([[skills]]).
  `parseProjectRoleFile` checks the facts, and `projectRuleBroken` the brief
  and the names, which need the library.
- **Its icon** (#534) is the drawing next to the file, named as the file is:
  `game-dev.md` has `game-dev.svg`, a 48 by 48 SVG of simple shapes. With
  none, or one the app cannot use, the role shows its letter, with the
  reason on its row, and stays valid. What the app keeps of a drawing is on
  [[role-drawings]].
- **How one is made** (#535, decision 41): through an issue in the
  project's repo, never by the app on its own. You describe the role to the
  planner, such as "a worker that knows game dev", with what it should learn
  from, and it files one issue that adds the role file, the role's skill at
  `.claude/skills/<name>/SKILL.md` in that repo, and its drawing, with the
  sources the skill is drawn from ([[planner]]). A team builds and reviews
  it like any other issue. How each part is made, for the planner and the
  builder alike, is the shipped skill `hecaton:making-roles` ([[shipped-skills]]).

Where they are read from, which project sees them and their switch are on
[[roles]]. They start from the agent bar, and run a step of an issue only
when the taskmaster picks one for it, in place of the built-in role there
([[lead-pick]]). A project role's `title` and `description` are what the
taskmaster's brief lists to pick by.

**The example.** **Open roles folder**, next to **Load role…** in the
Custom roles section of Settings > Roles, puts `example.md.txt` in your roles folder and shows the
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
- 2026-12-22 (#533): a project role has facts and no brief, and runs on the
  brief of the built-in role at its step, since a role's brief holds the
  app's protocol (decision 41): what a project role knows goes in skills.
  Its skills are that role's, then its own, from the agent bar too, where
  the issue said only "with its skills": a variant is the same job with
  knowledge of its own, and the settings row, the bar and #222 read one
  list. Ruled out: a brief of its own, and the step `lead`.
- 2026-12-22 (#533): one reading of the format. The fact reading of
  `parseRoleFile` became readers shared with `parseProjectRoleFile`, and
  each reads the step by its own rule, since a role file allows `lead` and
  no step, and a project role neither. The brief check, which names the
  base role, and the name checks stay with the loader in
  `projectRuleBroken`, as `betaRuleBroken` does for yours. Ruled out: a mode
  flag on one parser.

## Gotchas

- A list item must be indented, such as `  - hecaton:wiki`. `parseRoleFile`
  reads a line that starts with `-` as a fact, so an item at column 0 makes
  the file invalid: `Line 9: write each fact as "name: value".`
- A role of yours whose brief uses a placeholder the agent bar does not
  fill in loads, but cannot start ([[brief-values]]).
- A project role's own skills, in its repo's `.claude/skills/`, are read
  from the repo's own folder at each start of its session, as its role file
  is, never from a team's checkout ([[skills]]). A skill or role changed in
  a pull request reaches its sessions only once that folder has it.

## Known debt

- 2026-12-22 (#537): `projectRuleBroken` in
  `src/main/roles/project-roles.ts` and `betaRuleBroken` in
  `src/main/roles/loader.ts` each check a built-in role's name and a
  reserved name, with the same words: two copies.
- 2026-12-22 (#537): `belongs-to` and `started-by` are read and ignored in a
  project role file, as in any role file, though a new kind of file could
  refuse them.
