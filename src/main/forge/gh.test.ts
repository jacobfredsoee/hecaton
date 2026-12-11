import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, type FakeRule, type FakeScenario } from '../../../test/helpers/fakes'
import { CommandError, run, type RunOptions } from '../platform/exec'
import { ForgeError } from './forge'
import { GhCliForge, toForgeError } from './gh'

let scenario: FakeScenario | undefined
afterEach(() => scenario?.cleanup())

function forgeWith(rules: FakeRule[]): { forge: GhCliForge; scenario: FakeScenario } {
  scenario = createFakeScenario({ gh: rules })
  const fake = scenario
  const forge = new GhCliForge((command, args, options: RunOptions = {}) =>
    run(command, args, { ...options, env: { ...options.env, ...fake.env } })
  )
  return { forge, scenario: fake }
}

const ISSUES = [
  {
    number: 12,
    title: 'Mirror figure',
    body: 'Blocked by #9',
    labels: [{ id: 'L1', name: 'area:ui', description: '', color: 'fff' }],
    url: 'https://github.com/o/app/issues/12',
    updatedAt: '2026-12-11T16:26:43Z'
  },
  {
    number: 13,
    title: 'No body',
    body: null,
    labels: [],
    url: 'https://github.com/o/app/issues/13',
    updatedAt: '2026-12-10T00:00:00Z'
  }
]

const PULL_REQUESTS = [
  {
    number: 38,
    headRefName: 'duo/12-mirror',
    url: 'https://github.com/o/app/pull/38',
    closingIssuesReferences: [
      {
        id: 'I_1',
        number: 12,
        repository: { id: 'R_1', name: 'app', owner: { id: 'O_1', login: 'o' } },
        url: 'https://github.com/o/app/issues/12'
      }
    ]
  },
  {
    number: 39,
    headRefName: 'docs',
    url: 'https://github.com/o/app/pull/39',
    closingIssuesReferences: []
  }
]

describe('GhCliForge against the fake gh', () => {
  it('lists open issues with their labels', async () => {
    const { forge, scenario } = forgeWith([
      { argsPrefix: ['issue', 'list', '-R', 'o/app'], stdout: JSON.stringify(ISSUES) }
    ])
    expect(await forge.listOpenIssues({ owner: 'o', name: 'app' })).toEqual([
      {
        number: 12,
        title: 'Mirror figure',
        body: 'Blocked by #9',
        labels: ['area:ui'],
        url: 'https://github.com/o/app/issues/12',
        updatedAt: '2026-12-11T16:26:43Z'
      },
      {
        number: 13,
        title: 'No body',
        body: '',
        labels: [],
        url: 'https://github.com/o/app/issues/13',
        updatedAt: '2026-12-10T00:00:00Z'
      }
    ])
    expect(scenario.calls()[0]?.args).toEqual([
      'issue',
      'list',
      '-R',
      'o/app',
      '--state',
      'open',
      '--limit',
      '500',
      '--json',
      'number,title,body,labels,url,updatedAt'
    ])
  })

  it('lists open pull requests with the issues they close', async () => {
    const { forge } = forgeWith([
      { argsPrefix: ['pr', 'list', '-R', 'o/app'], stdout: JSON.stringify(PULL_REQUESTS) }
    ])
    expect(await forge.listOpenPullRequests({ owner: 'o', name: 'app' })).toEqual([
      {
        number: 38,
        headBranch: 'duo/12-mirror',
        url: 'https://github.com/o/app/pull/38',
        closes: ['o/app#12']
      },
      { number: 39, headBranch: 'docs', url: 'https://github.com/o/app/pull/39', closes: [] }
    ])
  })

  it('reads the state of an issue in any repo', async () => {
    const { forge, scenario } = forgeWith([
      {
        args: ['issue', 'view', '7', '-R', 'other/lib', '--json', 'state'],
        stdout: '{"state":"CLOSED"}'
      },
      {
        args: ['issue', 'view', '8', '-R', 'other/lib', '--json', 'state'],
        stdout: '{"state":"OPEN"}'
      }
    ])
    expect(await forge.getIssueState('other/lib#7')).toBe('closed')
    expect(await forge.getIssueState('other/lib#8')).toBe('open')
    expect(scenario.calls()).toHaveLength(2)
    await expect(forge.getIssueState('not a key')).rejects.toThrow(ForgeError)
  })

  it.each([
    [
      'not signed in',
      'To get started with GitHub CLI, please run:  gh auth login',
      4,
      'not-signed-in'
    ],
    [
      'no access',
      "GraphQL: Could not resolve to a Repository with the name 'o/secret'. (repository)",
      1,
      'no-access'
    ],
    ['rate limited', 'GraphQL: API rate limit exceeded for user ID 1.', 1, 'rate-limited'],
    [
      'offline',
      'error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com',
      1,
      'network'
    ],
    ['something else', 'weird failure', 1, 'unknown']
  ])('turns %s into a typed error', async (_label, stderr, exitCode, kind) => {
    const { forge } = forgeWith([{ argsPrefix: ['issue', 'list'], stderr, exitCode }])
    const error = await forge
      .listOpenIssues({ owner: 'o', name: 'app' })
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ForgeError)
    expect((error as ForgeError).kind).toBe(kind)
  })

  it('refuses output that is not the expected JSON', async () => {
    const { forge } = forgeWith([
      { argsPrefix: ['issue', 'list'], stdout: 'not json' },
      { argsPrefix: ['pr', 'list'], stdout: '[{"number":"one"}]' }
    ])
    await expect(forge.listOpenIssues({ owner: 'o', name: 'app' })).rejects.toThrow('not JSON')
    await expect(forge.listOpenPullRequests({ owner: 'o', name: 'app' })).rejects.toThrow(
      'unexpected JSON'
    )
  })
})

