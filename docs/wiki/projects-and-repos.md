---
title: Projects and repos
summary: How adding a base folder makes a project, which of its folders become repos and why others cannot be used, and how the project tabs are ordered and moved.
updated: 2026-12-15
---

## What it does

Adding a base folder creates a project (decision 2, see [[decisions]]). The
app finds the git repositories in it, the project's repos, and shows the
folders it cannot use with the reason, never silently dropped. Each project is
a tab across the top of the window, with its own issues, agents, teams and
settings ([[project-settings]]). The tabs can be dragged into any order, as in
Chrome, or moved from the keyboard, and the order is kept across restarts
(#183).

## Where the code is

- `src/main/projects/discovery.ts`: `discoverRepos(baseFolder)` returns the
  repos and the unusable folders. It reads at most 8 repos at once
  (`GIT_PROCESSES_AT_ONCE`, with `mapLimit`).
- `src/main/projects/remote.ts`: `parseGitHubRemote(url)` gives the owner and
  name from the origin URL, or the reason it cannot. `withoutCredentials`
  takes a token out of a URL.
- `src/main/projects/store.ts`: `ProjectStore`, with `add`, `remove`,
  `select`, `move`, `rescan` and `rescanAll`, over `projects.json`
  ([[data-on-disk]]).
- `src/shared/projects.ts`: `Repo`, `UnusableRepo`, `ProjectView` and
  `ProjectsState`.
- `src/main/index.ts`: rescans every project at start.
- `src/renderer/src/projects/ProjectTabs.tsx`: draws the tabs and handles the
  pointer, Escape and the keys. `tabDrag.ts` holds the pure parts:
  `DRAG_THRESHOLD`, `startsDrag`, `dragShift`, `dropIndex`, `tabShifts`,
  `moveKeyStep` and `tabPlaceText`.
- `src/renderer/src/projects/ProjectBox.tsx`: the base folder, **Rescan** and
  the folders that cannot be used.
- IPC: `projects.add`, `projects.remove`, `projects.select`, `projects.move`,
  `projects.rescan`, and the event `projects.changed`.
- Tests: `discovery.test.ts`, `remote.test.ts` and `store.test.ts` in
  `src/main/projects/`, `tabDrag.test.ts`, and `e2e/projects.spec.ts`,
  `e2e/tab-order.spec.ts` and `e2e/project-tabs.spec.ts`.

## How it works

**Finding the repos.** Discovery runs when a project is added, again for every
project at start, one project at a time, and from **Rescan**.

- If the base folder is a git repository, it is the project's only repo.
- Otherwise every direct child folder that is a git repository is a repo, in
  the order of their names. That is the order of the project's repos wherever
  the app lists them.
- A child whose `.git` is a file, a linked worktree, is not a repo: "A linked
  worktree, not a repository of its own".
- A repo needs an origin on `github.com`. The owner and name come from its
  URL, in the `https://`, `git@`, `ssh://`, `http://` or `git://` form.
- The default branch is what `origin/HEAD` points to, or else `origin/main`,
  or else `origin/master`.

A folder that cannot be used is listed with its reason:

- "The folder does not exist".
- "It has no origin remote", or `git:` and git's error when the origin cannot
  be read for another reason, such as a repo owned by another user.
- An origin that is not a GitHub repository, from `parseGitHubRemote`: "The
  origin is on <host>, not github.com", "Not a git remote URL: <url>",
  "Unsupported remote URL: <url>" for a scheme other than `https`, `http`,
  `ssh` or `git`, or "Not a GitHub repository URL: <url>" when the path is not
  `owner/name`. The URL is shown without its user name or password.
- "Its default branch is unknown. Run `git remote set-head origin --auto` in
  it, then rescan."
- Anything else that goes wrong reading the folder, with the first line of its
  error.

**The tab order** is the order of `projects` in `projects.json`. The main
process keeps it and changes it on `projects.move`, with the project's id and
its new place. The window draws the order it gets back and holds none of its
own.

- **Drag a tab** left or right along the strip. It follows the pointer, and
  the other tabs slide aside in about 150 ms to show where it will land; with
  reduced motion they jump instead. Only the way along the strip counts, so
  moving the pointer up or down does not end the drag, and a tab is never
  dragged out into a window of its own. It lands in the place nearest to
  where it is drawn: it passes a neighbour once it is over half of it, and
  at either end it takes the end place. `dropIndex` decides, from the tabs'
  positions and the pointer's x.
- **Escape** while dragging puts the tab back where it was.
- **A click still selects.** A press that moves no more than 4 pixels along
  the strip is a click. A drag does not change which project is selected, and
  pressing × never starts one.
- **From the keyboard**, Option+Shift+Left and Option+Shift+Right (Alt+Shift
  on Windows) move the focused tab one place. The focus stays on it, and a
  screen reader hears its new place, such as "hecaton, 3 of 7".

## Decisions

Nothing yet.

## Gotchas

- A base folder that is itself a linked worktree is accepted as the only
  repo. Only a child folder with a `.git` file is skipped.
- A child folder that is a symbolic link is skipped without a reason.
- Adding a folder that is already a project, by its real path, only selects
  that project.
- While a drop waits for the new order, a new press and the move keys are
  ignored.

## Known debt

Nothing yet.
