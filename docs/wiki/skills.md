---
title: Skills
summary: The skills that ship with the app as one plugin named hecaton, how a role names one and how a typo is caught, and skills of your own.
updated: 2026-12-23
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
  `roleStartOptions`, which adds the folder to every start with a role.
- `src/main/roles/loader.ts`: `loadRoles`, which checks a role's `hecaton:`
  skills against the folder.
- `src/main/roles/format.ts`: `SKILL_NAME`, the rule for a skill's name.
- Tests: `src/main/roles/skills.test.ts` and `e2e/skills.spec.ts`. Each
  shipped skill's own test is on [[shipped-skills]].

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
  ([[claude-code-plugins]]). A project role's own skills are such skills
  ([[role-files]], #538).

## Known debt

Nothing yet.
