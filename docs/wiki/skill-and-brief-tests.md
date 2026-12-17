---
title: Skill and brief tests
summary: How a test reads a shipped skill with shippedSkill or cuts one step out of a brief with stepOf, what a shipped skill's test refuses, and the debt in both.
updated: 2026-12-17
---

## What it does

Two helpers read the Markdown the app ships, for the tests that check it:
`shippedSkill` reads a shipped skill ([[glossary]]), and `stepOf` cuts one
step out of a rendered brief ([[briefs]]). The other helpers tests share,
and when a builder goes in `test/helpers/`, are on [[test-helpers]].

## Where the code is

- `test/helpers/skills.ts`: `shippedSkill(name)`, a shipped skill read for
  the tests that check it.
- `src/main/roles/builtin.test.ts`: `role(name)`, a built-in role as loaded,
  and `stepOf(brief, n)`, one step of a rendered brief.
- The tests of the shipped skills: `src/main/roles/skills.test.ts` and
  `src/main/roles/builtin.test.ts` ([[skills]]).

## How it works

- A test that checks a shipped skill reads its `SKILL.md` with
  `shippedSkill(name)`, which returns `{ text, facts, body, flat }`:
  - `text`: the whole file.
  - `facts`: the front matter between the two `---` lines, such as
    `name: wiki`.
  - `body`: everything after the front matter.
  - `flat`: the body with every run of white space made one space.
- A test that checks one step of a brief cuts it out of the rendered brief
  with `stepOf(brief, n)`. It returns step `n` without its number, from the
  line that starts with `n. ` up to the line that starts with `n + 1. ` or
  `## `, whichever comes first, with every run of white space made one space,
  so a test matches a sentence that breaks across lines. It throws
  `No step n` when the brief has no such step, as `role()` throws for a
  missing role. It relies on the layout of a brief ([[briefs]]): steps
  numbered at column 0, one after another, every other line of a step
  indented, and a `## ` heading after the last. A cut by section heading,
  such as `## Sign-off`, or of a code block in a skill's body, is not a step,
  and is written out in its test.

## Decisions

- 2026-12-15 (#248): the front matter of a shipped skill is split in one
  place, `shippedSkill` in `test/helpers/skills.ts`, moved there from
  `builtin.test.ts` with the `{ text, facts, body, flat }` shape #246 gave
  it, so the tests already using it did not change. Ruled out: the five
  copies of the split in `skills.test.ts` and `builtin.test.ts`, which had to
  change together.
- 2026-12-15 (#315): a step of a brief is cut in one place, `stepOf` in
  `builtin.test.ts`, so a new layout of a brief or a new way for a step to
  end is one change. It has no option: it always flattens the white space,
  and every step ends at the next step or the next `## ` heading, which cuts
  the last step at the heading after it with no mode of its own. It throws on
  a missing step, so a `not.toContain` cannot pass against an empty string.
  Ruled out: the 13 cuts written out in the tests, each with its own regular
  expression or `indexOf` pair, some flattened and some not, and some running
  to the end of the brief; and returning `''` for a missing step.

## Gotchas

- The rules in a `SKILL.md` are wrapped to fit the file, so a sentence can
  break across lines. A test that looks for a sentence matches `flat`, not
  `body`.
- A shipped skill must work in a repo that has never heard of the app, and
  its test in `src/main/roles/builtin.test.ts` fails on a word that says
  otherwise: no `{{placeholder}}`, no `<!--` marker, no command of the app
  (`report.cjs`, `--token`, `needs-you` and the like) and no "hecaton", in
  any case. The tests of `leading-an-issue`, `interviewing` and
  `writing-issues` also refuse the built-in roles' names as words: write
  "whoever keeps the project's knowledge", not "the librarian" (#220).
- `shippedSkill` does not throw when the split fails. A `SKILL.md` that does
  not start with `---` and a line break, or that has Windows line endings,
  gives an empty `facts` and `body`, so a test fails on what it checks in
  them, not on the read.
- A step from `stepOf` ends at the next step, not at the end of the brief. A
  test that checks that something is nowhere in a brief checks the whole
  brief, as the librarian's test of the checks does with
  `brief().split(...)` and `toHaveLength(2)`.

## Known debt

- 2026-12-15 (#317): `stepOf` in `src/main/roles/builtin.test.ts` ends a step
  at any line that starts with `## `. A step that one day shows a Markdown
  template with a `## ` line at column 0 would end early, and a
  `not.toContain` on it would check less. No brief does that today.
- 2026-12-15 (#317): in the librarian's test "runs no checks before a push of
  the wiki and the docs, only before one that merges the default branch" in
  `src/main/roles/builtin.test.ts`, the `redo` part of step 7 now ends at
  step 8, so its `not.toContain` of the `checks` report checks less than
  before. The same test's check of the whole brief still covers it.
- 2026-12-15 (#282): two tests in `src/main/roles/skills.test.ts`, "each have
  a SKILL.md whose name is its folder" and the rule of three, still read
  `resources/skills/<name>/SKILL.md` themselves, and the first keeps a second,
  smaller front matter regular expression for the name. Both could use
  `shippedSkill(name).text` and check what they check now.
- 2026-12-15 (#282): the folder of the shipped skills is resolved on its own,
  as a `SKILLS` constant, in four test files: `test/helpers/skills.ts`,
  `src/main/roles/skills.test.ts`, `src/main/roles/builtin.test.ts` and
  `src/main/pairs/service.test.ts`. `test/helpers/skills.ts` could export it.
  One line in each, so it was let go.
