---
name: making-roles
description: Making a project role, a variant of a built-in role at its step with knowledge of its own, and turning a role someone describes into one issue that adds its role file, its skill and its icon to the project's repo. Use when someone describes a role they want in a project, such as "a worker that knows game dev", or when you build an issue that adds a project role.
---

# Making a project role

Someone describes a role they want in a project, such as "a worker that
knows game dev". You turn it into one issue in the project's repo that adds
the role, and it is built and reviewed like any other change. Never write a
role into a repo with no issue and no review.

The same rules say how each part is made, for whoever builds the issue.

## What a project role is

A project role is a variant of a built-in role at its step: the same job,
with knowledge of its own. It runs on that role's brief and its skills, and
has its own skills too. The steps and their built-in roles:

| Step | Built-in role | Its job |
| --- | --- | --- |
| `before` | planner | Makes an issue clear with the person before anyone builds it |
| `build` | worker | Builds the issue and opens its pull request |
| `review` | reviewer | Reviews the pull request and gives a verdict |
| `after` | librarian | Keeps the wiki and the docs once the pull request is approved |

- Find the one step whose job the described role does. "A worker that
  knows game dev" builds, so it is at `build`. "Someone who checks every
  pull request for frame drops" reviews, so it is at `review`.
- If it does not fit one step's job, such as a role that both builds and
  reviews, or one that leads the issue's team, say so to the person. Do not
  invent a new kind of role, and do not stretch a step to fit.

## A role, or more skills

A project role is for the issues that need what it knows, in place of the
built-in role. Knowledge that every issue of the project needs may be better
as more skills for the built-in role: a project's settings can give a role
more skills, in the field "More skills for" that role, and every agent of
the role then has them.

Recommend one of the two, and say why:

- **A project role** when only some issues need it, such as a game dev
  worker in a project that also has a web site to build.
- **More skills** when every issue needs it, such as the house style of a
  project that is one game and nothing else.

With more skills, the issue adds the skill alone, and says that the person
adds its name to the role's more skills once it is merged.

## A role several projects need

A role several projects need, such as a game tester for every game someone
makes, is kept once, in the repo whose knowledge it is, such as a repo of
notes on making games. Never copy it into each project: copies drift apart,
and a change to the one role reaches every project that loads it.

- Keep its file outside `.hecaton/roles/`, in a folder of its own such as
  `roles/`, with its icon next to it, so the repo that holds it does not have
  it as a role of its own. The file is a project role's, as below.
- Each project that needs it loads it with Load role… in Settings > Roles,
  which picks its file on this computer. Only that project has it. A project
  loads only the roles it wants, such as the game tester alone.
- A skill two such roles share, such as game feel, is kept once in that
  repo's `.claude/skills/`. A loaded role gets the skills of the nearest
  `.claude/skills/` above its file.
- So its issue goes to the repo whose knowledge it is, never to the projects
  that will load it.

## The role file

`.hecaton/roles/<name>.md` in the repo: its facts between two lines of three
dashes, and nothing after them.

```markdown
---
name: game-dev
title: Game dev
description: Builds gameplay in Godot, with game design and game feel in mind
step: build
skills: [game-dev]
---
```

- `name`: lower-case letters and digits, with single dashes between. Name
  the file after it. Not the name of a built-in role, nor `chat`, `talk` or
  `explain`, nor that of a role the project has already: look in
  `.hecaton/roles/` in each of its repos first.
- `title` and `description`: what the person sees. The description says in
  one line what the role does and which issues it is for, since the
  taskmaster picks a role for an issue by its title and description.
- `step`: `before`, `build`, `review` or `after`. Never `lead`.
- `skills`: the role's own, such as its skill below. Leave out the built-in
  role's skills: it has them already.
- `model` and `effort`: leave them out unless the person asks for them.
- Never `edits-files`, `approval-counts` or `read-only-from-bar`: the role
  takes them from the built-in role at its step. And no brief: text after
  the facts makes the file invalid. What the role knows goes in its skill.

