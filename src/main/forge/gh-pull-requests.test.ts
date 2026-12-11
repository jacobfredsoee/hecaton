import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, type FakeRule, type FakeScenario } from '../../../test/helpers/fakes'
import { run, type RunOptions } from '../platform/exec'
import { GhCliForge, pipelineStatus, summarizeChecks } from './gh'

let scenario: FakeScenario | undefined
afterEach(() => scenario?.cleanup())

function forgeWith(rules: FakeRule[]): GhCliForge {
  scenario = createFakeScenario({ gh: rules })
  const fake = scenario
  return new GhCliForge((command, args, options: RunOptions = {}) =>
    run(command, args, { ...options, env: { ...options.env, ...fake.env } })
  )
}

const repo = { owner: 'o', name: 'app' }

function prJson(change: Record<string, unknown> = {}) {
  return {
    number: 7,
    state: 'OPEN',
    headRefName: 'hecaton/3-mirror-figure',
    headRefOid: 'abc1234def',
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/o/app/pull/7',
    ...change
  }
}

describe('pull requests', () => {
  it.each([
    ['clean', { mergeable: 'MERGEABLE' }, { conflicts: 'none', state: 'open' }],
    ['conflicting', { mergeable: 'CONFLICTING' }, { conflicts: 'conflicting' }],
    ['not worked out yet', { mergeable: 'UNKNOWN' }, { conflicts: 'unknown' }],
    ['merged', { state: 'MERGED' }, { state: 'merged' }],
    ['closed', { state: 'CLOSED' }, { state: 'closed' }],
    ['a draft', { isDraft: true }, { draft: true }]
  ])('reads a %s pull request', async (_label, change, expected) => {
    const forge = forgeWith([
      {
        args: [
          'pr',
          'view',
          '7',
          '-R',
          'o/app',
          '--json',
          'number,state,headRefName,headRefOid,isDraft,mergeable,url'
        ],
        stdout: JSON.stringify(prJson(change))
      }
    ])
    expect(await forge.getPullRequest(repo, 7)).toMatchObject({
      number: 7,
      headBranch: 'hecaton/3-mirror-figure',
      headSha: 'abc1234def',
      url: 'https://github.com/o/app/pull/7',
      ...expected
    })
  })

  it('finds the open pull request from a branch, else the newest, else none', async () => {
    const forge = forgeWith([
      {
        argsPrefix: ['pr', 'list', '-R', 'o/app', '--head', 'hecaton/3-a'],
        stdout: JSON.stringify([
          prJson({ number: 5, state: 'CLOSED', headRefName: 'hecaton/3-a' }),
          prJson({ number: 9, state: 'OPEN', headRefName: 'hecaton/3-a' }),
          prJson({ number: 11, state: 'CLOSED', headRefName: 'hecaton/3-a' })
        ])
      },
      {
        argsPrefix: ['pr', 'list', '-R', 'o/app', '--head', 'hecaton/4-b'],
        stdout: JSON.stringify([
          prJson({ number: 5, state: 'CLOSED', headRefName: 'hecaton/4-b' }),
          prJson({ number: 8, state: 'MERGED', headRefName: 'hecaton/4-b' })
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'o/app', '--head', 'hecaton/5-c'], stdout: '[]' }
    ])
    expect((await forge.findPullRequest(repo, 'hecaton/3-a'))?.number).toBe(9)
    expect((await forge.findPullRequest(repo, 'hecaton/4-b'))?.number).toBe(8)
    expect(await forge.findPullRequest(repo, 'hecaton/5-c')).toBeNull()
  })
})

describe('checks', () => {
  const checksArgs = ['pr', 'checks', '7', '-R', 'o/app']
  const fields = ['--json', 'name,bucket,state,workflow,link']
  const check = (name: string, bucket: string, state: string) => ({
    name,
    bucket,
    state,
    workflow: 'CI',
    link: `https://x/${name}`
  })

  it('sums up passed required checks', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stdout: JSON.stringify([
          check('Checks', 'pass', 'SUCCESS'),
          check('Lint', 'skipping', 'SKIPPED')
        ])
      }
    ])
    expect(await forge.getChecks(repo, 7)).toEqual({
      summary: 'passed',
      requiredOnly: true,
      checks: [
        {
          name: 'Checks',
          bucket: 'pass',
          state: 'SUCCESS',
          workflow: 'CI',
          url: 'https://x/Checks'
        },
        {
          name: 'Lint',
          bucket: 'skipping',
          state: 'SKIPPED',
          workflow: 'CI',
          url: 'https://x/Lint'
        }
      ]
    })
  })

  it('reads pending checks, which gh reports with exit code 8', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stdout: JSON.stringify([
          check('Checks', 'pending', 'IN_PROGRESS'),
          check('Lint', 'pass', 'SUCCESS')
        ]),
        exitCode: 8
      }
    ])
    expect(await forge.getChecks(repo, 7)).toMatchObject({ summary: 'running' })
  })

  it('reads a failed required check, which gh reports with exit code 1 once all are done', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stdout: JSON.stringify([
          check('Checks', 'fail', 'FAILURE'),
          check('Lint', 'pass', 'SUCCESS')
        ]),
        exitCode: 1
      }
    ])
    expect(await forge.getChecks(repo, 7)).toMatchObject({ summary: 'failed', requiredOnly: true })
  })

  it('reads a failed check, even while others run', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stdout: JSON.stringify([
          check('Checks', 'fail', 'FAILURE'),
          check('E2E', 'pending', 'QUEUED')
        ]),
        exitCode: 8
      }
    ])
    expect(await forge.getChecks(repo, 7)).toMatchObject({ summary: 'failed' })
  })

  it('counts every check when the repo has no required ones', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stderr: "no required checks reported on the 'hecaton/3-x' branch",
        exitCode: 1
      },
      {
        args: [...checksArgs, ...fields],
        stdout: JSON.stringify([check('Checks', 'fail', 'FAILURE')]),
        exitCode: 1
      }
    ])
    expect(await forge.getChecks(repo, 7)).toMatchObject({ summary: 'failed', requiredOnly: false })
  })

  it('says none when there are no checks at all', async () => {
    const forge = forgeWith([
      {
        args: [...checksArgs, '--required', ...fields],
        stderr: 'no required checks reported',
        exitCode: 1
      },
      {
        args: [...checksArgs, ...fields],
        stderr: "no checks reported on the 'hecaton/3-x' branch",
        exitCode: 1
      }
    ])
    expect(await forge.getChecks(repo, 7)).toEqual({
      summary: 'none',
      requiredOnly: false,
      checks: []
    })
  })
})

