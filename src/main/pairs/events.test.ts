import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import type { AppPaths } from '../platform/paths'
import { PairEventFollower } from './events'
import type { PairRecord } from './record'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-follow-')
  mkdirSync(join(dir.path, 'events', 'app'), { recursive: true })
})
afterEach(() => dir.cleanup())

const paths = {
  eventLog: (projectId: string, pairId: string) =>
    join(dir.path, 'events', projectId, `${pairId}.jsonl`)
} as AppPaths

function agent(id: string, role: string, token: string): PairRecord['agents'][number] {
  return {
    id,
    role,
    model: null,
    effort: null,
    sessionName: `s-${id}`,
    sessionId: null,
    startedAt: null,
    token
  }
}

function record(
  agents: PairRecord['agents'],
  status: PairRecord['status'] = 'running'
): PairRecord {
  return {
    id: 'pair-1',
    issueKey: 'o/app#3',
    issueNumber: 3,
    issueTitle: 'X',
    issueUrl: 'https://github.com/o/app/issues/3',
    repo: { owner: 'o', name: 'app', path: '/code/app', defaultBranch: 'main' },
    assignment: { roles: [], checkout: 'worktree' },
    slot: null,
    branch: null,
    agents,
    autoMerge: false,
    status,
    error: null,
    attention: null,
    mergedHead: null,
    createdAt: 0,
    endedAt: null,
    queuedAt: null,
    startAnyway: false,
    waitsFor: null,
    autoQueued: false
  }
}

function report(agentId: string, role: string, type: string, token: string): void {
  const line = { time: new Date().toISOString(), agent: agentId, role, type, token }
  appendFileSync(paths.eventLog('app', 'pair-1'), `${JSON.stringify(line)}\n`)
}

describe('PairEventFollower', () => {
  it('checks reports against the team as the record has it now', async () => {
    const onChange = vi.fn()
    const follower = new PairEventFollower({
      paths,
      step: (_projectId, role) => (role === 'reviewer' ? 'review' : 'build'),
      onChange,
      pollMs: 20
    })
    const worker = agent('worker-1', 'worker', 'w'.repeat(32))
    const tester = agent('tester-1', 'tester', 't'.repeat(32))
    follower.sync('app', [record([worker])])
    report('worker-1', 'worker', 'implementing', worker.token)
    report('tester-1', 'tester', 'implementing', tester.token)
    await vi.waitFor(() => expect(follower.events('app', 'pair-1')).toHaveLength(2))
    expect(
      follower.events('app', 'pair-1').map((event) => event.kind === 'agent' && event.rejected)
    ).toEqual([null, 'unknown-agent'])

    // An agent added while the pair runs is known from the next report on.
    follower.sync('app', [record([worker, tester])])
    report('tester-1', 'tester', 'checks', tester.token)
    await vi.waitFor(() => expect(follower.events('app', 'pair-1')).toHaveLength(3))
    expect(follower.events('app', 'pair-1')[2]).toMatchObject({ kind: 'agent', rejected: null })
    expect(onChange).toHaveBeenCalledWith('app')

    // A pair that stopped is let go of.
    follower.sync('app', [record([worker, tester], 'stopped')])
    expect(follower.events('app', 'pair-1')).toEqual([])
    follower.stopAll()
  })

  it("reads a role's step in the team's project, so a project role picked at review gives verdicts (#222)", async () => {
    const asked: [string, string][] = []
    const follower = new PairEventFollower({
      paths,
      step: (projectId, role) => {
        asked.push([projectId, role])
        return projectId === 'app' && role === 'tester' ? 'review' : null
      },
      onChange: () => {},
      pollMs: 20
    })
    const tester = agent('tester-1', 'tester', 't'.repeat(32))
    follower.sync('app', [record([tester])])
    report('tester-1', 'tester', 'verdict', tester.token)
    await vi.waitFor(() => expect(follower.events('app', 'pair-1')).toHaveLength(1))
    // Only a role at review may report a verdict: the tester is, in this project.
    expect(follower.events('app', 'pair-1')[0]).toMatchObject({ kind: 'agent', rejected: null })
    expect(asked).toContainEqual(['app', 'tester'])
    follower.stopAll()
  })
})
