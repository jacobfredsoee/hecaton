import { describe, expect, it } from 'vitest'
import { pairDescription, pairView, teamQuestion } from '../../../test/helpers/agents'
import type { AgentsView, PairAgentsView } from '../../shared/agents'
import type {
  AgentState,
  MergeView,
  PairDescription,
  PairStuck,
  TeamQuestion
} from '../../shared/pairs'
import { listNeeds, newNeeds } from './needs'

function pair(
  states: Partial<Record<'worker-1' | 'reviewer-1', AgentState>>,
  change: Partial<PairAgentsView> = {},
  phase: PairDescription['phase'] = 'implementing'
): PairAgentsView {
  const worker = states['worker-1'] ?? { kind: 'working' }
  const reviewer = states['reviewer-1'] ?? { kind: 'not-started' }
  return pairView({
    agents: [
      {
        sessionId: 'w1',
        agentId: 'worker-1',
        name: 'n',
        label: 'Worker',
        what: 'Worker',
        canRename: false,
        badge: 'working',
        terminalId: null,
        stopped: false,
        emblem: { id: 'worker', letter: null, title: 'Worker' },
        modelLine: null,
        asked: { model: null, effort: null },
        pendingChange: null,
        canChangeModel: true,
        canRestart: false
      },
      {
        sessionId: 'r1',
        agentId: 'reviewer-1',
        name: 'n',
        label: 'Reviewer',
        what: 'Reviewer',
        canRename: false,
        badge: 'idle',
        terminalId: null,
        stopped: false,
        emblem: { id: 'reviewer', letter: null, title: 'Reviewer' },
        modelLine: null,
        asked: { model: null, effort: null },
        pendingChange: null,
        canChangeModel: true,
        canRestart: false
      }
    ],
    description: pairDescription({
      phase,
      label: phase,
      agents: [
        { id: 'worker-1', role: 'worker', state: worker, label: '' },
        { id: 'reviewer-1', role: 'reviewer', state: reviewer, label: '' }
      ],
      pullRequest: null
    }),
    ...change
  })
}

/** A led team: the taskmaster first, with the worker and the reviewer as `pair` gives them. */
function led(
  states: Parameters<typeof pair>[0] & { 'taskmaster-1'?: AgentState },
  change: Partial<PairAgentsView> = {},
  phase: PairDescription['phase'] = 'implementing'
): PairAgentsView {
  const usual = pair(states, change, phase)
  const [worker, reviewer] = usual.agents
  if (!worker || !reviewer) throw new Error('no agents')
  return {
    ...usual,
    agents: [
      {
        ...worker,
        sessionId: 't1',
        agentId: 'taskmaster-1',
        label: 'Taskmaster',
        what: 'Taskmaster',
        step: 'lead',
        emblem: { id: 'taskmaster', letter: null, title: 'Taskmaster' }
      },
      { ...worker, step: 'build' },
      { ...reviewer, step: 'review' }
    ],
    description: {
      ...usual.description,
      agents: [
        {
          id: 'taskmaster-1',
          role: 'taskmaster',
          state: states['taskmaster-1'] ?? { kind: 'idle' },
          label: ''
        },
        ...usual.description.agents
      ]
    }
  }
}

function view(pairs: PairAgentsView[], agents: AgentsView['agents'] = []): AgentsView {
  return {
    projectId: 'app',
    agents,
    stoppedAgents: [],
    pairs,
    mainFailures: [],
    done: [],
    queued: [],
    trust: null,
    problems: [],
    error: null
  }
}

const project = (v: AgentsView) => [{ projectId: 'app', projectName: 'App', view: v }]