## The skill

What the role knows goes in a skill in the same repo, at
`.claude/skills/<name>/SKILL.md`, with a `name` and a `description` that
says what it holds and when to use it.

- Craft only: what to look for, what to prefer, what to avoid, and why. How
  the role does its job, such as how it builds a change or reviews one, is
  the built-in role's already.
- Distilled from the sources, in your own words. Never a copy of a book or a
  post, and no long quotes.
- Each point says where it came from, such as `(from: <source>)`, and a
  list of the sources ends the skill, with a link or a title for each.
- Short: only what changes what an agent does. Cut what any agent knows.
- A skill two roles share, such as game feel for a game dev and a game
  tester, is kept once in that repo's `.claude/skills/`, and each role names
  it in its `skills`. Never copy it into a second skill.

## The sources

- Use the files and links the person gives. Read each one you can before
  you write the issue.
- An agent cannot reliably open some sources itself, such as Instagram
  posts, videos or pages behind a login. Ask the person for their text or
  screenshots, and write out in the issue what they hold, so that whoever
  builds it has them. For a book, ask which points the person means, or for
  the passages.
- A source that cannot be read is named in the issue as missing. Never
  guess what it says.

## The icon

`.hecaton/roles/<name>.svg`, next to the role file and named as it is. One
drawing, shown 68 px wide in the agent bar and 16 px wide in the list of
agents, on a purple tile.

- A view box of 48 by 48: `viewBox="0 0 48 48"`.
- One simple picture that fills the square and still reads at 16 px: one
  object, no scene, no words.
- The shapes `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and
  `polygon`, in groups `g` if you like. Everything else is dropped, such as
  `text`, `image`, `use`, `defs`, gradients, filters and opacity.
- Three colours: cream `#f3eee3`, gold `#f2b544` and purple `#2d1e49`, each
  as an attribute, such as `fill="#f2b544"`. A colour in `style` is
  dropped, and any other colour becomes the nearest of the three.
- In the style of the built-in emblems: cream shapes with a gold rim, gold
  parts, and details in purple. The tile is purple, so put purple only on
  cream or gold.
- Lines at least 3 wide, one pixel at 16 px. A thinner line fades.
- At most 64 KB. Write it by hand: editors such as Inkscape put the colours
  in `style`.

The planner's emblem, a scroll, as such a file:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <path d="M11 9h26v30H11z" fill="#f3eee3" stroke="#f2b544" stroke-width="3.6"/>
  <path d="M17 20.5h14M17 27.5h9" fill="none" stroke="#2d1e49" stroke-width="3.6"/>
  <path d="M9 4h30a4.5 4.5 0 0 1 0 9H9a4.5 4.5 0 0 1 0-9z" fill="#f3eee3" stroke="#f2b544" stroke-width="3.6"/>
  <path d="M9 35h30a4.5 4.5 0 0 1 0 9H9a4.5 4.5 0 0 1 0-9z" fill="#f3eee3" stroke="#f2b544" stroke-width="3.6"/>
</svg>
```

With no drawing, or one that breaks these rules, the role still works and
shows the first letter of its title.

## The issue

One issue in the project's repo that adds all three: the role file, its
skill and its icon. In a project with several repos, it is the repo whose
work the role does; for a role several projects need, the repo whose
knowledge it is. It holds:

- The role: its name, title, description and step, and why that step.
- What the skill should hold: the points the person cares about.
- The icon's picture in a few words, such as "a game controller, cream with
  a gold rim and purple buttons".
- The sources: each link, file or text, and each one that is missing.
- In the notes for the builder: "Load the `hecaton:making-roles` skill. It
  says how the role file, the skill and the icon are made."

With more skills in place of a role, the issue adds the skill alone, with
its sources, and names this skill the same way.