describe('GhCliForge.merge against the fake gh', () => {
  const HEAD = 'abc1234567890abcdef1234567890abcdef12345'

  it('merges with the method, deletes the branch, and pins the head commit, from outside any checkout', async () => {
    const { forge, scenario: fake } = forgeWith([{ argsPrefix: ['pr', 'merge'], stdout: '' }])
    await forge.merge({ owner: 'o', name: 'app' }, 12, { method: 'squash', headSha: HEAD })
    const [call] = fake.calls()
    expect(call?.args).toEqual([
      'pr',
      'merge',
      '12',
      '-R',
      'o/app',
      '--squash',
      '--delete-branch',
      '--match-head-commit',
      HEAD
    ])
    expect(realpathSync(call?.cwd ?? '')).toBe(realpathSync(tmpdir()))
  })

  it("uses the project's merge method", async () => {
    const { forge, scenario: fake } = forgeWith([{ argsPrefix: ['pr', 'merge'], stdout: '' }])
    await forge.merge({ owner: 'o', name: 'app' }, 7, { method: 'rebase', headSha: HEAD })
    expect(fake.calls()[0]?.args).toContain('--rebase')
  })

  it('says why GitHub refused, for example when the head moved', async () => {
    const { forge } = forgeWith([
      {
        argsPrefix: ['pr', 'merge'],
        stderr:
          'X Pull request o/app#12 is not mergeable: Head branch was modified. Review and try the merge again.\n',
        exitCode: 1
      }
    ])
    await expect(
      forge.merge({ owner: 'o', name: 'app' }, 12, { method: 'squash', headSha: HEAD })
    ).rejects.toThrow('Head branch was modified')
  })

  it('refuses a head commit that is not a hash', async () => {
    const { forge, scenario: fake } = forgeWith([])
    await expect(
      forge.merge({ owner: 'o', name: 'app' }, 12, { method: 'squash', headSha: '--admin' })
    ).rejects.toThrow('Not a commit hash.')
    expect(fake.calls()).toEqual([])
  })
})

describe('toForgeError', () => {
  it('says gh is not installed when the command is missing', () => {
    expect(
      toForgeError(new CommandError('not-found', 'gh', [], 'Command not found: gh')).kind
    ).toBe('not-installed')
  })

  it('treats a timeout as a network problem', () => {
    expect(toForgeError(new CommandError('timed-out', 'gh', [], 'timed out')).kind).toBe('network')
  })
})
