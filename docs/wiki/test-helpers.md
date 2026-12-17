---
title: Test helpers
summary: The helpers tests share in test/helpers/, the builders that stay in their test file and when a copy becomes an issue, how a test keeps a fake's rules when it changes them, how a test reads a shipped skill or one step of a brief, and how a test makes an agent's start fail.
updated: 2026-12-17
---

## What it does

Tests build their data, and read the Markdown the app ships, with small
helpers. What more than one test file uses is in `test/helpers/`, one file
per kind. A builder that one file uses stays in that file. Two helpers read
what the app ships: `shippedSkill` reads a shipped skill, and `stepOf` cuts
one step out of a brief. The kinds of tests, the fake programs and the
pre-PR checks are in [[testing]], and the helpers only the end-to-end specs
share, in `e2e/`, are on [[end-to-end-helpers]].

## Where the code is

- `test/helpers/`: what more than one test file uses, one file per kind:
  - `fakes.ts`: the fake programs in `test/fakes/` ([[testing]]).
    `FAKES_BIN`, `FAKE_LOGIN_SHELL`, `createFakeScenario` (a scenario folder
    that says what the fake `claude` and `gh` answer), `createFakeShell` and
    `isRunning`. The `FakeScenario` it returns changes what the fakes
    answer with `setRules`, `untrust`, `attachPrints`, `updateSession` and
    `removeSession`, and reads what they hold and did with `rules`,
    `calls`, `typed`, `briefs`, `sessions` and `caffeinates`.
  - `fake-forge.ts`: `FakeForge`, an in-memory `Forge`.
  - `fake-runner.ts`: `FakeSessionRunner`, an in-memory `SessionRunner`,
    whose `start` throws `WorkspaceNotTrustedError` for a folder in its
    `untrusted` set.
  - `fake-pty.ts`: `FakePty` and `fakePtySpawner`, an in-memory
    pseudo-terminal.
  - `git.ts`: `git`, `tempFolder`, `createRepo` and `createRepoWithOrigin`,
    for temporary git repositories. `tempFolder(prefix)` is also how any
    test makes a temporary folder, with a `hecaton-` prefix, and removes it
    with its `cleanup()` ([[test-folders]]).
  - `skills.ts`: `shippedSkill(name)`, a shipped skill read for the tests that
    check it.
  - `issues.ts`: `rowPair(fields)`, the row's view of a pair
    (`IssueRow['pair']`) for the issue list's tests ([[issue-list]]).
- `src/main/roles/builtin.test.ts`: `role(name)`, a built-in role as loaded,
  and `stepOf(brief, n)`, one step of a rendered brief.

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. What several files share goes in
  `test/helpers/`, such as `rowPair()`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use. Each file there opens with a one-line
  comment that says what it holds, and finds the folders it needs from its
  own `__dirname`, as `fakes.ts` and `skills.ts` do. Tests import it by
  relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38, see
  [[decisions]]), such as #281, which made three copies of the row's view of
  a pair one `rowPair()`.
- A copy counts only when it would change with the others. Three builders
  write a role's `title` from its name with the same expression as
  `capitalized` ([[architecture]]): the `roleEmblem (#200)` test in
  `src/shared/emblems.test.ts`, `agent()` in `src/main/pairs/requests.test.ts`
  and `role()` in `src/main/projects/roles.test.ts`. They make fixture data
  whose title each test picks, not text the app shows, so they would not
  change with the display rule and do not call the helper (#325).
- A test that changes a fake's rules mid-test and keeps the old ones reads
  them with `scenario.rules(program)` and passes them after its new ones
  to `setRules`: the first rule that matches wins ([[testing]]). It
  returns `[]` before any rules were set. No test names the fake's
  `<program>.json` itself (#358).
- A test that checks a shipped skill ([[glossary]]) reads its `SKILL.md` with
  `shippedSkill(name)`, which returns `{ text, facts, body, flat }`:
  - `text`: the whole file.
  - `facts`: the front matter between the two `---` lines, such as
    `name: wiki`.
  - `body`: everything after the front matter.
  - `flat`: the body with every run of white space made one space.
  The tests of the shipped skills are in `src/main/roles/skills.test.ts` and
  `src/main/roles/builtin.test.ts`.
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
- A test of `PairService` makes an agent's start fail with
  `runner.untrusted.add(repo.path)` on its `FakeSessionRunner`: every agent
  of a team starts in the project's base folder ([[agent-start]]), which is
  `repo.path` in `src/main/pairs/service.test.ts`, so the next start throws
  `WorkspaceNotTrustedError`. `runner.untrusted.clear()` lets the start after
  it go through. The tests of a failed start that is tried again after a
  minute do this ([[team-agent-starts]]).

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
- 2026-12-17 (#358): a fake's current rules are read in one place,
  `rules(program)` on `FakeScenario`, next to `setRules`, which returns
  `[]` when the file is not there yet, as `loadRules` in
  `test/fakes/fake-program.cjs` does, with the `try`/`catch` of `calls()`
  and `typed()` in the same file. Ruled out: the eleven
  `JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8'))` in the
  specs, which each named the fake's file; and `existsSync`, the fake
  program's style, not this file's.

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

- 2026-12-17 (#417): `rules()`, `calls()` and `typed()` on `FakeScenario`
  in `test/helpers/fakes.ts` take any error reading their file as "nothing
  yet", not only a missing file. `readSessions` in the same file tells
  `ENOENT` apart and throws the rest.
- 2026-12-15 (#317): `stepOf` in `src/main/roles/builtin.test.ts` ends a step
  at any line that starts with `## `. A step that one day shows a Markdown
  template with a `## ` line at column 0 would end early, and a
  `not.toContain` on it would check less. No brief does that today.
- 2026-12-15 (#317): in the librarian's test "runs no checks before a push of
  the wiki and the docs, only before one that merges the default branch" in
  `src/main/roles/builtin.test.ts`, the `redo` part of step 7 now ends at
  step 8, so its `not.toContain` of the `checks` report checks less than
  before. The same test's check of the whole brief still covers it.
- 2026-12-15 (#295): a pair as the agents pane shows it, `PairAgentsView`,
  has a test builder in three files that would change together when it gains a
  field, as `clarify` did: `pair()` in
  `src/renderer/src/agents/PairStrip.test.tsx`, `view()` in
  `src/main/pairs/team-status.test.ts` and `pair()` in
  `src/main/projects/activity.test.ts`, plus literals written out in
  `src/main/sessions/agents.test.ts`. Not filed: it is for the #237 sweep.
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
