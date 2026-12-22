// A pair whose pull request #12 is on GitHub as the fake `gh` shows it, with
// its head, its checks, whether it conflicts and the default branch's latest
// run set by the test (#88). The fake `claude` plays the agents from a script.

import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { jsonLines, type FakeCall, type FakeRule, type FakeScenario } from '../test/helpers/fakes'
import { git } from '../test/helpers/git'
import { PROJECT_ROOT } from './launch'

export const SHA1 = 'aaa1111111111111111111111111111111111111'
export const SHA2 = 'bbb2222222222222222222222222222222222222'
export const RUN_URL = 'https://github.com/fredsoe-io/app/actions/runs/42'
/** The report command as the build makes it, which an agent runs from its brief. */
export const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')

export interface Step {
  /**
   * The session's role, as the fake `claude` reads it from the last part of
   * the session's name: a built-in role, `chat`, or a project role with no
   * dash in its name that a team runs (#222).
   */
  role: 'taskmaster' | 'worker' | 'reviewer' | 'librarian' | 'planner' | 'chat' | (string & {})
  on: string
  reports: string[][]
  /**
   * Requests run after the reports (#208): their arguments, or with text on
   * standard input, as an answer is passed (#209).
   */
  requests?: (string[] | { args: string[]; stdin: string })[]
  /** The name a session gives itself with the chat-name command from its brief (#144, #532). */
  chatName?: string
}

export interface GitHub {
  head: string
  checks: 'pending' | 'pass' | 'fail'
  main: 'success' | 'failure'
  /** GitHub says it conflicts with the default branch. */
  conflicting?: boolean
}

/** An issue as `gh issue list --json` prints it: every field `issuesSchema` in `src/main/forge/gh.ts` reads. */
export interface GhIssue {
  number: number
  title: string
  body: string
  labels: { id: string; name: string; description: string; color: string }[]
  url: string
  updatedAt: string
  /** Who opened it (#430). Left out, as in most specs: no author, so auto queue never takes it. */
  author?: { login: string }
}

/**
 * Issue `number` of `fredsoe-io/app` as the fake `gh` lists it: an empty body,
 * no labels. A caller sets what it picks, such as another repo's `url`.
 */
export function ghIssue(number: number, title: string, fields: Partial<GhIssue> = {}): GhIssue {
  return {
    number,
    title,
    body: '',
    labels: [],
    url: `https://github.com/fredsoe-io/app/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`,
    ...fields
  }
}

/** Labels as `gh` lists them, from their names. */
export function ghLabels(names: string[]): GhIssue['labels'] {
  return names.map((name) => ({ id: name, name, description: '', color: 'ffffff' }))
}

/**
 * Pull request #12 from `branch` as the fake `gh` shows it: open and
 * mergeable on `head`, with every field the app asks for (`PR_FIELDS` in
 * `src/main/forge/gh.ts`).
 */
export function pullRequest(branch: string, head: string) {
  return {
    number: 12,
    state: 'OPEN',
    headRefName: branch,
    headRefOid: head,
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/fredsoe-io/app/pull/12'
  }
}

/**
 * The two rules by which the fake `gh` shows a pull request, as the app asks
 * for it: found by its branch in a list, and read by its number.
 */
