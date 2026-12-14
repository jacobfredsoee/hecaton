import { describe, expect, it } from 'vitest'
import type { AgentBadge, AgentsView, AgentView, PairAgentsView } from '../../shared/agents'
import type { ActivityView } from '../../shared/activity'
import type { AgentState, PairStatus } from '../../shared/pairs'
import { ActivityService, activityLabel, projectActivity } from './activity'

function pair(
  states: AgentState[],
  status: PairStatus = 'running',
  pairId = 'pair-1'
): PairAgentsView {
  const roles = ['worker', 'reviewer']
  return {
    pairId,
    issueKey: 'o/app#3',
    repo: 'o/app',
    issueNumber: 3,
    title: 'Mirror figure',
    branch: 'hecaton/3-mirror-figure',
    status,
    agents: [],
    description: {
      phase: 'implementing',
      label: 'implementing',
      agents: states.map((state, index) => ({
        id: `${roles[index] ?? 'agent'}-1`,
        role: roles[index] ?? 'agent',
        state,
        label: ''
      })),
      question: null,
      pullRequest: null,
      round: { current: 1, max: 3 },
      timeline: [],
      rejected: 0
    },
    attention: null,
    merge: null,
    autoMerge: false,
    approver: 'team'
  }
}

function chat(badge: AgentBadge, sessionId = 'c1'): AgentView {
  return {
    sessionId,
    name: `hecaton-app-chat-${sessionId}`,
    label: 'Chat 1',
    canRename: true,
    badge,
    terminalId: null,
    stopped: badge === 'stopped',
    agentType: 'general',
    emblem: { id: 'generalist', letter: null, title: 'Generalist' },
    modelLine: null,
    asked: { model: null, effort: null },
    pendingChange: null,
    canChangeModel: true
  }
}

function view(pairs: PairAgentsView[], agents: AgentView[] = []): AgentsView {
  return {
    projectId: 'app',
    agents,
    stoppedAgents: [],
    pairs,
    done: [],
    queued: [],
    trust: null,
    problems: [],
    error: null,
    roleChoices: { roles: [], invalid: [] }
  }
}

const working: AgentState = { kind: 'working' }
const waiting: AgentState = { kind: 'waiting', for: ['reviewer'] }

describe('projectActivity', () => {
  it('shows nothing when nothing runs', () => {
    expect(projectActivity(view([]))).toEqual({
      projectId: 'app',
      state: 'none',
      pairs: 0,
      working: 0,
      label: ''
    })
  })

  it('is working while an agent of a running pair works', () => {
    expect(projectActivity(view([pair([working, { kind: 'not-started' }])]))).toEqual({
      projectId: 'app',
      state: 'working',
      pairs: 1,
      working: 1,
      label: '1 pair running, 1 agent working'
    })
  })

  it('stands still while everyone in a running pair waits', () => {
    const everyoneWaits = pair([waiting, { kind: 'approved', waitingFor: ['checks'] }])
    expect(projectActivity(view([everyoneWaits]))).toEqual({
      projectId: 'app',
      state: 'waiting',
      pairs: 1,
      working: 0,
      label: '1 pair running, all agents waiting'
    })
  })

  it('counts a pair that waits for you as running, but not as working', () => {
    const asks = pair([{ kind: 'needs-you', question: 'Include archived rows?' }, waiting])
    const prompt = pair([{ kind: 'permission-prompt' }, waiting], 'running', 'pair-2')
    expect(projectActivity(view([asks, prompt]))).toMatchObject({
      state: 'waiting',
      pairs: 2,
      working: 0,
      label: '2 pairs running, all agents waiting'
    })
  })

  it('counts a pair that is still starting', () => {
    expect(projectActivity(view([pair([{ kind: 'not-started' }], 'starting')]))).toMatchObject({
      state: 'waiting',
      pairs: 1,
      working: 0
    })
  })

  it('is working when only a chat agent works', () => {
    expect(projectActivity(view([], [chat('working')]))).toEqual({
      projectId: 'app',
      state: 'working',
      pairs: 0,
      working: 1,
      label: '1 agent working'
    })
  })

  it('does not count a chat that is idle, stopped or on a permission prompt', () => {
    const chats = [chat('idle', 'c1'), chat('stopped', 'c2'), chat('permission prompt', 'c3')]
    expect(projectActivity(view([], chats))).toMatchObject({ state: 'none', label: '' })
  })

  it('shows nothing for a finished, stopped or failed pair, even with a busy session', () => {
    const ended = (['merged', 'done', 'stopped', 'failed'] as const).map((status, index) =>
      pair([working, working], status, `pair-${index}`)
    )
    expect(projectActivity(view(ended))).toMatchObject({ state: 'none', pairs: 0, working: 0 })
  })

  it('adds up pairs and agents, chats included', () => {
    const pairs = [pair([working, waiting]), pair([working, working], 'running', 'pair-2')]
    expect(projectActivity(view(pairs, [chat('working'), chat('idle', 'c2')]))).toMatchObject({
      state: 'working',
      pairs: 2,
      working: 4,
      label: '2 pairs running, 4 agents working'
    })
  })
})

describe('activityLabel', () => {
  it('says what runs, in the singular or the plural', () => {
    expect(activityLabel(0, 0)).toBe('')
    expect(activityLabel(1, 0)).toBe('1 pair running, all agents waiting')
    expect(activityLabel(2, 1)).toBe('2 pairs running, 1 agent working')
    expect(activityLabel(0, 2)).toBe('2 agents working')
  })
})

describe('ActivityService', () => {
  it('sends every project, and sends again only when something changed', () => {
    let views = [view([pair([working])]), { ...view([]), projectId: 'site' }]
    const sent: ActivityView[] = []
    const service = new ActivityService({
      collect: () => views,
      onChange: (changed) => sent.push(changed)
    })
    expect(service.view()).toEqual({ projects: [] })

    service.update()
    service.update()
    expect(sent).toHaveLength(1)
    expect(service.view().projects.map(({ projectId, state }) => ({ projectId, state }))).toEqual([
      { projectId: 'app', state: 'working' },
      { projectId: 'site', state: 'none' }
    ])

    views = [view([pair([waiting])]), { ...view([]), projectId: 'site' }]
    service.update()
    expect(sent).toHaveLength(2)
    expect(sent[1]?.projects[0]).toMatchObject({ state: 'waiting' })
  })
})