describe('listNeeds', () => {
  it('lists nothing while everyone is working', () => {
    expect(listNeeds(project(view([pair({})])))).toEqual([])
  })

  it('lists a question, with the question as the text', () => {
    expect(
      listNeeds(
        project(
          view([pair({ 'worker-1': { kind: 'needs-you', question: 'Include archived rows?' } })])
        )
      )
    ).toEqual([
      {
        key: 'app pair-1 worker-1 needs-you Include archived rows?',
        projectId: 'app',
        kind: 'needs-you',
        sessionId: 'w1',
        title: '#3 Mirror figure: Worker asks',
        body: 'Include archived rows?'
      }
    ])
  })

  it('names an agent of a team by its role, with the name it gave itself after it (#532)', () => {
    const base = pair({
      'worker-1': { kind: 'needs-you', question: 'Include archived rows?' },
      'reviewer-1': { kind: 'permission-prompt' }
    })
    const named = {
      ...base,
      agents: base.agents.map((agent) =>
        agent.agentId === 'worker-1' ? { ...agent, label: 'Retry backoff tests' } : agent
      )
    }
    expect(listNeeds(project(view([named]))).map((item) => item.title)).toEqual([
      '#3 Mirror figure: Worker (Retry backoff tests) asks',
      // Until it names itself, its role alone.
      '#3 Mirror figure: Reviewer is waiting on a permission prompt'
    ])
  })

  describe('questions with a lead (#213)', () => {
    const TIME = '2026-12-14T10:05:00.000Z'
    const asked = (change: Partial<TeamQuestion>): TeamQuestion =>
      teamQuestion({ time: TIME, ...change })
    const listed = (
      states: Parameters<typeof led>[0],
      ...questions: TeamQuestion[]
    ): ReturnType<typeof listNeeds> => {
      const team = led(states)
      return listNeeds(
        project(view([{ ...team, description: { ...team.description, questions } }]))
      )
    }
    const NOTE = 'The issue does not say, and it is your call.'
    const passed = (change: Partial<TeamQuestion> = {}): TeamQuestion =>
      asked({
        state: 'passed-on',
        label: 'passed to you',
        note: { role: 'taskmaster', text: NOTE },
        ...change
      })
    /** The worker's question as the item of what needs you, on the session it names. */
    const passedItem = (sessionId: string) => ({
      key: `app pair-1 worker-1 needs-you ${TIME}`,
      projectId: 'app',
      kind: 'needs-you',
      sessionId,
      title: '#3 Mirror figure: Worker asks, passed on by the taskmaster',
      body: `Include archived rows?\nTaskmaster: ${NOTE}`
    })

    it('lists nothing while the question is with the taskmaster', () => {
      expect(listed({ 'worker-1': { kind: 'asked', to: 'taskmaster' } }, asked({}))).toEqual([])
    })

    // #544: you answer it where the taskmaster told you why it could not.
    it("lists a question the taskmaster passed on on the taskmaster's terminal, with its note, once per question", () => {
      expect(
        listed(
          {
            'taskmaster-1': { kind: 'needs-you', question: NOTE },
            'worker-1': { kind: 'asked', to: 'taskmaster' }
          },
          passed()
        )
      ).toEqual([passedItem('t1')])
      // The taskmaster passed your answer on, then the worker went on: nothing needs you.
      const answered = passed({
        state: 'answered',
        label: 'answered',
        note: { role: 'taskmaster', text: 'Yes.' }
      })
      const idle = { 'taskmaster-1': { kind: 'idle' } } as const
      expect(
        listed({ ...idle, 'worker-1': { kind: 'asked', to: 'taskmaster' } }, answered)
      ).toEqual([])
      expect(
        listed({ ...idle, 'worker-1': { kind: 'working' } }, { ...answered, open: false })
      ).toEqual([])
    })

    it('lists each question the taskmaster passed on, and its own, each on the taskmaster', () => {
      const own = asked({
        agent: 'taskmaster-1',
        role: 'taskmaster',
        time: '2026-12-14T10:07:00.000Z',
        text: 'Plan it first?',
        state: 'with-you',
        label: 'with you',
        lead: null
      })
      const reviewer = passed({
        agent: 'reviewer-1',
        role: 'reviewer',
        time: '2026-12-14T10:06:00.000Z',
        text: 'Squash or not?'
      })
      // A closed one needs nothing.
      const closed = passed({ time: '2026-12-14T10:01:00.000Z', open: false })
      const items = listed(
        {
          'taskmaster-1': { kind: 'needs-you', question: 'Plan it first?' },
          'worker-1': { kind: 'asked', to: 'taskmaster' },
          'reviewer-1': { kind: 'asked', to: 'taskmaster' }
        },
        own,
        reviewer,
        closed,
        passed()
      )
      expect(items.map(({ key, sessionId, title }) => [key, sessionId, title])).toEqual([
        [
          'app pair-1 taskmaster-1 needs-you 2026-12-14T10:07:00.000Z',
          't1',
          '#3 Mirror figure: Taskmaster asks'
        ],
        [
          'app pair-1 reviewer-1 needs-you 2026-12-14T10:06:00.000Z',
          't1',
          '#3 Mirror figure: Reviewer asks, passed on by the taskmaster'
        ],
        [`app pair-1 worker-1 needs-you ${TIME}`, 't1', passedItem('t1').title]
      ])
    })

    it('lists nothing for a passed-on question while the taskmaster is busy', () => {
      expect(
        listed(
          { 'taskmaster-1': { kind: 'working' }, 'worker-1': { kind: 'asked', to: 'taskmaster' } },
          passed()
        )
      ).toEqual([])
    })

    it('lists a passed-on question on the agent that asked once the taskmaster cannot act', () => {
      expect(
        listed(
          {
            'taskmaster-1': { kind: 'stopped' },
            'worker-1': { kind: 'needs-you', question: 'Include archived rows?' }
          },
          passed()
        )
      ).toEqual([passedItem('w1')])
    })

    it('lists a question the taskmaster did not answer, and says so', () => {
      const late = asked({
        state: 'with-you',
        label: 'with you',
        note: { role: null, text: 'The taskmaster did not answer.' }
      })
      expect(
        listed(
          {
            'taskmaster-1': { kind: 'idle' },
            'worker-1': { kind: 'needs-you', question: 'Include archived rows?' }
          },
          late
        )
      ).toEqual([
        {
          key: `app pair-1 worker-1 needs-you ${TIME}`,
          projectId: 'app',
          kind: 'needs-you',
          sessionId: 'w1',
          title: '#3 Mirror figure: Worker asks',
          body: 'Include archived rows?\nThe taskmaster did not answer.'
        }
      ])
    })
  })

  it("lists a planner's question, failure and gone session, and nothing once its team is done (#206)", () => {
    const planner = (state: AgentState, status: PairAgentsView['status'] = 'running') => {
      const base = pair({})
      const agent = base.agents[0]
      if (!agent) throw new Error('No agent')
      return pair(
        {},
        {
          clarify: true,
          status,
          branch: null,
          agents: [
            { ...agent, sessionId: 'p1', agentId: 'planner-1', label: 'Planner', what: 'Planner' }
          ],
          description: {
            ...base.description,
            phase: 'planning',
            agents: [{ id: 'planner-1', role: 'planner', state, label: '' }],
            round: null
          }
        }
      )
    }
    const listed = (state: AgentState, status?: PairAgentsView['status']) =>
      listNeeds(project(view([planner(state, status)]))).map(({ kind, sessionId, title }) => ({
        kind,
        sessionId,
        title
      }))
    expect(listed({ kind: 'needs-you', question: 'Archive or delete?' })).toEqual([
      { kind: 'needs-you', sessionId: 'p1', title: '#3 Mirror figure: Planner asks' }
    ])
    expect(listed({ kind: 'failed', reason: 'No access.' })).toEqual([
      { kind: 'failed', sessionId: 'p1', title: '#3 Mirror figure: Planner failed' }
    ])
    expect(listed({ kind: 'vanished' })).toEqual([
      {
        kind: 'session-gone',
        sessionId: 'p1',
        title: '#3 Mirror figure: the planner session is gone'
      }
    ])
    expect(listed({ kind: 'stopped' }, 'done')).toEqual([])
  })

  it('lists permission prompts, failures and gone sessions of pair agents', () => {
    const items = listNeeds(
      project(
        view([
          pair({
            'worker-1': { kind: 'permission-prompt' },
            'reviewer-1': { kind: 'failed', reason: 'No simulator' }
          }),
          pair(
            { 'worker-1': { kind: 'vanished' } },
            { pairId: 'pair-2', issueNumber: 4, title: 'Map' }
          )
        ])
      )
    )
    expect(
      items.map(({ key, kind, sessionId, title, body }) => ({ key, kind, sessionId, title, body }))
    ).toEqual([
      {
        key: 'app pair-1 worker-1 permission-prompt',
        kind: 'permission-prompt',
        sessionId: 'w1',
        title: '#3 Mirror figure: Worker is waiting on a permission prompt',
        body: 'Open its terminal to answer it.'
      },
      {
        key: 'app pair-1 reviewer-1 failed',
        kind: 'failed',
        sessionId: 'r1',
        title: '#3 Mirror figure: Reviewer failed',
        body: 'No simulator'
      },
      {
        key: 'app pair-2 worker-1 session-gone',
        kind: 'session-gone',
        sessionId: 'w1',
        title: '#4 Map: the worker session is gone',
        body: 'It was removed or has died. Stop the team, or start the issue again.'
      }
    ])
  })

  it('lists the round limit and a missing review token for the pair', () => {
    const atLimit = pair(
      {},
      { attention: { kind: 'round-limit', message: 'Changes were requested 3 times.' } },
      'round limit'
    )
    const token = pair(
      {},
      {
        pairId: 'pair-2',
        attention: { kind: 'review-token-missing', message: 'The review token file is missing.' }
      }
    )
    expect(
      listNeeds(project(view([atLimit, token]))).map(({ key, kind, sessionId, body }) => ({
        key,
        kind,
        sessionId,
        body
      }))
    ).toEqual([
      {
        key: 'app pair-1 round-limit',
        kind: 'round-limit',
        sessionId: 'w1',
        body: 'Changes were requested 3 times.'
      },
      {
        key: 'app pair-2 review-token-missing',
        kind: 'review-token-missing',
        sessionId: 'w1',
        body: 'The review token file is missing.'
      }
    ])
  })

  it('lists what needs you about a team led by a taskmaster on its worker, not on the taskmaster listed first (#211)', () => {
    const usual = pair(
      {},
      { attention: { kind: 'round-limit', message: 'Changes were requested 3 times.' } },
      'round limit'
    )
    const [worker, reviewer] = usual.agents
    if (!worker || !reviewer) throw new Error('no agents')
    const led: PairAgentsView = {
      ...usual,
      agents: [
        {
          ...worker,
          sessionId: 't1',
          agentId: 'taskmaster-1',
          label: 'Taskmaster',
          step: 'lead',
          emblem: { id: 'taskmaster', letter: null, title: 'Taskmaster' }
        },
        { ...worker, step: 'build' },
        { ...reviewer, step: 'review' }
      ]
    }
    expect(
      listNeeds(project(view([led]))).map(({ kind, sessionId }) => ({ kind, sessionId }))
    ).toEqual([{ kind: 'round-limit', sessionId: 'w1' }])
    const merged: PairAgentsView = {
      ...led,
      status: 'merged',
      attention: { kind: 'cleanup-failed', message: 'The worktree could not be removed.' }
    }
    expect(
      listNeeds(project(view([merged]))).map(({ kind, sessionId }) => ({ kind, sessionId }))
    ).toEqual([{ kind: 'failed', sessionId: 'w1' }])
  })

  // #212: a taskmaster that has not decided, and an agent that failed in a led team.
  describe('a team led by a taskmaster (#212)', () => {
    const SILENT =
      'The taskmaster has not decided whether #3 is planned first. Ask it in its terminal, or stop the team.'
    it("lists a silent taskmaster once, on the taskmaster's own terminal", () => {
      const silent = led(
        { 'worker-1': { kind: 'not-started' } },
        { attention: { kind: 'lead-silent', message: SILENT } },
        'deciding'
      )
      expect(listNeeds(project(view([silent])))).toEqual([
        {
          key: 'app pair-1 lead-silent',
          projectId: 'app',
          kind: 'lead-silent',
          sessionId: 't1',
          title: '#3 Mirror figure: needs you',
          body: SILENT
        }
      ])
      // Gone once it decides, and with the team stopped, which leaves the view.
      expect(
        listNeeds(project(view([led({ 'worker-1': { kind: 'not-started' } }, {}, 'deciding')])))
      ).toEqual([])
      expect(listNeeds(project(view([])))).toEqual([])
    })

    it('lists a failed agent of a led team as it lists any failure, on that agent, as before', () => {
      const failed = led(
        { 'worker-1': { kind: 'failed', reason: 'Round or square corners?' } },
        {},
        'failed'
      )
      expect(listNeeds(project(view([failed])))).toEqual([
        {
          key: 'app pair-1 worker-1 failed',
          projectId: 'app',
          kind: 'failed',
          sessionId: 'w1',
          title: '#3 Mirror figure: Worker failed',
          body: 'Round or square corners?'
        }
      ])
    })
  })

  it('lists no round limit for a planning round at the limit (#207), only the planner asking', () => {
    const planning = pair(
      { 'worker-1': { kind: 'waiting', for: ['planner'] } },
      {
        description: {
          ...pair({}).description,
          phase: 'needs you',
          label: 'needs you',
          questions: [
            {
              agent: 'planner-1',
              role: 'planner',
              time: '2026-12-14T10:00:00.000Z',
              text: 'Which colour?',
              open: true,
              holds: true,
              state: 'with-you',
              label: 'with you',
              lead: null,
              note: null
            }
          ],
          agents: [
            ...pair({}).description.agents,
            {
              id: 'planner-1',
              role: 'planner',
              state: { kind: 'needs-you', question: 'Which colour?' },
              label: 'needs you'
            }
          ],
          round: { current: 3, max: 3 }
        }
      }
    )
    expect(listNeeds(project(view([planning]))).map(({ kind, title }) => [kind, title])).toEqual([
      ['needs-you', '#3 Mirror figure: Planner asks']
    ])
    // Between its questions: nothing needs you.
    expect(listNeeds(project(view([pair({}, {}, 'planning')])))).toEqual([])
  })

  it('lists a hand-off waiting for a stopped session, but not twice for a gone one', () => {
    const message =
      'A hand-off is waiting, but the worker session is stopped. Restart it to deliver the hand-off.'
    const stopped = pair(
      { 'worker-1': { kind: 'stopped' } },
      { attention: { kind: 'session-stopped', message } }
    )
    expect(listNeeds(project(view([stopped])))).toEqual([
      {
        key: 'app pair-1 session-stopped',
        projectId: 'app',
        kind: 'session-stopped',
        sessionId: 'w1',
        title: '#3 Mirror figure: a hand-off is waiting',
        body: message
      }
    ])
    const gone = pair(
      { 'worker-1': { kind: 'vanished' } },
      {
        attention: {
          kind: 'session-stopped',
          message:
            'A hand-off is waiting, but the worker session is gone, so it cannot be delivered.'
        }
      }
    )
    expect(listNeeds(project(view([gone]))).map((item) => item.kind)).toEqual(['session-gone'])
  })

  it("lists a hand-off waiting on a session that stays busy, on that agent's terminal (#517)", () => {
    const message =
      'A hand-off to the reviewer has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.'
    const busy = pair(
      { 'worker-1': { kind: 'waiting', for: ['reviewer'] }, 'reviewer-1': { kind: 'working' } },
      { attention: { kind: 'session-busy', message, agent: 'reviewer-1' } },
      'in review'
    )
    expect(listNeeds(project(view([busy])))).toEqual([
      {
        key: 'app pair-1 session-busy',
        projectId: 'app',
        kind: 'session-busy',
        sessionId: 'r1',
        title: '#3 Mirror figure: a hand-off is waiting',
        body: message
      }
    ])
    // Gone once the hand-off is delivered or the reviewer reports again.
    expect(listNeeds(project(view([pair({ 'reviewer-1': { kind: 'working' } })])))).toEqual([])
  })

  it('lists an agent that did not go on after the app told it to continue, on its own terminal (#518)', () => {
    const message =
      'The reviewer stopped before it reported, and did not go on after the app told it to continue. Look in its terminal.'
    const stopped = pair(
      { 'worker-1': { kind: 'waiting', for: ['reviewer'] }, 'reviewer-1': { kind: 'interrupted' } },
      { attention: { kind: 'did-not-continue', agent: 'reviewer-1', message } },
      'in review'
    )
    expect(listNeeds(project(view([stopped])))).toEqual([
      {
        key: 'app pair-1 did-not-continue reviewer-1',
        projectId: 'app',
        kind: 'did-not-continue',
        sessionId: 'r1',
        title: '#3 Mirror figure: needs you',
        body: message
      }
    ])
    // Gone once it reports again.
    const reported = pair({ 'reviewer-1': { kind: 'working' } }, {}, 'in review')
    expect(listNeeds(project(view([reported])))).toEqual([])
  })

  it('lists a queued pair that could not start when its turn came, and not one still waiting (#100)', () => {
    const queued: AgentsView['queued'] = [
      {
        pairId: 'pair-2',
        issueKey: 'o/app#4',
        repo: 'o/app',
        issueNumber: 4,
        title: 'Check-in',
        place: 1,
        waitsFor: null,
        error: null,
        autoQueued: false
      },
      {
        pairId: 'pair-3',
        issueKey: 'o/app#5',
        repo: 'o/app',
        issueNumber: 5,
        title: 'Detailed map',
        place: null,
        waitsFor: null,
        error: 'An open pull request already closes o/app#5.',
        autoQueued: false
      },
      // Waiting for its blockers (#117) needs no one.
      {
        pairId: 'pair-4',
        issueKey: 'o/app#6',
        repo: 'o/app',
        issueNumber: 6,
        title: 'Next link',
        place: null,
        waitsFor: ['o/app#4'],
        error: null,
        autoQueued: false
      }
    ]
    expect(listNeeds(project({ ...view([]), queued }))).toEqual([
      {
        key: 'app pair-3 left-queue',
        projectId: 'app',
        kind: 'failed',
        sessionId: null,
        title: '#5 Detailed map: could not start from the queue',
        body: 'An open pull request already closes o/app#5.'
      }
    ])
  })

  it('lists a clean-up after a merge that failed', () => {
    const failed = pair(
      {},
      { status: 'merged', attention: { kind: 'cleanup-failed', message: 'Cleaning up failed.' } }
    )
    expect(
      listNeeds(project(view([failed]))).map(({ key, kind, body }) => ({ key, kind, body }))
    ).toEqual([{ key: 'app pair-1 cleanup-failed', kind: 'failed', body: 'Cleaning up failed.' }])
  })

  it('lists nothing for a done pair, and for a merged pair only a failed clean-up', () => {
    const states = {
      'worker-1': { kind: 'vanished' },
      'reviewer-1': { kind: 'needs-you', question: 'x?' }
    } as const
    const done = pair(states, { status: 'done' })
    const merged = pair(states, { pairId: 'pair-2', status: 'merged' })
    expect(listNeeds(project(view([done, merged])))).toEqual([])
    const failed = pair(states, {
      pairId: 'pair-3',
      status: 'merged',
      attention: { kind: 'cleanup-failed', message: 'Cleaning up failed.' }
    })
    expect(listNeeds(project(view([done, failed]))).map((item) => item.key)).toEqual([
      'app pair-3 cleanup-failed'
    ])
  })

  it('does not list a pull request that GitHub has not confirmed yet: it is checked again by itself', () => {
    const waiting = pair(
      {},
      { attention: { kind: 'pull-request-mismatch', message: 'Checking again.' } }
    )
    expect(listNeeds(project(view([waiting])))).toEqual([])
  })

  it('lists a chat on a permission prompt, and not a busy one', () => {
    const chat = (sessionId: string, badge: string) => ({
      sessionId,
      name: 'n',
      label: 'Chat 1',
      canRename: true,
      badge,
      terminalId: null,
      stopped: false,
      what: 'Generalist',
      emblem: { id: 'generalist' as const, letter: null, title: 'Generalist' },
      modelLine: null,
      asked: { model: null, effort: null },
      pendingChange: null,
      canChangeModel: true,
      canRestart: false
    })
    expect(
      listNeeds(project(view([], [chat('c1', 'permission prompt'), chat('c2', 'working')])))
    ).toEqual([
      {
        key: 'app c1 permission-prompt',
        projectId: 'app',
        kind: 'permission-prompt',
        sessionId: 'c1',
        title: 'App: Chat 1 is waiting on a permission prompt',
        body: 'Open its terminal to answer it.'
      }
    ])
  })
})

