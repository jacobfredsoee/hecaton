---
title: Shipped skills
summary: What each skill that ships with the app holds and whose it is, what its test refuses, and why each holds what it holds.
updated: 2027-01-01
---

## What it does

The app ships the craft of its built-in roles as skills, one Claude Code
plugin loaded into every session with a role, where a role names each as
`hecaton:<name>` ([[skills]]). A role's brief holds its protocol with the
app, and its skills the craft (decision 40, see [[decisions]]). This page
says what each skill holds.

None has a placeholder, since a skill is not filled in, or names a command
of the app or a marker. The test of each but `skill-check` checks it with
`appProtocolIn` ([[skill-and-brief-tests]]). What the app needs of a role is
in its brief.
Each but `skill-check` and `making-roles` would work in a repo that has
never heard of Hecaton. `making-roles` is about the app's own roles, so it
names their folder, `.hecaton/roles/`, the built-in roles, and itself for
whoever builds the issue it writes.

## Where the code is

- `resources/skills/<name>/SKILL.md`: one folder per skill.
- Tests: a `describe` per skill in `src/main/roles/builtin.test.ts`, such
  as "the making-roles skill", and `implementing`'s in
  `src/main/roles/skills.test.ts`. Each reads its skill with `shippedSkill`
  ([[skill-and-brief-tests]]).

## How it works

- **`skill-check`**, the proof skill: asked to run the Hecaton skill check, a
  session that has the app's skills answers with the one line "Hecaton
  skills are loaded." It stays as a way to see that a session has them. No
  built-in role names it.
