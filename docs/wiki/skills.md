---
title: Skills
summary: The skills that ship with the app as one plugin named hecaton, how a role names one and how a typo is caught, skills of your own, and how a project role's own skills from its repo reach its session, a role pack's too.
updated: 2027-01-01
---

## What it does

A brief holds a role's protocol with the app; skills hold the craft (#202,
decision 40, see [[decisions]]): how to build, review, plan, keep a wiki or
lead an issue well. The app ships the skills of its built-in roles in
`resources/skills/` and loads them into its own sessions with a role, and
nowhere else. A role names the skills it uses in its `skills` fact
([[role-files]]), a project can give a role more ([[project-settings]]), and
the brief ends with a paragraph that tells the session to load them
([[briefs]]).

## Where the code is

- `resources/skills/`: one folder per skill with a `SKILL.md`, and
  `.claude-plugin/plugin.json`, which makes the folder one Claude Code
  plugin named `hecaton` ([[claude-code-plugins]]).
- `src/main/roles/skills.ts`: `SHIPPED_PREFIX`, `shippedSkillName`,
  `missingShippedSkills`, `shippedSkillProblem` and `readShippedSkills`;
  `roleStartOptions`, which adds the folder to every start with a role;
  `REPO_PLUGIN`, `repoSkillsPluginDir` and `writeRepoSkillsPlugin`, the
  repo skills plugin (#538).
- `src/main/roles/project-roles.ts`: `roleSkillsRepo`, the repo whose skills
  a session gets, pure (#538).
- `src/main/platform/files.ts`: `linkFolder`, the plugin's link: a junction
  on Windows, which needs no special rights.
- `src/main/roles/loader.ts`: `loadRoles`, which checks a role's `hecaton:`
  skills against the folder.
- `src/main/roles/format.ts`: `SKILL_NAME`, the rule for a skill's name.
- Tests: `src/main/roles/skills.test.ts`, `project-roles.test.ts`,
  `e2e/skills.spec.ts` and `e2e/project-roles.spec.ts`. Each shipped
  skill's own test is on [[shipped-skills]].

## How it works

**Loaded as one plugin.** Every session with a role starts with
`--plugin-dir` set to the skills folder ([[sessions]]), so it has the app's
skills for that session only. Nothing is copied into `~/.claude`: your other
sessions do not see them, and they cannot clash with yours. A chat and a
talk have no role and get none.

**A role names a shipped skill** as `hecaton:<name>`: the plugin's name, a
colon and the skill's folder, which is also its name inside a session, so
the Skills paragraph names it as the role does. `readShippedSkills` counts
each folder with a `SKILL.md`, and not `.claude-plugin`. A role file that
names a `hecaton:` skill the app does not ship is listed as invalid with the
reason, built-in, yours or a project role, so a typo is caught:

```
worker.md: "hecaton:skil-check" is not a skill that ships with the app. The app's skills are: hecaton:implementing, hecaton:interviewing, hecaton:leading-an-issue, hecaton:making-roles, hecaton:reviewing, hecaton:skill-check, hecaton:wiki, hecaton:writing-issues.
```

**Bring your own.** Any other name is a skill of yours, in `~/.claude/skills`
or in a project's `.claude/skills`, and the app does not check that it
exists. Yours is `<name>` and the app's `hecaton:<name>`, so they never
clash.

**A project role's own skills** (#538) are in the `.claude/skills/` of the
repo its role file comes from, and its `skills` fact names them by their
own names, such as `game-dev`. Claude Code offers them only to a session
that starts in that repo, and every session with a role starts in the base
folder ([[claude-code-plugins]]). So:

- Where the base folder is the repo, Claude Code finds them itself, and the
  start is as for any role.
- Otherwise the app gives them through the repo skills plugin
  ([[glossary]]). At every start of the role's session, a restart on
  another model included, `writeRepoSkillsPlugin` writes a folder next to
  its brief, `<brief>.skills/`, holding only
  `.claude-plugin/plugin.json`, `{"name": "hecaton-repo", "skills":
  "./skills"}`, and a link named `skills` to the repo's `.claude/skills/`.
  `roleStartOptions` passes it as a second `--plugin-dir`, after the app's
  ([[sessions]]). Nothing else of the repo's `.claude` reaches the session.
- Inside the session such a skill is `hecaton-repo:<name>`, and the Skill
  tool finds it by its bare name too, so the role file and the brief's
  Skills paragraph name it as before.
- `roleSkillsRepo` finds the repo among the project's repos by the role's
  `repo`, its folder's name, so the path is the project's and never one
  from a role file. It is the repo's own folder, where the role file is
  read ([[project-roles]]), never a team's checkout. For a role pack
  (#600) it gives the folder found above the pack's file when the file was
  read: the nearest with a `.claude/skills/`, in a git repo or not,
  stopping before the home folder ([[reading-role-packs]]). It gives none
  for a role that is neither, for a repo the project no longer has, for a
  pack with no such folder, and for a folder that is the base folder, whose
  path is the base folder exactly ([[projects-and-repos]]).
  `writeRepoSkillsPlugin` writes nothing for a folder with no
  `.claude/skills/`.
- A skill two project roles share, such as `game-feel` for a game dev and
  a game tester, is kept once in that repo's `.claude/skills/`, and comes
  with each role that names it. So is a skill two role packs share, in the
  `.claude/skills/` above their files, such as their repo's
  ([[role-packs]]).

A built-in role, a role of yours and Generalist get no repo skills.

**What each shipped skill holds**, whose it is and what its test refuses,
is on [[shipped-skills]].

## Decisions

Nothing yet. Decision 40 (see [[decisions]]) puts a role's protocol in its
brief and its craft in skills. Why each shipped skill holds what it holds
is on [[shipped-skills]].

## Gotchas

- A `hecaton:` name in a project's more skills is not checked against the
  shipped skills, as it is in a role file ([[project-settings]]).
- A skill is read as it is: a `{{name}}` in it would reach the session
  unfilled. The tests of each skill check that it has none.
- A skill in a repo's `.claude/skills/` reaches a session only when the
  session starts in that repo, not in a base folder above it
  ([[claude-code-plugins]]). Only a project role gets the skills of a repo
  that is not the base folder, and only of its own repo; a role pack gets
  only those of the folder above its file: a skill in another repo of the
  project reaches none of their sessions.
- The link reads the repo's own folder as it is at the session's start, on
  whatever branch is checked out there, as a role pack's folder is. A skill changed on an issue's
  branch reaches the role's sessions only once the repo's own folder has
  it. After the app merges the change, the clean-up fast-forwards that
  folder when it is on the default branch with no changes to tracked files
  ([[repo-folder-after-merge]]); otherwise, or after a merge outside the
  app, pull there by hand.

## Known debt

- 2026-12-23 (#548): `writeRepoSkillsPlugin` writes `<brief>.skills/` only
  while the repo has a skills folder. If it later loses it, the old folder
  stays next to the brief. It is no longer passed, so it does no harm.
- 2026-12-23 (#548): if `linkFolder` cannot make the link, the start fails
  instead of starting without the repo's skills. That is loud, and fine.