describe('checks errors', () => {
  it('still says when gh is not signed in', async () => {
    const forge = forgeWith([
      {
        args: [
          'pr',
          'checks',
          '7',
          '-R',
          'o/app',
          '--required',
          '--json',
          'name,bucket,state,workflow,link'
        ],
        stderr: 'To get started with GitHub CLI, please run:  gh auth login',
        exitCode: 1
      }
    ])
    await expect(forge.getChecks(repo, 7)).rejects.toMatchObject({ kind: 'not-signed-in' })
  })
})

describe('summarizeChecks', () => {
  it('treats an unknown bucket as still running, never as passed', () => {
    expect(summarizeChecks([{ name: 'x', bucket: 'mystery', state: 'X' }], true)).toMatchObject({
      summary: 'running',
      checks: [{ bucket: 'pending' }]
    })
  })

  it('treats a cancelled check as failed', () => {
    expect(
      summarizeChecks([{ name: 'x', bucket: 'cancel', state: 'CANCELLED' }], true).summary
    ).toBe('failed')
  })
})

describe('reviews', () => {
  it('reads several reviews by different authors on different commits', async () => {
    const forge = forgeWith([
      {
        args: ['pr', 'view', '7', '-R', 'o/app', '--json', 'reviews'],
        stdout: JSON.stringify({
          reviews: [
            {
              id: 'R1',
              author: { login: 'hansi-bot' },
              authorAssociation: 'NONE',
              body: '',
              state: 'CHANGES_REQUESTED',
              submittedAt: '2026-12-11T10:00:00Z',
              commit: { oid: 'aaa1111' }
            },
            {
              id: 'R2',
              author: { login: 'jacob' },
              authorAssociation: 'OWNER',
              body: 'nice',
              state: 'COMMENTED',
              submittedAt: '2026-12-11T10:30:00Z',
              commit: { oid: 'aaa1111' }
            },
            {
              id: 'R3',
              author: { login: 'hansi-bot' },
              authorAssociation: 'NONE',
              body: '',
              state: 'APPROVED',
              submittedAt: '2026-12-11T11:00:00Z',
              commit: { oid: 'bbb2222' }
            }
          ]
        })
      }
    ])
    expect(await forge.listReviews(repo, 7)).toEqual([
      {
        author: 'hansi-bot',
        state: 'CHANGES_REQUESTED',
        commit: 'aaa1111',
        submittedAt: '2026-12-11T10:00:00Z'
      },
      {
        author: 'jacob',
        state: 'COMMENTED',
        commit: 'aaa1111',
        submittedAt: '2026-12-11T10:30:00Z'
      },
      {
        author: 'hansi-bot',
        state: 'APPROVED',
        commit: 'bbb2222',
        submittedAt: '2026-12-11T11:00:00Z'
      }
    ])
  })
})

describe('the default branch pipeline', () => {
  const runArgs = [
    'run',
    'list',
    '-R',
    'o/app',
    '--branch',
    'main',
    '--limit',
    '1',
    '--json',
    'status,conclusion,headSha,url'
  ]

  it.each([
    [{ status: 'completed', conclusion: 'success' }, 'passed'],
    [{ status: 'completed', conclusion: 'failure' }, 'failed'],
    [{ status: 'in_progress', conclusion: '' }, 'running'],
    [{ status: 'queued', conclusion: null }, 'running']
  ])('reads %j as %s', async (fields, status) => {
    const forge = forgeWith([
      {
        args: runArgs,
        stdout: JSON.stringify([{ ...fields, headSha: 'ccc3333', url: 'https://x/run' }])
      }
    ])
    expect(await forge.getDefaultBranchPipeline({ ...repo, defaultBranch: 'main' })).toEqual({
      status,
      headSha: 'ccc3333',
      url: 'https://x/run'
    })
  })

  it('says none when the branch has no runs', async () => {
    const forge = forgeWith([{ args: runArgs, stdout: '[]' }])
    expect(await forge.getDefaultBranchPipeline({ ...repo, defaultBranch: 'main' })).toEqual({
      status: 'none',
      headSha: null,
      url: null
    })
  })

  it.each([
    ['cancelled', 'failed'],
    ['timed_out', 'failed'],
    ['skipped', 'passed'],
    ['neutral', 'passed']
  ])('counts a %s run as %s', (conclusion, status) => {
    expect(pipelineStatus('completed', conclusion)).toBe(status)
  })
})