- **`implementing`** (#203), the worker's: building a change in a project's
  own style. Read before you write: the project's rules, the wiki where the
  instructions or `CLAUDE.md` say or else at `docs/wiki/index.md`, the issue
  with its comments, and the code around the change. Match what is there,
  following a pattern that looks wrong while saying so in the pull request,
  with the rule of three (#236). A test for every behaviour the issue asks
  for, of what the code does and not how it is built; for a bug, a failing
  test first, seen to fail and then to pass. Keep the docs the change makes
  false up to date, unless the instructions say someone else keeps them.
  Stay inside the issue. Every worker session loads it, so it is kept under
  100 lines. Who keeps the docs is the brief's to say: in a team with a
  librarian, the worker's Sign-off section leaves them to it
  ([[sign-off]]), and otherwise the worker keeps them.
- **`reviewing`** (#204), the reviewer's: two readings kept apart, whether
  the change does what its issue asks, judged against the issue, and whether
  it is good work, with the rule of three; the filing bar, which decides what
  each finding becomes and keeps open issues few; and how to write a
  finding. What the bar needs from this app, such as the first line of a
  filed issue, is in the reviewer's brief.
- **`interviewing`** (#205), the planner's: read first and never ask what can
  be looked up, saying what was looked up and what is assumed; one question
  at a time, each with a recommended answer and why; settle first what other
  answers depend on; ask what the thing should do and what the person will
  see, and leave how it is built to the builder; stop when nothing is left
  to guess, end with the list of what was decided, and change nothing before
  the person says yes.
- **`writing-issues`** (#205), the planner's too: one issue is one pull
  request in one repo; split by behaviour a person can see, with "Blocked
  by" lines for direct blockers only; the project's own issue style and
  words; what an issue holds, with notes for the builder kept apart; written
  for an agent that has only the issue; search before proposing; from an
  idea, interview, propose the list and file it in blocker order once it is
  approved; and when updating an issue, never delete the person's text, and
  date what is added.
- **`making-roles`** (#535), the planner's third, and for whoever builds the
  issue it writes: turning a role someone describes into one issue in the
  project's repo that adds a project role ([[role-files]]). In eight parts:
  - What a project role is: a variant of the built-in role at one step, with
    a table of the four steps and their roles. Find the step whose job the
    role does; one that fits none is said to fit none, and no new kind of
    role is invented.
  - A role, or more skills for the built-in role ([[project-settings]]):
    recommend one and say why, a role when only some issues need it, more
    skills when every issue does. With more skills the issue adds the skill
    alone.
  - A role several projects need (#577, #600): kept once, in the repo
    whose knowledge it is, never copied into each project, since copies
    drift apart. Its file is outside `.hecaton/roles/`, in a folder of its
    own such as `roles/`, with its icon next to it, so that repo does not
    have it; each project that needs it loads it with Load role…, only the
    roles it wants; a skill two such roles share is kept once in that
    repo's `.claude/skills/` ([[role-packs]]). Its issue goes to that repo,
    never to the projects that will load it.
  - The role file, `.hecaton/roles/<name>.md`, with an example: its facts and
    nothing after them, never `lead`, and none of the facts the role takes
    from the built-in role. Its description says what the role does and
    which issues it is for, since the taskmaster picks a role by its title
    and description ([[lead-pick]]).
  - The skill, `.claude/skills/<name>/SKILL.md` in the repo: craft only,
    distilled in the agent's own words, never a copy of a book or a post,
    each point with where it came from. A skill two roles share is kept
    once there, and each role names it.
  - The sources: read what the person gives; ask for the text or
    screenshots of what an agent cannot reliably open, such as Instagram
    posts, and write it out in the issue; name a source that cannot be read
    as missing, and never guess at it.
  - The icon, `.hecaton/roles/<name>.svg`, as [[role-drawings]] reads it: 48
    by 48, the kept shapes, the three colours as attributes and never in
    `style`, one picture that reads at 16 px, lines at least 3 wide, in the
    built-in emblems' style. The example is the planner's small emblem as
    plain SVG.
  - The issue: one, in the repo whose work the role does, or for a role
    several projects need the repo whose knowledge it is, adding all three,
    listing the sources, and telling the builder to load
    `hecaton:making-roles`.
- **`wiki`** (#214), the librarian's: the rules of [[wiki]], written for a
  session, in seven parts: what goes where (`CLAUDE.md`, the wiki, other
  docs, and never Claude's memory); the shape of a page; the rules that keep
  it small and true; how it starts; Known debt; several repos; and
  answering a question.
- **`leading-an-issue`** (#211), the taskmaster's: the rule of decision 34
  in full. Read the issue with every comment, its labels, and what it names
  or touches. Plan when you would have to guess what the owner wants, never
  when something can only be looked up: plan first when the issue holds an
  open choice only the owner can make, is too big for one pull request in
  one repo, contradicts the wiki, the design or the project's rules, or is
  too vague to tell what the problem is; not when only the how is missing.
  A small gap with one obvious answer goes to the build, with the assumption
  in one comment that starts with "Assumption:". An issue labelled
  `needs:human` is always planned first, and planning is rare. Five parts
  follow:
  - "Models and effort" (#432): where the project lets it, choose the model
    and effort of an agent of the team whose role the project leaves at
    its default, the least that does the job well. A small, clear change
    with a tight "done when", such as most `tech-debt` issues, can run on a
    smaller model or a lower effort; a change across several modules, or
    one that needs design judgement, keeps the default. The agent that
    reviews is never set below the agent that builds: where nothing else
    checks the work, as with no CI, its review is the safety net. In doubt,
    leave the default. Choose before the agent's step starts
    ([[lead-choice]]).
  - "Roles of the project" (#222): where its brief lists roles of the
    project, each a variant of the built-in role at its step, pick the role
    that runs each step by what the issue is about. A project role when the
    issue's work is what its description says, such as gameplay for a game
    dev; the built-in role when the issue is about something else, or about
    more than the role knows. In doubt, pick nothing. Pick before the step
    starts, and before choosing its model or effort ([[lead-pick]]).
  - "Going back later" (#212): until the merge it can send an issue back to
    planning. When an agent fails, read its reason first: plan when it is
    about what the issue asks; for anything else, such as a broken tool, a
    missing login or checks that keep failing, ask the owner in one line
    with what failed and a suggestion. Never do that agent's work.
  - "Questions from your team" (#213, #220): one of four moves per question.
    Answer it when it can be looked up in the issue, the code or the wiki,
    after looking it up and saying where; an answer never changes what the
    issue asks. Have it looked up when the wiki does not answer it but the
    code, its history or old issues can, by asking whoever keeps the
    project's knowledge, in a question that stands alone. Send the issue
    back to planning when the answer would change what is built. Pass it to
    the owner, with one line on why, when none of these fits. A guess is not
    an answer.
  - "Filing what the issue taught" (#219): once the pull request is approved
    and signed off, read every sign-off. Skip the filing only when every
    part of every sign-off says "Nothing."; let it run when any part says
    something, however small, or when a sign-off of an agent that built or
    reviewed the pull request is missing. In doubt, let it run.

## Decisions

- 2026-12-14 (#193): the shipped skills are the app's own, written for its
  roles in the roles round. Matt Pocock's skills
  (`github.com/mattpocock/skills`) are a source of ideas, such as the two
  readings of his `code-review`, `tdd`, the interview loop of `grilling` and
  his rules for writing for agents. Ruled out: making them a dependency.
- 2026-12-15 (#236): the limit of the `implementing` skill went from 80
  lines to 100, to make room for the rule of three, which it shares with
  `reviewing`. The test in `skills.test.ts` holds it. Ruled out: keeping 80
  lines, which left the rule no room.
- 2026-12-23 (#535): `making-roles` may name "hecaton" and the built-in
  roles, which the other shipped skills may not ([[skill-and-brief-tests]]):
  it is about the app's own roles, so it names `.hecaton/roles/` and maps
  each step to its built-in role. It still holds no placeholder, command or
  marker. This was the taskmaster's assumption on the issue.
- 2026-12-23 (#535): the icon example in `making-roles` is the planner's
  small emblem. A project role has one drawing for both sizes
  ([[role-drawings]]), and the large drawings' lines, 1.6 wide, fade at 16
  px, where the small ones' 3.6 do not; it is also the one built-in emblem
  with all three colours and its purple only on cream. Ruled out: the
  worker's hammer, whose purple edge is lost on the purple tile
  ([[icons-and-emblems]]), and any large drawing.
- 2026-12-27 (#552): `leading-an-issue` plans first one fixed label,
  `needs:human`, which names nobody, now that the repo is public. Its test
  in `src/main/roles/builtin.test.ts` also checks that the skill no longer
  names `needs:jacob`. Ruled out: any label that starts with `needs:`, the
  first reading of the issue, since Jacob chose one fixed label.

## Gotchas

Nothing yet.

## Known debt

- 2026-12-23 (#543): `resources/skills/making-roles/SKILL.md`, "The icon",
  says a drawing that breaks its rules still lets the role show its letter.
  Only some do ([[role-drawings]]): colours in `style` are drawn all in
  purple, invisible on the purple tile, and thin lines are drawn too. The
  `style` rule is stated just above it.
- 2026-12-23 (#543): `resources/skills/making-roles/SKILL.md`, "The role
  file", leaves a role in your roles folder out of the names a project role
  may not take, which `projectRuleBroken` refuses too. An agent in the
  project's repo cannot see that folder.
