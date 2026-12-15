// A pair whose pull request #12 is on GitHub as the fake `gh` shows it, with
// its head, its checks and the default branch's latest run set by the test
// (#88). The fake `claude` plays the agents from a script.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule, FakeScenario } from '../test/helpers/fakes'

export const SHA1 = 'aaa1111111111111111111111111111111111111'
export const SHA2 = 'bbb2222222222222222222222222222222222222'
export const RUN_URL = 'https://github.com/fredsoe-io/app/actions/runs/42'

export interface Step {
  role: 'worker' | 'reviewer' | 'planner'
  on: string
  reports: string[][]
}

export interface GitHub {
  head: string
  checks: 'pending' | 'pass' | 'fail'
  main: 'success' | 'failure'
}

function issue(number: number, title: string) {
  return {
    number,
    title,
    body: '',
    labels: [],
    url: `https://github.com/fredsoe-io/app/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`
  }
}

/** The fake `gh`'s rules for issue #3 and its pull request #12. */
export function github({ head, checks, main }: GitHub): FakeRule[] {
  const pullRequest = {
    number: 12,
    state: 'OPEN',
    headRefName: 'hecaton/3-mirror-figure',
    headRefOid: head,
    isDraft: false,
    mergeable: 'MERGEABLE',
    url: 'https://github.com/fredsoe-io/app/pull/12'
  }
  const state = { pending: 'IN_PROGRESS', pass: 'SUCCESS', fail: 'FAILURE' }[checks]
  return [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([issue(3, 'Mirror figure')])
    },
    {
      argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
      stdout: JSON.stringify([pullRequest])
    },
    { argsPrefix: ['pr', 'list'], stdout: '[]' },
    {
      argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify(pullRequest)
    },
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

export function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}