describe('newNeeds', () => {
  const question = listNeeds(
    project(view([pair({ 'worker-1': { kind: 'needs-you', question: 'x?' } })]))
  )
  const prompt = listNeeds(project(view([pair({ 'reviewer-1': { kind: 'permission-prompt' } })])))

  it('finds a second question in a row as a new occurrence', () => {
    const second = listNeeds(
      project(view([pair({ 'worker-1': { kind: 'needs-you', question: 'y?' } })]))
    )
    expect(newNeeds(question, second)).toEqual(second)
  })

  it('finds an item appearing, not one that stays, and again one that comes back after it was resolved', () => {
    expect(newNeeds([], question)).toEqual(question)
    expect(newNeeds(question, question)).toEqual([])
    expect(newNeeds(question, [...question, ...prompt])).toEqual(prompt)
    expect(newNeeds([...question, ...prompt], prompt)).toEqual([])
    expect(newNeeds(prompt, [])).toEqual([])
    expect(newNeeds([], question)).toEqual(question)
  })
})

describe('listNeeds: a pair that is stuck (#88)', () => {
  const merge = (stuck: PairStuck, pr = 12): MergeView => ({
    pullRequest: {
      number: pr,
      url: `https://github.com/o/app/pull/${pr}`,
      checks: 'passed',
      conflicts: 'none'
    },
    gates: [],
    stuck
  })
  const idle: AgentState = { kind: 'idle' }

  it('lists a stuck pair once, with the gate that holds it', () => {
    const stuck: PairStuck = {
      gate: 'approved',
      label: 'Approved',
      reason: 'The reviewer requested changes.',
      since: 0
    }
    const items = listNeeds(
      project(view([pair({ 'worker-1': idle, 'reviewer-1': idle }, { merge: merge(stuck) })]))
    )
    expect(items).toEqual([
      {
        key: 'app pair-1 stuck approved',
        projectId: 'app',
        kind: 'stuck',
        sessionId: 'w1',
        title: '#3 Mirror figure: stuck',
        body: 'Nobody is acting on it. Approved: The reviewer requested changes.'
      }
    ])
    // Not for a pair that is no longer running.
    expect(listNeeds(project(view([pair({}, { status: 'merged', merge: merge(stuck) })])))).toEqual(
      []
    )
  })

  it('lists a failing default branch once per failed run, for the project, not once per pair', () => {
    const link = 'https://github.com/o/app/actions/runs/42'
    const stuck: PairStuck = {
      gate: 'main-healthy',
      label: 'Main healthy',
      reason: 'The latest run on main failed.',
      since: 0,
      link
    }
    const first = pair({ 'worker-1': idle, 'reviewer-1': idle }, { merge: merge(stuck) })
    const second = pair(
      { 'worker-1': idle, 'reviewer-1': idle },
      { pairId: 'pair-2', issueNumber: 4, merge: merge(stuck, 13) }
    )
    const items = listNeeds(project(view([first, second])))
    expect(items).toEqual([
      {
        key: `app main-failed o/app ${link}`,
        projectId: 'app',
        kind: 'main-failed',
        sessionId: null,
        title: 'App: o/app cannot merge',
        body: 'The latest run on main failed. It holds back PR #12, PR #13, and no agent in a team can fix it.'
      }
    ])
    // Another failed run is a new occurrence.
    const next = { ...stuck, link: 'https://github.com/o/app/actions/runs/43' }
    const later = listNeeds(project(view([pair({}, { merge: merge(next) })])))
    expect(newNeeds(items, later).map((item) => item.key)).toEqual([
      'app main-failed o/app https://github.com/o/app/actions/runs/43'
    ])
  })

  it('lists checks that keep failing after three hand-offs', () => {
    const message = 'Checks failed on PR #12 again, after 3 hand-offs to fix them.'
    expect(
      listNeeds(project(view([pair({}, { attention: { kind: 'checks-limit', message } })])))
    ).toEqual([
      {
        key: 'app pair-1 checks-limit',
        projectId: 'app',
        kind: 'checks-limit',
        sessionId: 'w1',
        title: '#3 Mirror figure: checks keep failing',
        body: message
      }
    ])
  })
})

