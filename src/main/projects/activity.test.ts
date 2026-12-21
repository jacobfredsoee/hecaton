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
    expect(projectActivity(view([]))).toEqual({ projectId: 'app', open: 0, label: '' })
  })

  it('counts an idle chat as open, the only agent of the project', () => {
    expect(projectActivity(view([], [chat('idle')]))).toEqual({
      projectId: 'app',
      open: 1,
      label: '1 agent open'
    })
  })

  it('counts a chat that works, one at a permission prompt and one starting as open', () => {
    const chats = [chat('working', 'c1'), chat('permission prompt', 'c2'), chat('starting', 'c3')]
    expect(projectActivity(view([], chats))).toEqual({
      projectId: 'app',
      open: 3,
      label: '3 agents open'
    })
  })

  it('does not count a stopped chat, which is under Done', () => {
    expect(projectActivity(view([], [], [chat('stopped')]))).toEqual({
      projectId: 'app',
      open: 0,
      label: ''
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
    expect(projectActivity(view([team]))).toMatchObject({ open: 11, label: '11 agents open' })
  })

  it("does not count a running team's agent that is stopped, gone, not started or failed", () => {
    const team = pair([
      working,
      { kind: 'stopped' },
      { kind: 'vanished' },
      { kind: 'not-started' },
      { kind: 'failed', reason: 'No access to the repo' }
    ])
    expect(projectActivity(view([team]))).toEqual({
      projectId: 'app',
      open: 1,
      label: '1 agent open'
    })
  })

  it('counts the agents of a team that is still starting', () => {
    const starting = pair([working, { kind: 'not-started' }], 'starting')
    expect(projectActivity(view([starting]))).toMatchObject({ open: 1, label: '1 agent open' })
  })

  it('counts nothing for a merged, done, stopped or failed team, even with a busy session', () => {
    const ended = (['merged', 'done', 'stopped', 'failed'] as const).map((status, index) =>
      pair([working, waiting], status, `pair-${index}`)
    )
    expect(projectActivity(view(ended))).toEqual({ projectId: 'app', open: 0, label: '' })
  })

  it("adds up the teams' agents and the chats", () => {
    const teams = [pair([working, waiting]), pair([working], 'running', 'pair-2')]
    const chats = [chat('idle', 'c1'), chat('working', 'c2')]
    expect(projectActivity(view(teams, chats, [chat('stopped', 'c3')]))).toEqual({
      projectId: 'app',
      open: 5,
      label: '5 agents open'
    })
  })
})

describe('activityLabel', () => {
  it('says how many agents are open, in the singular or the plural', () => {
    expect(activityLabel(0)).toBe('')
    expect(activityLabel(1)).toBe('1 agent open')
    expect(activityLabel(3)).toBe('3 agents open')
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
    expect(service.view().projects.map(({ projectId, open }) => ({ projectId, open }))).toEqual([
      { projectId: 'app', open: 1 },
      { projectId: 'site', open: 0 }
    ])

    // A working agent that starts to wait is still open: nothing to send.
    views = [view([pair([waiting])]), { ...view([]), projectId: 'site' }]
    service.update()
    expect(sent).toHaveLength(1)

    views = [view([pair([waiting, working])]), { ...view([]), projectId: 'site' }]
    service.update()
    expect(sent).toHaveLength(2)
    expect(sent[1]?.projects[0]).toMatchObject({ open: 2, label: '2 agents open' })
  })
})
