---
title: Claude Code plugins
summary: What was checked by hand about loading the app's skills into its own sessions as one plugin folder, with `--plugin-dir`, about a repo's own skills in a session started in a base folder above it, and about giving them to it as a second plugin.
updated: 2027-01-02
---

## What it does

The app ships the skills of its built-in roles and loads them into its own
sessions only (decision 40, see [[decisions]]). They reach a session as one
Claude Code plugin, loaded from a folder with `--plugin-dir`. This page holds
the hand check that chose that way and showed it works, the check that a
repo's own skills do not reach a session started in a base folder above the
repo (#533), and the check that chose how a project role's session gets
them anyway: a second plugin, the repo skills plugin (#538, [[glossary]]).
Which sessions get each folder is on [[sessions]], and how a role names a
skill on [[skills]].

The sessions themselves are on [[claude-code-sessions]]. The other hand checks
are listed there.

## Where the code is

- `resources/skills/`: the plugin. `.claude-plugin/plugin.json` names it
  `hecaton` and sets `"skills": "./"`, so each folder next to it with a
  `SKILL.md` is a skill. `skill-check/` is the proof skill.
- `src/main/roles/skills.ts`: `SHIPPED_PREFIX`, `hecaton:`; `readShippedSkills`
  lists the skills in the folder; `roleStartOptions`, which every start of a
  session with a role goes through, adds the folder.
- `src/main/sessions/claude.ts`: `startArgs` adds `--plugin-dir <folder>`, an
  absolute path, and a second `--plugin-dir` for the repo skills plugin.
- The repo skills plugin (#538): in `src/main/roles/skills.ts`,
  `REPO_PLUGIN` (`hecaton-repo`), `repoSkillsPluginDir` and
  `writeRepoSkillsPlugin`; in `src/main/roles/project-roles.ts`,
  `roleSkillsRepo`, which repo; in `src/main/platform/files.ts`,
  `linkFolder`, the link.
- `src/main/index.ts`: `skillsDir`, the app's `resources/skills`. Packaged, it
  is unpacked next to the app archive as real files (`asarUnpack` in
  `electron-builder.yml`).

## How it works

Checked by hand against Claude Code 2.1.332 on macOS on 2026-12-14 and
2026-12-15 (#202), with throwaway `hecaton-probe-*` background sessions in a
trusted folder that is not a git repository, started with the session markers
removed as the app does, and stopped and removed afterwards. The proof skill,
`skill-check`, answers the Hecaton skill check with a fixed line, "Hecaton
skills are loaded.", that is in no prompt, no brief and not in the skill's
description, so getting it shows the skill was loaded. Which skills a session
was offered, and which it called, was read from its transcript.

- **A plugin from a folder.** `claude --bg --plugin-dir <folder>` loads a
  plugin from a folder for that session only. `claude plugin validate` accepts
  the app's folder.
- **With `--bg`:** a probe asked to run the Hecaton skill check called the
  Skill tool with `hecaton:skill-check` and answered "Hecaton skills are
  loaded."
- **The name:** inside the session the skill is `hecaton:skill-check`: the
  plugin's name, a colon and the skill's name. That is the name in the
  session's list of skills and the one the Skill tool loads, so a role names it
  the same way.
- **No prompt:** loading it stopped on no permission prompt, in your default
  mode (`auto`) and with `--permission-mode manual`. No `--allowed-tools` rule
  is needed.
- **It lasts:** after `claude stop` and `claude attach` (the app's Restart)
  the session still had it. After a restart on the same conversation with
  `--resume <sessionId>` and `--plugin-dir` passed again (a **Model and
  effort** change) it had it too. Without `--plugin-dir` on that restart the
  skill was still named in the conversation's earlier list, but the Skill tool
  answered "Unknown skill: hecaton:skill-check": a copy started with flags
  keeps no plugin.
- **Only the app's sessions:** a probe started in the same folder without
  `--plugin-dir` was not offered the skill and could not run the check.
  Nothing was written to `~/.claude/skills`, `~/.claude/plugins` or the
  settings files: what changed there were only the times of Claude Code's own
  syncing, with no trace of the plugin. Claude Code did count the skill's uses
  in `~/.claude.json`, under `skillUsage`, as it does for every skill it
  loads; that file is outside `~/.claude` and loads nothing.
- **No clash:** with a copy of the folder in a temporary place that also had a
  skill named `grill-me`, like one in `~/.claude/skills`, the session listed
  both: yours as `grill-me`, with its own description, and the shipped one as
  `hecaton:grill-me`, which the Skill tool loaded by that name.
- **A folder that is gone:** a stopped session whose plugin folder had been
  removed resumed with `claude attach` with no error, and without the skill. A
  start whose `--plugin-dir` names a missing folder starts too, also without
  it.
- **The app's own arguments:** the last probes were started with the
  arguments the app builds, from `startArgs` and `roleStartOptions`, in a run
  from the source folder. An agent of a role of your own whose skills name
  `hecaton:skill-check`, started as `newRoleAgent` starts it (its brief with
  the skills paragraph, `--plugin-dir <checkout>/resources/skills` and the
  status line), was asked to run the check, called the Skill tool with
  `hecaton:skill-check` and answered "Hecaton skills are loaded." A chat
  started as `newChat` starts it (its own brief, the status line and the
  chat-name rule) was not offered the skill and said it had none.

So the app passes the folder on every start of a session with a role, a
restart on another model or effort included ([[sessions]]).

**A repo's skills from a base folder** (#533). Checked by hand against
Claude Code 2.1.352 on macOS on 2026-12-22, with four throwaway
`hecaton-probe-533-*` background sessions, started with `--bg` and the
session markers removed, stopped and removed afterwards, and their
transcripts read. The base folder held two git repos, `app` and `shop`,
each with `.claude/skills/probe-<repo>-skill/SKILL.md`, and as a control
the base folder had `.claude/skills/probe-base-skill/`.

- **Not from the base folder.** Started in the base folder with no tools, a
  probe was offered `probe-base-skill` and neither repo's skill: neither
  name occurs anywhere in its transcript.
- **Not after a read in the repo.** After it read `app/README.md` with the
  Read tool, the repo's skill was still not offered, and asked to load it,
  the Skill tool answered `Unknown skill: probe-app-skill`.
- **Not trusted inside the repo.** `claude --bg` started inside `app/`, a
  git repo below a trusted folder, was refused as not trusted
  ([[claude-code-sessions]]).

So a skill in a repo's `.claude/skills/` reaches a session only when the
session starts in that repo. Every session with a role starts in the
project's base folder ([[agent-start]]), so where the base folder holds
several repos, Claude Code does not give a project role its own skills
([[role-files]]). The app gives them through a plugin, below.

**Giving a repo's skills to a session in a base folder above it** (#538).
Checked by hand against Claude Code 2.1.352 on macOS on 2026-12-23, in the
same way, with `hecaton-probe-538-*` sessions. The base folder, in a
trusted checkout's git-ignored `test-results/`, held the same two repos and
control.

- **`--add-dir <repo>` is refused** before the session starts: ``Added
  folder not trusted: <path>. Leave out its --add-dir or, if you trust it
  and everything in its repository or below it, start `claude` there once
  and accept the trust prompt.`` A git repo below a trusted base folder is
  not trusted, and the app asks to trust only the folder a session starts
  in, not one given with `--add-dir` ([[untrusted-folder]]). It also
  takes a list, `--add-dir <directories...>` in `claude --help`, so it
  would swallow a prompt after it ([[claude-code-permissions]]).
- **`--plugin-dir <repo>/.claude` loads the repo's skills**, as
  `.claude:probe-app-skill`, and not the other repo's. With no manifest, a
  plugin is named after its folder.
- **A plugin folder loads more than skills.** A SessionStart hook in
  `<repo>/.claude/hooks/hooks.json` ran at start: its marker file appeared.
  Claude Code never runs that file for a project, and one in
  `<repo>/.claude/settings.json` did not run. As any plugin, it would also
  bring the folder's commands, agents and any `.mcp.json`.
- **A plugin's `skills` path must start with `./`.** `claude plugin
  validate` refuses an absolute one: `skills.0: Invalid string: must start
  with "./"`. A link does it: a plugin folder outside the repo, with
  `"skills": "./skills"` and `skills` a link to `<repo>/.claude/skills`,
  loaded the repo's skill through `--plugin-dir`. `claude plugin validate`
  only warns that it reads nothing inside a linked folder.
- **The bare name works.** A plugin's skill is `<plugin>:<name>` in the
  session's list, and the Skill tool, called with the bare `<name>`, loaded
  it too. So a role file names a repo's skill as before, such as `game-dev`.
- **The app's own arguments.** Started with what `writeRepoSkillsPlugin`,
  `roleSkillsRepo`, `roleStartOptions` and `startArgs` build, and a brief
  naming `hecaton:skill-check` and `probe-app-skill`, a probe ran both by
  those names and listed the repo's as `hecaton-repo:probe-app-skill`. It
  was not offered the other repo's skill, did not run the repo's hook, and
  stopped on no permission prompt in the default mode, `auto`.

So a project role's session whose repo is not the base folder gets the repo
skills plugin, a folder of the app's holding only a manifest and a link to
the repo's skills folder, as a second `--plugin-dir` ([[skills]]).

## Decisions

- 2026-12-14 (#202): the app's skills are loaded as one plugin folder with
  `--plugin-dir`. It was the first of three candidates and passed every check
  above. Ruled out, and not tried: an added folder (`--add-dir`), and the
  skill's text in the brief.
- 2026-12-23 (#538): a project role's own skills reach a session in a base
  folder above its repo through a plugin of the app's, holding only a
  manifest and a link to the repo's skills folder, so the session gets the
  repo's skills, as they are at each start, and nothing else of its
  `.claude`. Ruled out: `--add-dir <repo>`, tried and refused for a repo
  that is not trusted; `--plugin-dir <repo>/.claude`, tried, which runs the
  repo's `hooks/hooks.json` and would load its commands, agents and
  `.mcp.json`; a `skills` path naming the repo's folder, which a plugin
  may not have.

## Gotchas

- A copy started with `--resume` and flags keeps no plugin, with no error:
  pass `--plugin-dir` again on every start, through `roleStartOptions`.
- A missing plugin folder is no error either. Sessions of a run from a
  worktree that is later removed run on without the app's skills until they
  are started again from a folder that has them.
- The one trace outside a session is Claude Code's count of the skill's uses
  in `~/.claude.json`, which it keeps for every skill.
- Never pass a repo's `.claude/` folder, or any folder a repo controls, as a
  plugin: Claude Code runs its `hooks/hooks.json`, which it never runs for a
  project, and loads its commands, agents and `.mcp.json` too.
- A link inside a plugin folder loads, though `claude plugin validate` warns
  that it reads nothing inside it. The validator is no test of the link.

## Known debt

Nothing yet.