describe('listNeeds: a pair that is ready to merge (#89)', () => {
  const ready: AgentState = { kind: 'ready-to-merge' }
  const merge: MergeView = {
    pullRequest: {
      number: 12,
      url: 'https://github.com/o/app/pull/12',
      checks: 'passed',
      conflicts: 'none'
    },
    gates: []
  }
  const readyPair = (change: Partial<PairAgentsView> = {}) =>
    pair({ 'worker-1': ready, 'reviewer-1': ready }, { merge, ...change }, 'ready to merge')

  it('lists a pair that waits for your click on Merge once, on its worker', () => {
    expect(listNeeds(project(view([readyPair()])))).toEqual([
      {
        key: 'app pair-1 ready-to-merge',
        projectId: 'app',
        kind: 'ready-to-merge',
        sessionId: 'w1',
        title: '#3 Mirror figure: ready to merge',
        body: 'PR #12 is approved and every merge gate is open. Press Merge to merge it.'
      }
    ])
  })

  it('lists nothing while the app merges it, or once it is merged', () => {
    const merging: AgentState = { kind: 'merging' }
    expect(
      listNeeds(
        project(view([pair({ 'worker-1': merging, 'reviewer-1': merging }, { merge }, 'merging')]))
      )
    ).toEqual([])
    expect(listNeeds(project(view([readyPair({ status: 'merged' })])))).toEqual([])
  })

  it('lists a worker alone that is ready to merge, without saying it is approved (#198)', () => {
    const alone = pair({ 'worker-1': ready }, { merge }, 'ready to merge')
    alone.agents = alone.agents.slice(0, 1)
    alone.approver = 'you'
    alone.description = {
      ...alone.description,
      round: null,
      agents: alone.description.agents.slice(0, 1)
    }
    expect(listNeeds(project(view([alone])))).toEqual([
      {
        key: 'app pair-1 ready-to-merge',
        projectId: 'app',
        kind: 'ready-to-merge',
        sessionId: 'w1',
        title: '#3 Mirror figure: ready to merge',
        body: 'Nobody reviews PR #12, and every merge gate is open. Press Merge to merge it.'
      }
    ])
  })

  it('lists it again as a new occurrence when it is ready again after a new push', () => {
    const first = listNeeds(project(view([readyPair()])))
    const pushed = listNeeds(project(view([pair({}, { merge }, 'in review')])))
    expect(pushed).toEqual([])
    const again = listNeeds(project(view([readyPair()])))
    expect(newNeeds(pushed, again)).toEqual(first)
  })
})
