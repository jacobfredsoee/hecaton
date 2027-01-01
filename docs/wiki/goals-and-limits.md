---
title: Goals and limits
summary: What Hecaton is for, and the limits of its first version.
updated: 2027-01-01
---

## What it does

Hecaton is for getting issues built and merged by Claude Code agents, with
you in the loop only where you are needed. Its goals:

- Pick an issue and get a team working on it, such as a worker and a
  reviewer, with no terminal juggling.
- See every session's state at a glance, and know at once when one needs you.
- Talk to any session in a real Claude Code terminal inside the app.
- Merge with a button, or automatically, behind gates that are checked in
  code.
- Work for any project: a single repo (memini) or a folder of several repos
  (finansberegner).

## Where the code is

Where the limits below hold:

- `src/main/platform/`: the one module with code for one operating system,
  and the only one that spawns processes.
- `src/main/forge/forge.ts`: the `Forge` interface, the app's one way to
  GitHub. `GhCliForge` in `src/main/forge/gh.ts` implements it with `gh`.
- `src/main/security.ts`: the window's security rules. Nothing in the app
  opens a network port.
- `src/main/pairs/gates.ts`: the merge gates, a pure function over what
  GitHub and the team's event log say.
- `src/main/projects/discovery.ts`: finds a project's repos, the base folder
  itself or its direct children.

## How it works

The limits of the first version, and how each keeps a later goal open:

- **One computer, one person.** No accounts, and no network access to the
  app: it opens no port (decision 15, see [[decisions]]).
- **macOS first.** Windows comes next (#306), one issue per part, each unit
  tested on the Mac with the platform passed in, such as keep awake (#461,
  [[keep-awake]]). The app is packaged and installed there since #462
  ([[packaging-and-installing]]). The app was checked by hand on a
  real Windows PC on 2027-01-01 (#464): the teams of #572, #582, #581 and
  #586 went through to merge on builds before 1.2.5, and the other steps were
  checked on 1.2.5. A review account was not tried there ([[approval]]). The
  pre-PR checks pass on one too (#582, [[checks-on-windows]]). WSL is a later
  goal. Code for one operating system stays in `src/main/platform/`.
- **GitHub only**, reached through the `gh` command. Other forges are a later
  goal, so forge access stays behind the one `Forge` interface.
- **One issue is one repo and one pull request** (decision 3). A worker that
  needs a change in another repo files an issue there (decision 4).

## Decisions

- 2026-12-11 (#1): the first milestone was a beta that could build the rest
  of Hecaton through itself: add this repo as a project, start a pair on an
  issue, get it reviewed, merge it. Everything else waited until then, so
  that Hecaton would be built with Hecaton as early as possible. Reached on
  2026-12-12, when Jacob's beta check closed (#27). Ruled out: building what
  came after the beta first, such as the team led by a taskmaster, which was
  designed in the second design talk, the roles round of 2026-12-14 (#193).

## Gotchas

- The limits are those of the first version, and meant to be lifted. Code for
  one operating system outside `src/main/platform/`, or a call to `gh` outside
  `src/main/forge/`, makes that harder. `CLAUDE.md` rules out both.

## Known debt

- 2026-12-15 (#279): the opening paragraph of `CLAUDE.md`, under its title,
  says Hecaton runs worker and reviewer sessions on an issue. Since #198 a
  team is made of the roles the project has on (decision 23), since #326
  every built-in role by default, as [[index]] says. Part 14 of the move
  (#276) rewrote the paragraph after it, on the wiki, and left this one as
  it was.
