---
title: Skills
summary: The skills that ship with the app as one plugin named hecaton, how a role names one and how a typo is caught, skills of your own, and what each shipped skill holds.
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
- Tests: `src/main/roles/skills.test.ts`; a `describe` per skill in
  `src/main/roles/builtin.test.ts`, which reads it with `shippedSkill`
  ([[skill-and-brief-tests]]); and `e2e/skills.spec.ts`.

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
worker.md: "hecaton:skil-check" is not a skill that ships with the app. The app's skills are: hecaton:implementing, hecaton:interviewing, hecaton:leading-an-issue, hecaton:reviewing, hecaton:skill-check, hecaton:wiki, hecaton:writing-issues.
```

**Bring your own.** Any other name is a skill of yours, in `~/.claude/skills`
or in a project's `.claude/skills`, and the app does not check that it
exists. Yours is `<name>` and the app's `hecaton:<name>`, so they never
clash.

**The shipped skills.** Each but `skill-check` would work in a repo that has
never heard of Hecaton: it has no placeholder, since a skill is not filled
in, and names no command of the app and no marker, which its test checks.
What the app needs of a role is in its brief.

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
  `needs:jacob` is always planned first, and planning is rare. Five parts
  follow:
  - "Models and effort" (#432): where the project lets it, choose the model
    and effort of an agent of the team whose role the project leaves at
    its default, the least that does the job well. A small, clear change
    with a tight "done when", such as most `tech-debt` issues, can run on a
    smaller model or a lower effort; a change across several modules, or
    one that needs design judgement, keeps the default. The agent that
    reviews is never set below the agent that builds: where nothing else
    checks the work, as with no CI, its review is the safety net. In doubt, leave the default. Choose before
    the agent's step starts ([[lead-choice]]).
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