export function shownRules(shown: ReturnType<typeof pullRequest>): FakeRule[] {
  return [
    {
      argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head', shown.headRefName],
      stdout: JSON.stringify([shown])
    },
    {
      argsPrefix: ['pr', 'view', String(shown.number), '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(shown)
    }
  ]
}

/**
 * The fake `gh`'s rules for pull request #12 from `branch`, as a merge needs
 * them: open and mergeable on `head`, with these checks, a green latest run on
 * main, and a merge that goes through. A caller adds its other rules after
 * them, or puts its own first to answer before them.
 */
export function mergeableRules(
  branch: string,
  head: string,
  checks: { name: string; bucket: string; state: string }[]
): FakeRule[] {
  const buckets = checks.map((check) => check.bucket)
  return [
    ...shownRules(pullRequest(branch, head)),
    {
      argsPrefix: ['pr', 'checks', '12'],
      stdout: JSON.stringify(checks.map((check) => ({ ...check, workflow: 'CI', link: '' }))),
      // gh exits 1 when a check failed and 8 while one is pending.
      exitCode: buckets.includes('fail') ? 1 : buckets.includes('pending') ? 8 : 0
    },
    {
      argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
      stdout: JSON.stringify([
        { status: 'completed', conclusion: 'success', headSha: 'f00', url: 'u' }
      ])
    },
    { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
  ]
}

/** The fake `gh`'s rules for issue #3 and its pull request #12. */
export function github({ head, checks, main, conflicting = false }: GitHub): FakeRule[] {
  const shown = {
    ...pullRequest('hecaton/3-mirror-figure', head),
    mergeable: conflicting ? 'CONFLICTING' : 'MERGEABLE'
  }
  const state = { pending: 'IN_PROGRESS', pass: 'SUCCESS', fail: 'FAILURE' }[checks]
  return [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([ghIssue(3, 'Mirror figure')])
    },
    ...shownRules(shown),
    { argsPrefix: ['pr', 'list'], stdout: '[]' },
    {
      argsPrefix: ['pr', 'checks', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([{ name: 'e2e', bucket: checks, state, workflow: 'CI', link: '' }]),
      // gh exits 1 when a check failed and 8 while one is pending.
      exitCode: { pending: 8, pass: 0, fail: 1 }[checks]
    },
    {
      argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
      stdout: JSON.stringify([
        { status: 'completed', conclusion: main, headSha: 'f00', url: RUN_URL }
      ])
    }
  ]
}

/**
 * A real commit on `origin` that conflicts with its main in one wiki page
 * alone (#218), as a librarian's push does once main has moved on: its id.
 * It is pushed to a branch of its own, so the team's branch is left alone,
 * and the app's trial merge finds it after its fetch.
 */
export function wikiConflict(base: string, origin: string): string {
  const author = join(base, 'author')
  git(base, 'clone', '--quiet', origin, author)
  const commit = (file: string, content: string, message: string): void => {
    mkdirSync(dirname(join(author, file)), { recursive: true })
    writeFileSync(join(author, file), content)
    git(author, 'add', file)
    git(author, 'commit', '--quiet', '-m', message)
  }
  commit('docs/wiki/index.md', '# Wiki\n', 'A wiki')
  git(author, 'push', '--quiet', 'origin', 'main')
  git(author, 'checkout', '--quiet', '-b', 'librarian-push')
  commit('docs/wiki/index.md', '# Wiki, by the librarian\n', 'The librarian files')
  git(author, 'push', '--quiet', 'origin', 'librarian-push')
  const head = git(author, 'rev-parse', 'HEAD')
  git(author, 'checkout', '--quiet', 'main')
  commit('docs/wiki/index.md', '# Wiki, on main\n', 'Main moves on')
  commit('src/app.ts', 'export const app = 1\n', 'Code on main')
  git(author, 'push', '--quiet', 'origin', 'main')
  return head
}

export function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}

/**
 * What each request the fake agents ran printed, and its exit code, in the
 * order they ran, as the fake `claude` keeps them in `claude-requests.jsonl`:
 * none before the first (#331). `id` is the session that ran it.
 */
export function requests(
  scenario: FakeScenario
): { id: string; args: string[]; status: number; stdout: string; stderr: string }[] {
  return jsonLines(join(scenario.dir, 'claude-requests.jsonl'))
}

/** Every `gh pr merge` the fake `gh` received, in order. */
export function merges(scenario: FakeScenario): FakeCall[] {
  return scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')
}

/**
 * Every line typed into the team's sessions, in order, with the role of the
 * session it went to: the last part of the session's name (#320).
 */
export function typedByRole(scenario: FakeScenario): [role: string, line: string][] {
  return scenario.typed().map(({ name, line }) => [name.split('-').pop() ?? '', line])
}

/**
 * The selected project's first team, as the app keeps it in its data folder
 * (#356): the project's id, the path of the project's pairs file, the team's
 * record as it is when read, the paths of its event log and of its folder,
 * and the real report command run as one of its agents. The record is read on
 * each call, so the project may have no team yet when this is called. The
 * folder is under the data folder's real path, as the app names it
 * (/private/var for /var on macOS); the log and the pairs file are under the
 * path given.
 */
export function firstTeam(userDataDir: string) {
  const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    .selectedProjectId as string
  const pairsFile = join(userDataDir, 'pairs', `${projectId}.json`)
  const record = () => JSON.parse(readFileSync(pairsFile, 'utf8')).pairs[0]
  const log = () => join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
  return {
    projectId,
    pairsFile,
    record,
    /** The path of the team's event log. */
    log,
    /** The path of the team's folder, with its `status.json` and its `messages`. */
    folder: () => join(realpathSync(userDataDir), 'teams', projectId, record().id),
    /** Runs the report command as this agent, with its role and token from the record. */
    report(agent: string, ...args: string[]): void {
      const { role, token } = record().agents.find(
        (candidate: { id: string }) => candidate.id === agent
      )
      execFileSync(process.execPath, [
        REPORT,
        ...args,
        ...['--log', log(), '--agent', agent, '--role', role, '--token', token]
      ])
    }
  }
}
