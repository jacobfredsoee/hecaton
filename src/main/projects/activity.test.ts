import { describe, expect, it } from 'vitest'
import { pairDescription, pairView } from '../../../test/helpers/agents'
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
  return pairView({
    pairId,
    status,
    description: pairDescription({
      agents: states.map((state, index) => ({
        id: `${roles[index] ?? 'agent'}-1`,
        role: roles[index] ?? 'agent',
        state,
        label: ''
      }))
    })
  })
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
    canChangeModel: true,
    canRestart: false
  }
}

function view(
  pairs: PairAgentsView[],
  agents: AgentView[] = [],
  stoppedAgents: AgentView[] = []
): AgentsView {
  return {
    projectId: 'app',
    agents,
    stoppedAgents,
    pairs,
    mainFailures: [],
    done: [],
    queued: [],
    trust: null,
    problems: [],
    error: null
  }
}

const working: AgentState = { kind: 'working' }
const waiting: AgentState = { kind: 'waiting', for: ['reviewer'] }

describe('projectActivity', () => {
  it('shows nothing when no agent is open', () => {
    expect(projectActivity(view([]))).toEqual({ projectId: 'app', open: 0, working: 0, label: '' })
  })

  it('counts an idle chat as open but not working, the only agent of the project', () => {
    expect(projectActivity(view([], [chat('idle')]))).toEqual({
      projectId: 'app',
      open: 1,
      working: 0,
      label: '1 agent open'
    })
  })

  it('counts a working chat as open and working (#510)', () => {
    expect(projectActivity(view([], [chat('working')]))).toEqual({
      projectId: 'app',
      open: 1,
      working: 1,
      label: '1 agent open, 1 working'
    })
  })

  it('counts a chat at a permission prompt and one starting as open but not working', () => {
    const chats = [chat('permission prompt', 'c1'), chat('starting', 'c2'), chat('idle', 'c3')]
    expect(projectActivity(view([], chats))).toEqual({
      projectId: 'app',
      open: 3,
      working: 0,
      label: '3 agents open'
    })
  })

  it('does not count a stopped chat, which is under Done', () => {
    expect(projectActivity(view([], [], [chat('stopped')]))).toEqual({
      projectId: 'app',
      open: 0,
      working: 0,
      label: ''
    })
  })

  it('counts a working team agent as working, and a waiting one as open but not working (#510)', () => {
    expect(projectActivity(view([pair([working, waiting])]))).toEqual({
      projectId: 'app',
      open: 2,
      working: 1,
      label: '2 agents open, 1 working'
    })
    expect(projectActivity(view([pair([waiting, { kind: 'idle' }])]))).toEqual({
      projectId: 'app',
      open: 2,
      working: 0,
      label: '2 agents open'
    })
  })

  it("counts a running team's agents whose session runs, whatever they are doing", () => {
    const team = pair([
      working,
      waiting,
      { kind: 'needs-you', question: 'Include archived rows?' },
      { kind: 'asked', to: 'taskmaster' },
      { kind: 'passed-on' },
      { kind: 'permission-prompt' },
      { kind: 'idle' },
      { kind: 'approved', waitingFor: ['checks'] },
      { kind: 'ready-to-merge' },
      { kind: 'merging' },
      { kind: 'merged' }
    ])
    expect(projectActivity(view([team]))).toMatchObject({
      open: 11,
      working: 1,
      label: '11 agents open, 1 working'
    })
  })

  it("does not count a running team's agent that is stopped, gone, not started or failed", () => {
    const team = pair([
      waiting,
      { kind: 'stopped' },
      { kind: 'vanished' },
      { kind: 'not-started' },
      { kind: 'failed', reason: 'No access to the repo' }
    ])
    expect(projectActivity(view([team]))).toEqual({
      projectId: 'app',
      open: 1,
      working: 0,
      label: '1 agent open'
    })
  })

  it('counts the agents of a team that is still starting', () => {
    const starting = pair([working, { kind: 'not-started' }], 'starting')
    expect(projectActivity(view([starting]))).toMatchObject({
      open: 1,
      working: 1,
      label: '1 agent open, 1 working'
    })
  })

  it('counts nothing for a merged, done, stopped or failed team, even with a busy session', () => {
    const ended = (['merged', 'done', 'stopped', 'failed'] as const).map((status, index) =>
      pair([working, waiting], status, `pair-${index}`)
    )
    expect(projectActivity(view(ended))).toEqual({
      projectId: 'app',
      open: 0,
      working: 0,
      label: ''
    })
  })

  it("adds up the teams' agents and the chats, and the working ones of each", () => {
    const teams = [pair([working, waiting]), pair([working], 'running', 'pair-2')]
    const chats = [chat('idle', 'c1'), chat('working', 'c2')]
    expect(projectActivity(view(teams, chats, [chat('stopped', 'c3')]))).toEqual({
      projectId: 'app',
      open: 5,
      working: 3,
      label: '5 agents open, 3 working'
    })
  })
})

describe('activityLabel', () => {
  it('says how many agents are open, in the singular or the plural', () => {
    expect(activityLabel({ open: 0, working: 0 })).toBe('')
    expect(activityLabel({ open: 1, working: 0 })).toBe('1 agent open')
    expect(activityLabel({ open: 3, working: 0 })).toBe('3 agents open')
  })

  it('adds how many of them work, when any does (#510)', () => {
    expect(activityLabel({ open: 1, working: 1 })).toBe('1 agent open, 1 working')
    expect(activityLabel({ open: 3, working: 1 })).toBe('3 agents open, 1 working')
    expect(activityLabel({ open: 3, working: 2 })).toBe('3 agents open, 2 working')
  })
})

describe('ActivityService', () => {
  it('sends every project, and sends again only when something changed', () => {
    const site = { ...view([]), projectId: 'site' }
    let views = [view([pair([working])]), site]
    const sent: ActivityView[] = []
    const service = new ActivityService({
      collect: () => views,
      onChange: (changed) => sent.push(changed)
    })
    expect(service.view()).toEqual({ projects: [] })

    service.update()
    service.update()
    expect(sent).toHaveLength(1)
    expect(
      service.view().projects.map(({ projectId, open, working }) => ({ projectId, open, working }))
    ).toEqual([
      { projectId: 'app', open: 1, working: 1 },
      { projectId: 'site', open: 0, working: 0 }
    ])

    // A working agent that starts to wait is still open, but no longer works (#510).
    views = [view([pair([waiting])]), site]
    service.update()
    expect(sent).toHaveLength(2)
    expect(sent[1]?.projects[0]).toMatchObject({ open: 1, working: 0, label: '1 agent open' })

    // It waits for you now: still open, still not working, so nothing to send.
    views = [view([pair([{ kind: 'needs-you', question: 'Include archived rows?' }])]), site]
    service.update()
    expect(sent).toHaveLength(2)

    views = [view([pair([waiting, working])]), site]
    service.update()
    expect(sent).toHaveLength(3)
    expect(sent[2]?.projects[0]).toMatchObject({
      open: 2,
      working: 1,
      label: '2 agents open, 1 working'
    })
  })
})
