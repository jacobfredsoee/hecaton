---
title: Projects and repos
summary: How adding a base folder makes a project, its name and id, which of its folders become repos and why others cannot be used, the project box on top of the issue list, and how the project tabs are ordered and moved.
updated: 2026-12-31
---

## What it does

Adding a base folder creates a project (decision 2, see [[decisions]]). The
app finds the git repositories in it, the project's repos, and shows the
folders it cannot use with the reason, never silently dropped. Each project is
a tab across the top of the window ([[project-tabs]]), with its own issues, agents, teams and
settings ([[project-settings]]). On top of its issue list, the project box
shows its base folder, **Rescan** and its repos (#111, #126). The tabs can
be dragged into any order, as in Chrome, or moved from the keyboard, and the
order is kept across restarts (#183).

From a terminal, `hecaton <folder>` selects the project that holds the
folder, or adds the folder as + does when no project holds it (#303): see
[[hecaton-command]].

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
- `src/main/projects/open-folder.ts`: which project a folder from the
  command line opens, `chooseOpen`, and opening it ([[hecaton-command]]).
- `src/main/index.ts`: rescans every project at start.
- `src/renderer/src/projects/ProjectTabs.tsx`: draws the tabs and handles the
  pointer, Escape and the keys. `tabDrag.ts` holds the pure parts:
  `DRAG_THRESHOLD`, `startsDrag`, `dragShift`, `dropIndex`, `tabShifts`,
  `moveKeyStep` and `tabPlaceText`.
- `src/renderer/src/projects/ProjectBox.tsx`: `ProjectBox`, the base
  folder, **Rescan**, the repos and the folders that cannot be used, with
  its words from `projectBoxText.ts`: `projectBoxToggleName`,
  `projectBoxToggleTitle` and `projectBoxNote`.
  `src/renderer/src/layout/useProjectBoxOpen.ts` keeps it open or collapsed,
  a call of `useKeptLayout` ([[kept-layout]]), through
  `LayoutStore.setProjectBoxOpen` in `src/main/layout/store.ts`.
- IPC: `projects.add`, `projects.remove`, `projects.select`, `projects.move`,
  `projects.rescan`, `layout.setProjectBoxOpen`, and the event
  `projects.changed`.
- Tests: `discovery.test.ts`, `remote.test.ts` and `store.test.ts` in
  `src/main/projects/`, `tabDrag.test.ts`, `projectBoxText.test.ts`,
  `src/main/layout/store.test.ts`, and `e2e/projects.spec.ts`,
  `e2e/tab-order.spec.ts` and `e2e/project-tabs.spec.ts`.

## How it works

**A project's name and id.** A project's name is its base folder's name.
Its id is that name made a slug of at most 50 characters (`uniqueId` in
`src/main/projects/store.ts`, with `slugify`), with `-2`, `-3` and so on
when a project of the app has it already. Every session name has the id
([[session-names]]), and a role pack names the project it comes from by it
([[role-packs]]). A project removed and added again gets the same id back,
unless another project took it meanwhile, so a pack added from it comes
back with it.

**Finding the repos.** Discovery runs when a project is added, again for every
project at start, one project at a time, and from **Rescan**.

- If the base folder is a git repository, it is the project's only repo,
  and its path is the base folder itself, exactly. `roleSkillsRepo` relies
  on that to tell a repo that is the base folder ([[skills]]).
- Otherwise every direct child folder that is a git repository is a repo, in
  the order of their names. That is the order of the project's repos wherever
  the app lists them.
- A child whose `.git` is a file, a linked worktree, is not a repo: "A linked
  worktree, not a repository of its own".
- A repo needs an origin on `github.com`. The owner and name come from its
  URL, in the `https://`, `git@`, `ssh://`, `http://` or `git://` form.
  `readRepo` in `discovery.ts` reads the URL as configured, with
  `git config --get remote.origin.url`, before any `url.<base>.insteadOf`
  rewriting, since a rewrite changes only how git reaches the repo. Only
  when that is not a GitHub URL does it read `git remote get-url origin`,
  which applies the rewriting. The end-to-end tests rely on it
  ([[test-repos]]).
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

**The project box (#111, #126).** On top of the issue list, in the right
pane: the base folder, **Rescan**, and the repos, each with its default
branch, then the folders that cannot be used, with why.

- It starts collapsed to one line: a disclosure arrow, the folder and
  **Rescan**. A click on the arrow, or on the folder, opens it and shows the
  repos; another closes it. **Rescan** works while it is collapsed and
  leaves it collapsed.
- A problem is not hidden: collapsed, the line also says "1 folder cannot
  be used", "2 folders cannot be used" or "No git repositories found" in
  the warning colour, and opening the box shows the details.
- The arrow is a button named "Show repos" or "Hide repos", with
  `aria-expanded`; collapsed, its tooltip counts the repos, "Show 4 repos".
- Open or collapsed is one choice for the whole app, not one per project,
  like the pane widths ([[pane-sizes]]): the main process keeps it in
  `layout.json` ([[kept-layout]]), and with nothing saved the box is
  collapsed.
- It stays in place while the list scrolls under it. In a narrow pane a
  long path is cut at the start, so the project's own folder stays in
  sight, with the full path on hover, and the repos wrap onto more lines.
  The box takes at most 40% of the pane's height and scrolls on its own past
  that, so a project with many repos leaves room for the list.
- With no project added, it says how to add one: "Add a project folder with
  + to get started."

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
  on Windows) move the focused tab one place. The focus stays on it, the row
  scrolls to keep it in view ([[project-tabs]]), and a screen reader hears
  its new place, such as "hecaton, 3 of 7".
- **A drag on a scrolled row** still lands where the tab is drawn: the drop
  place is worked out from how far the pointer moved.

## Decisions

- 2026-12-12 (#126): the project box starts collapsed, and open or collapsed
  is one choice for the whole app, kept by the main process. In a project
  with several repos the open box took much of the list's height, for
  something you rarely look at. Ruled out: the box always open, and a choice
  per project.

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
