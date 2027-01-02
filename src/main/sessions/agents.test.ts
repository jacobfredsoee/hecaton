import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { agentLine, type AgentsView } from '../../shared/agents'
import { agentEvent } from '../../../test/helpers/events'
import { tempFolder } from '../../../test/helpers/git'
import type { Effort } from '../../shared/effort'
import { roleFile } from '../../../test/helpers/roles'
import { parseProjectRoleFile } from '../roles/format'
import type { LoadedRole } from '../roles/loader'
import { variantRole } from '../roles/project-roles'
import { skillsParagraph, wikiParagraph } from '../roles/render'
import { RoleAgentStore } from './role-agents'
import { describe, expect, it, vi } from 'vitest'
import { fakePtySpawner } from '../../../test/helpers/fake-pty'
import { FakeSessionRunner } from '../../../test/helpers/fake-runner'
import { folderReadRule } from '../events/command'
import { UNLISTED_GRACE_MS } from '../pairs/describe'
import {
  AgentService,
  RoleRefusedError,
  agentGroup,
  badgeFor,
  chatNumber,
  inPathOrder,
  whenToRestart,
  type AgentServiceOptions,
  type ModelRestart,
  type PairAgentsSource
} from './agents'
import { sessionEnv } from './runner'
import { explainPrompt } from './explainers'
import { talkPrompt } from './talks'
import { TerminalManager } from './terminals'

/** The app's skills folder, which sessions with a role load (#202). */
const SKILLS_DIR = '/Apps/Hecaton.app/Contents/Resources/app.asar.unpacked/resources/skills'

/** The session of an agent started from the agent bar, in a folder Claude Code trusts. */
async function started(start: Promise<{ sessionId: string | null }>): Promise<string> {
  const { sessionId } = await start
  if (!sessionId) throw new Error('It did not start.')
  return sessionId
}

describe('badgeFor', () => {
  it.each([
    [{ status: 'busy', state: 'working', waitingFor: null }, 'working'],
    [{ status: 'idle', state: 'done', waitingFor: null }, 'idle'],
    [{ status: 'waiting', state: 'blocked', waitingFor: 'permission prompt' }, 'permission prompt'],
    [{ status: 'waiting', state: 'blocked', waitingFor: 'input' }, 'waiting: input'],
    [{ status: null, state: 'done', waitingFor: null }, 'stopped'],
    // One Claude Code could not start, listed with no status (#574).
    [{ status: null, state: 'failed', waitingFor: null }, 'failed'],
    [{ status: 'hibernating', state: 'deep', waitingFor: null }, 'hibernating: deep'],
    [{ status: 'odd', state: null, waitingFor: null }, 'odd']
  ])('shows %j as %j', (session, badge) => {
    expect(badgeFor(session)).toBe(badge)
  })
})

describe('agentGroup (#102)', () => {
  it.each([
    ['busy', 'top'],
    ['idle', 'top'],
    ['waiting', 'top'],
    [null, 'done']
  ] as const)('lists a chat or role agent whose session is %j under %j', (status, group) => {
    expect(agentGroup({ status })).toBe(group)
  })

  it('lists a stopped one that is being restarted at the top at once', () => {
    expect(agentGroup({ status: null }, { restarting: true })).toBe('top')
    expect(agentGroup({ status: 'idle' }, { restarting: true })).toBe('top')
  })
})

describe('chatNumber', () => {
  it('matches only the chats of exactly this project', () => {
    expect(chatNumber('app', 'hecaton-app-chat-3')).toBe(3)
    expect(chatNumber('app', 'hecaton-app-2-chat-1')).toBeNull()
    expect(chatNumber('app', 'hecaton-app-app-3-worker')).toBeNull()
    expect(chatNumber('probe', 'hecaton-probe-brief')).toBeNull()
    expect(chatNumber('a.b', 'hecaton-axb-chat-1')).toBeNull()
  })
})

/**
 * A service for the projects app and web, whose terminals tell it when they
 * exit. `change` replaces any of its options.
 */
function setup(change: Partial<AgentServiceOptions> = {}) {
  const runner = new FakeSessionRunner()
  const pty = fakePtySpawner()
  const holder: { service?: AgentService } = {}
  const terminals = new TerminalManager(pty.spawn, {
    data: () => {},
    exit: (id) => {
      holder.service?.terminalExited(id)
    }
  })
  const onChange = vi.fn()
  const checkEnvironment = vi.fn(async () => [
    'gh is not signed in. Run gh auth login in a terminal.'
  ])
  const projects: Record<string, { id: string; baseFolder: string }> = {
    app: { id: 'app', baseFolder: '/code/app' },
    web: { id: 'web', baseFolder: '/code/web' }
  }
  const service = new AgentService({
    runner,
    terminals,
    project: (id) => projects[id] ?? null,
    onChange,
    checkEnvironment,
    ...change
  })
  holder.service = service
  return { runner, pty, terminals, service, onChange, checkEnvironment }
}

/** A running team on o/app#3 with no agents, events or merge yet. `change` replaces any of it. */
function pairSource(change: Partial<PairAgentsSource> = {}): PairAgentsSource {
  return {
    pairId: 'pair-1',
    issueKey: 'o/app#3',
    clarify: false,
    repo: 'o/app',
    issueNumber: 3,
    title: 'X',
    branch: 'hecaton/3-x',
    status: 'running',
    agents: [],
    createdAt: 1,
    events: [],
    maxRounds: 3,
    attention: null,
    merge: null,
    autoMerge: false,
    approver: 'team',
    ...change
  }
}

/** A team's worker `worker-1` on session `bbbbbbb1`, building. `change` replaces any of it. */
function pairAgent(
  change: Partial<PairAgentsSource['agents'][number]> = {}
): PairAgentsSource['agents'][number] {
  return {
    id: 'worker-1',
    role: 'worker',
    sessionId: 'bbbbbbb1',
    startedAt: 1,
    step: 'build',
    model: null,
    effort: null,
    ...change
  }
}

describe('AgentService', () => {
  it('starts numbered chats in the base folder with no prompt, and attaches a terminal to each', async () => {
    const { runner, pty, service } = setup()
    await service.selectProject('app')
    await service.newChat('app')
    await service.newChat('app')

    expect(runner.started).toEqual([
      { name: 'hecaton-app-chat-1', cwd: '/code/app' },
      { name: 'hecaton-app-chat-2', cwd: '/code/app' }
    ])
    const view = service.view('app')
    expect(
      view.agents.map(({ label, badge, stopped, what }) => ({
        label,
        badge,
        stopped,
        what
      }))
    ).toEqual([
      // Every chat is a Generalist (#174).
      { label: 'Chat 1', badge: 'idle', stopped: false, what: 'Generalist' },
      { label: 'Chat 2', badge: 'idle', stopped: false, what: 'Generalist' }
    ])
    expect(view.agents.every((agent) => agent.terminalId !== null)).toBe(true)
    expect(pty.started.map((terminal) => terminal.options)).toMatchObject([
      {
        command: 'claude',
        args: ['attach', runner.sessions[0]?.id],
        cwd: '/code/app',
        env: sessionEnv()
      },
      {
        command: 'claude',
        args: ['attach', runner.sessions[1]?.id],
        cwd: '/code/app',
        env: sessionEnv()
      }
    ])
  })

  it('finds chats from an earlier run, and leaves other sessions alone', async () => {
    const { runner, service } = setup()
    runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-4', status: 'busy', state: 'working' })
    runner.add({ id: 'aaaaaaa2', name: 'hecaton-web-chat-1' })
    runner.add({ id: 'aaaaaaa3', name: 'hecaton-probe-brief' })
    service.start()
    await service.selectProject('app')
    await vi.waitFor(() => expect(service.view('app').agents).toHaveLength(1))
    // A Generalist too, though nothing recorded how it was started (#174).
    expect(service.view('app').agents[0]).toMatchObject({
      label: 'Chat 4',
      badge: 'working',
      what: 'Generalist',
      // Generalist's small emblem in front of its name (#200).
      emblem: { id: 'generalist', letter: null, title: 'Generalist' }
    })
    await service.newChat('app')
    expect(runner.started.at(-1)?.name).toBe('hecaton-app-chat-5')
    service.stop()
  })

  it('lists a stopped chat under Done without a terminal, and restarts it at the top', async () => {
    const { runner, pty, service } = setup()
    await service.selectProject('app')
    const { sessionId } = await service.newChat('app')
    await service.stopSession('app', sessionId ?? '')

    expect(service.view('app').agents).toEqual([])
    expect(service.view('app').stoppedAgents).toMatchObject([
      { label: 'Chat 1', badge: 'stopped', terminalId: null, stopped: true }
    ])
    expect(pty.started[0]?.killed).toBe(true)

    // Restart attaches. Claude Code still lists it as stopped for a moment,
    // but it is back at the top at once.
    await service.resumeSession('app', sessionId ?? '')
    expect(pty.started).toHaveLength(2)
    expect(runner.sessions[0]?.status).toBeNull()
    expect(service.view('app').stoppedAgents).toEqual([])
    expect(service.view('app').agents).toMatchObject([
      { label: 'Chat 1', badge: 'starting', stopped: false }
    ])
    expect(service.view('app').agents[0]?.terminalId).not.toBeNull()

    runner.update(sessionId ?? '', { status: 'idle', state: 'done' })
    await service.refresh()
    expect(service.view('app').agents).toMatchObject([{ label: 'Chat 1', badge: 'idle' }])

    // Stopped again right after: under Done at once, and its terminal is let go.
    await service.stopSession('app', sessionId ?? '')
    expect(service.view('app').agents).toEqual([])
    expect(service.view('app').stoppedAgents).toMatchObject([{ label: 'Chat 1', stopped: true }])
    expect(pty.started[1]?.killed).toBe(true)

    await service.removeSession('app', sessionId ?? '')
    expect(service.view('app').stoppedAgents).toEqual([])
  })

  it('goes back under Done when a restart does not take', async () => {
    const { pty, service } = setup()
    await service.selectProject('app')
    const { sessionId } = await service.newChat('app')
    await service.stopSession('app', sessionId ?? '')
    await service.resumeSession('app', sessionId ?? '')
    expect(service.view('app').agents).toHaveLength(1)

    // The attach ends and the session never runs.
    pty.started[1]?.exit({ exitCode: 1, signal: null })
    expect(service.view('app').agents).toEqual([])
    expect(service.view('app').stoppedAgents).toMatchObject([{ label: 'Chat 1', stopped: true }])
  })

  it("lists a chat Claude Code lists as failed under Done, as failed, with Claude Code's reason (#574)", async () => {
    const { runner, service } = setup()
    runner.add({
      id: 'aaaaaaa1',
      name: 'hecaton-app-chat-1',
      status: null,
      state: 'failed',
      failure: 'source session a07a4f55-3140-47fa-96b9-2e5b6ea797fc not found'
    })
    // Its reason could not be read: still failed, with none.
    runner.add({ id: 'aaaaaaa2', name: 'hecaton-app-chat-2', status: null, state: 'failed' })
    runner.add({ id: 'aaaaaaa3', name: 'hecaton-app-chat-3', status: null, state: 'done' })
    await service.selectProject('app')
    await service.refresh()

    const view = service.view('app')
    expect(view.agents).toEqual([])
    expect(
      view.stoppedAgents.map(({ label, badge, stopped, failed }) => ({
        label,
        badge,
        stopped,
        failed
      }))
    ).toEqual([
      {
        label: 'Chat 1',
        badge: 'failed',
        stopped: true,
        failed: { reason: 'source session a07a4f55-3140-47fa-96b9-2e5b6ea797fc not found' }
      },
      { label: 'Chat 2', badge: 'failed', stopped: true, failed: { reason: null } },
      // A stopped one has no failure.
      { label: 'Chat 3', badge: 'stopped', stopped: true, failed: undefined }
    ])
    expect(view.done.map((entry) => entry.kind === 'agent' && entry.sessionId).sort()).toEqual([
      'aaaaaaa1',
      'aaaaaaa2',
      'aaaaaaa3'
    ])

    // Remove takes it off the list.
    await service.removeSession('app', 'aaaaaaa1')
    expect(service.view('app').stoppedAgents.map((agent) => agent.label)).toEqual([
      'Chat 2',
      'Chat 3'
    ])
  })

  it('lists stopped chats from an earlier run under Done, and a gone one nowhere', async () => {
    const { runner, service } = setup()
    runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-1', status: null })
    runner.add({ id: 'aaaaaaa2', name: 'hecaton-app-chat-2', status: 'busy', state: 'working' })
    await service.selectProject('app')
    await service.refresh()
    expect(service.view('app').agents.map((agent) => agent.label)).toEqual(['Chat 2'])
    expect(service.view('app').stoppedAgents.map((agent) => agent.label)).toEqual(['Chat 1'])

    // Removed outside the app.
    await runner.remove('aaaaaaa1')
    await service.refresh()
    expect(service.view('app').stoppedAgents).toEqual([])
  })

  it('lets go of the terminals of a project that is no longer selected', async () => {
    const { pty, service } = setup()
    await service.selectProject('app')
    await service.newChat('app')
    await service.selectProject('web')
    expect(pty.started[0]?.killed).toBe(true)
    expect(service.view('app').agents[0]?.terminalId).toBeNull()
  })

  it('opens an interactive claude to trust the folder, and starts the chat when it ends', async () => {
    const { runner, pty, service } = setup()
    runner.untrusted.add('/code/app')
    await service.selectProject('app')

    const result = await service.newChat('app')
    expect(result.sessionId).toBeNull()
    expect(result.trustTerminalId).not.toBeNull()
    expect(service.view('app').trust).toEqual({
      folder: '/code/app',
      terminalId: result.trustTerminalId,
      talk: null,
      role: null
    })
    expect(pty.started[0]?.options).toMatchObject({
      command: 'claude',
      args: [],
      cwd: '/code/app',
      env: sessionEnv()
    })

    // You accept the trust prompt and the interactive claude ends.
    runner.untrusted.delete('/code/app')
    pty.started[0]?.exit({ exitCode: 0, signal: null })
    await vi.waitFor(() => expect(service.view('app').agents).toHaveLength(1))
    expect(service.view('app').trust).toBeNull()
  })

  it('says so and opens no new prompt when the trust prompt ends without trusting', async () => {
    const { runner, pty, service } = setup()
    runner.untrusted.add('/code/app')
    await service.selectProject('app')
    await service.newChat('app')

    // No is the default answer: the interactive claude ends, still untrusted.
    pty.started[0]?.exit({ exitCode: 1, signal: null })
    await vi.waitFor(() =>
      expect(service.view('app').error).toBe(
        'Claude Code still does not trust /code/app. Choose Generalist in the agent bar, to be asked again.'
      )
    )
    expect(service.view('app').trust).toBeNull()
    expect(pty.started).toHaveLength(1)
    expect(runner.sessions).toEqual([])
  })

  it('starts the chat from an open trust prompt, and closes that terminal', async () => {
    const { runner, pty, service } = setup()
    runner.untrusted.add('/code/app')
    await service.selectProject('app')
    await service.newChat('app')

    // Start chat before trusting: the prompt stays, nothing new opens.
    expect(await service.newChat('app')).toEqual({
      sessionId: null,
      trustTerminalId: service.view('app').trust?.terminalId
    })
    expect(service.view('app').error).toContain('Choose Yes in the terminal')
    expect(pty.started).toHaveLength(1)

    // You choose Yes; the real claude goes on running. Start chat again.
    runner.untrusted.delete('/code/app')
    const result = await service.newChat('app')
    expect(result.sessionId).not.toBeNull()
    expect(pty.started[0]?.killed).toBe(true)
    expect(service.view('app').trust).toBeNull()
    expect(service.view('app').error).toBeNull()
    expect(service.view('app').agents).toHaveLength(1)
  })

  it("fails a team's start for another reason as it is, with no trust prompt (#618)", async () => {
    const { pty, service } = setup()
    await service.selectProject('app')
    const retry = vi.fn()
    const waiting = {
      what: 'team',
      view: { talk: null, role: null, team: 'o/app#3' },
      askAgain: 'Press Start on the issue',
      retry
    }
    await expect(
      service.startTeamAgent('app', waiting, true, async () => {
        throw new Error('Not logged in. Run claude login.')
      })
    ).rejects.toThrow('Not logged in. Run claude login.')
    expect(pty.started).toEqual([])
    expect(service.view('app').trust).toBeNull()
    // The team's record says why, not the agents pane.
    expect(service.view('app').error).toBeNull()
    expect(retry).not.toHaveBeenCalled()
  })

  it('opens one attach terminal per session even when syncs overlap', async () => {
    const { runner, pty, service } = setup()
    runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-1', status: 'busy', state: 'working' })
    service.start()
    await Promise.all([service.selectProject('app'), service.newChat('app')])
    await vi.waitFor(() => expect(service.view('app').agents).toHaveLength(2))
    const attaches = pty.started.filter((terminal) => terminal.options.args[0] === 'attach')
    expect(attaches.map((terminal) => terminal.options.args[1]).sort()).toEqual(
      [...new Set(attaches.map((terminal) => terminal.options.args[1]))].sort()
    )
    expect(attaches).toHaveLength(2)
    service.stop()
  })

  it('checks the environment once per project and reports what is missing', async () => {
    const { service, checkEnvironment } = setup()
    expect(service.view('app').problems).toBeNull()
    await service.selectProject('app')
    await service.selectProject('web')
    await service.selectProject('app')
    expect(checkEnvironment).toHaveBeenCalledTimes(2)
    expect(service.view('app').problems).toEqual([
      'gh is not signed in. Run gh auth login in a terminal.'
    ])
  })

  it('refuses to stop or remove a session that is not one of its chats', async () => {
    const { runner, service } = setup()
    runner.add({ id: 'aaaaaaa3', name: 'hecaton-probe-brief' })
    await service.selectProject('app')
    await expect(service.stopSession('app', 'aaaaaaa3')).rejects.toThrow('No chat aaaaaaa3')
    await expect(service.removeSession('app', 'aaaaaaa3')).rejects.toThrow('No chat')
    expect(runner.sessions).toHaveLength(1)
  })

  it('shows a pair agent whose session is not listed as working for a grace, then as gone', async () => {
    vi.useFakeTimers()
    try {
      const startedAt = Date.now()
      const { service, onChange } = setup({
        pairAgents: () => [
          pairSource({
            agents: [pairAgent({ startedAt })],
            createdAt: startedAt
          })
        ]
      })
      await service.selectProject('app')
      // Until the session list has loaded, a missing session is not known to be gone.
      await vi.advanceTimersByTimeAsync(UNLISTED_GRACE_MS + 100)
      expect(service.view('app').pairs[0]?.agents[0]?.badge).toBe('working')
      // Its role says what it is, in front of its model line (#174, #532).
      expect(service.view('app').pairs[0]?.agents[0]?.what).toBe('Worker')
      await service.refresh()
      expect(service.view('app').pairs[0]?.agents[0]?.badge).toBe('session gone')
      expect(onChange.mock.lastCall?.[0].pairs[0].agents[0].badge).toBe('session gone')
      service.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('words the badges and the strip from the gates once the pair is approved (#89)', async () => {
    const { runner, service } = setup({ pairAgents: () => [source] })
    runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-app-3-worker-1' })
    runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-app-3-reviewer-1' })
    const line = (agent: string, type: string, fields: Record<string, unknown>, second: number) =>
      agentEvent(new Date(Date.UTC(2026, 11, 12, 10, 0, second)).toISOString(), agent, type, fields)
    const gate = (name: 'approved' | 'checks', open: boolean) => ({
      name,
      label: name === 'approved' ? 'Approved' : 'Checks',
      open,
      reason: '',
      ...(open ? {} : { waitingFor: ['checks'] })
    })
    const source = pairSource({
      agents: [
        pairAgent(),
        pairAgent({ id: 'reviewer-1', role: 'reviewer', sessionId: 'bbbbbbb2', step: 'review' })
      ],
      events: [
        line('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }, 1),
        line('worker-1', 'waiting', {}, 2),
        line('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }, 3),
        line('reviewer-1', 'waiting', {}, 4)
      ],
      merge: { pullRequest: null, gates: [gate('approved', true), gate('checks', false)] }
    })
    await service.selectProject('app')
    await service.refresh()
    const shown = () => {
      const pair = service.view('app').pairs[0]
      return [pair?.description.label, ...(pair?.agents.map((agent) => agent.badge) ?? [])]
    }
    expect(shown()).toEqual(Array(3).fill('approved, waiting for checks'))

    source.merge = { pullRequest: null, gates: [gate('approved', true), gate('checks', true)] }
    expect(shown()).toEqual(Array(3).fill('ready to merge'))
    source.autoMerge = true
    expect(shown()).toEqual(Array(3).fill('merging'))
    // A team you approve is never merged by itself (#197): it waits for your click.
    source.approver = 'you'
    expect(shown()).toEqual(Array(3).fill('ready to merge'))
    expect(service.view('app').pairs[0]?.approver).toBe('you')
    source.approver = 'team'
    source.status = 'merged'
    expect(shown()).toEqual(Array(3).fill('merged'))
    // A stopped pair is not on its way to a merge: as before.
    source.status = 'stopped'
    expect(shown()).toEqual(['approved', 'waiting for reviewer', 'waiting for worker'])
    service.stop()
  })

  it('sends a stuck gate only while the team runs (#381)', async () => {
    const stuck = {
      gate: 'checks' as const,
      label: 'Checks',
      reason: 'A check failed.',
      since: 1000
    }
    const source = pairSource({
      merge: { pullRequest: null, gates: [], hold: undefined, stuck }
    })
    const { service } = setup({ pairAgents: () => [source] })
    await service.selectProject('app')
    await service.refresh()
    const merge = () => service.view('app').pairs[0]?.merge
    expect(merge()?.stuck).toEqual(stuck)
    for (const status of ['stopped', 'merged', 'done'] as const) {
      source.status = status
      expect(merge()).toBeDefined()
      expect(merge()?.stuck).toBeUndefined()
    }
    service.stop()
  })

  it("gives a pair's worker and reviewer their roles' emblems, running and done (#200)", async () => {
    const yours: { roles: LoadedRole[] } = { roles: [] }
    const { runner, service } = setup({
      pairAgents: () => [source],
      roleAgents: { store: new RoleAgentStore('/nowhere'), roles: () => yours, briefFile: () => '' }
    })
    runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-worker-1' })
    runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-3-reviewer-1' })
    const agent = (id: string, sessionId: string) =>
      pairAgent({
        id,
        role: id.split('-')[0] ?? '',
        sessionId,
        step: id.startsWith('reviewer') ? 'review' : 'build'
      })
    const source = pairSource({
      agents: [agent('worker-1', 'bbbbbbb1'), agent('reviewer-1', 'bbbbbbb2')]
    })
    await service.selectProject('app')
    await service.refresh()
    const emblems = () => service.view('app').pairs[0]?.agents.map((shown) => shown.emblem)
    expect(emblems()).toEqual([
      { id: 'worker', letter: null, title: 'Worker' },
      { id: 'reviewer', letter: null, title: 'Reviewer' }
    ])
    // Under Done, the same.
    source.status = 'done'
    expect(service.view('app').done).toEqual([{ kind: 'pair', pairId: 'pair-1' }])
    expect(emblems()).toEqual([
      { id: 'worker', letter: null, title: 'Worker' },
      { id: 'reviewer', letter: null, title: 'Reviewer' }
    ])
    // A role of yours in a pair, if one ever is (#222), has the shared emblem.
    const reviewer = roleFile(
      '---\nname: reviewer\ntitle: Reviewer\ndescription: Reviews.\nbelongs-to: project\nstarted-by: you\nedits-files: false\napproval-counts: false\n---\n\nReview.\n',
      'reviewer.md'
    )
    yours.roles = [{ ...reviewer, source: 'yours', file: 'reviewer.md' }]
    expect(emblems()?.[1]).toEqual({ id: 'yours', letter: 'R', title: 'Reviewer' })
    // A project role with a drawing in a team, picked by its lead (#222), has its drawing (#534).
    const drawing = { viewBox: '0 0 48 48', charge: [{ d: 'M4 4h9v9z', fill: 'cream' as const }] }
    yours.roles = [
      {
        ...reviewer,
        source: 'project',
        file: '.hecaton/roles/reviewer.md',
        icon: { ok: true, drawing }
      }
    ]
    expect(emblems()?.[1]).toEqual({ id: 'yours', letter: null, title: 'Reviewer', drawing })
    service.stop()
  })

  it('shows a project role the taskmaster picked for a step by its title, with the emblem of a role of its own (#222)', async () => {
    const worker = roleFile(
      '---\nname: worker\ntitle: Worker\ndescription: Builds.\nstep: build\nedits-files: true\napproval-counts: false\n---\n\nBuild.\n',
      'worker.md'
    )
    const library: { roles: LoadedRole[] } = {
      roles: [
        { ...worker, source: 'built-in', file: 'worker.md' },
        {
          ...worker,
          name: 'game-dev',
          title: 'Game dev',
          source: 'project',
          file: '.hecaton/roles/game-dev.md',
          repo: 'app'
        }
      ]
    }
    const { runner, service } = setup({
      pairAgents: () => [source],
      roleAgents: {
        store: new RoleAgentStore('/nowhere'),
        roles: () => library,
        briefFile: () => ''
      }
    })
    runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-game-dev' })
    const source = pairSource({
      agents: [
        pairAgent({ id: 'game-dev-1', role: 'game-dev', sessionId: 'bbbbbbb1', step: 'build' })
      ]
    })
    await service.selectProject('app')
    await service.refresh()
    const [shown] = service.view('app').pairs[0]?.agents ?? []
    expect(shown).toMatchObject({
      label: 'Game dev',
      what: 'Game dev',
      emblem: { id: 'yours', letter: 'G', title: 'Game dev' }
    })
    // With a drawing next to its role file, its emblem is that drawing (#534).
    const drawing = { viewBox: '0 0 48 48', charge: [{ d: 'M4 4h9v9z', fill: 'cream' as const }] }
    library.roles = library.roles.map((role) =>
      role.name === 'game-dev' ? { ...role, icon: { ok: true, drawing } } : role
    )
    expect(service.view('app').pairs[0]?.agents[0]?.emblem).toEqual({
      id: 'yours',
      letter: null,
      title: 'Game dev',
      drawing
    })
    service.stop()
  })

  it('offers Restart on the agent of a running team whose session is stopped, and on no other', async () => {
    const { runner, service } = setup({ pairAgents: () => [source] })
    runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-worker-1', status: null, state: 'done' })
    runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-3-reviewer-1' })
    const agent = (id: string, sessionId: string) =>
      pairAgent({
        id,
        role: id.split('-')[0] ?? '',
        sessionId,
        step: id.startsWith('reviewer') ? 'review' : 'build'
      })
    const source = pairSource({
      agents: [agent('worker-1', 'bbbbbbb1'), agent('reviewer-1', 'bbbbbbb2')]
    })
    await service.selectProject('app')
    await service.refresh()
    const restartable = () =>
      service.view('app').pairs[0]?.agents.map(({ agentId, canRestart }) => [agentId, canRestart])
    expect(restartable()).toEqual([
      ['worker-1', true],
      ['reviewer-1', false]
    ])
    // A team that is not running is not restarted from its rows.
    source.status = 'done'
    expect(restartable()).toEqual([
      ['worker-1', false],
      ['reviewer-1', false]
    ])
    service.stop()
  })

  it('names the teams under Done, so that the rest are the running ones, and the failing default branch once', async () => {
    const stuck = {
      gate: 'main-healthy' as const,
      label: 'Main healthy',
      reason: 'The latest run on main failed.',
      since: 0,
      link: 'https://github.com/o/app/actions/runs/42'
    }
    const merge = (number: number): PairAgentsSource['merge'] => ({
      pullRequest: {
        number,
        url: `https://github.com/o/app/pull/${number}`,
        conflicts: 'none'
      },
      gates: [],
      stuck
    })
    const sources = [
      pairSource({ pairId: 'pair-1', issueNumber: 3, merge: merge(12) }),
      pairSource({ pairId: 'pair-2', issueNumber: 4, status: 'merged' }),
      pairSource({ pairId: 'pair-3', issueNumber: 5, status: 'done', merge: merge(14) }),
      pairSource({ pairId: 'pair-4', issueNumber: 6, merge: merge(15) })
    ]
    const { service } = setup({ pairAgents: () => sources })
    await service.selectProject('app')
    await service.refresh()
    const view = service.view('app')
    expect(view.pairs.map((pair) => pair.pairId)).toEqual(['pair-1', 'pair-2', 'pair-3', 'pair-4'])
    expect(view.done).toEqual([{ kind: 'pair', pairId: 'pair-3' }])
    // Only the running teams are held back by the failing branch.
    expect(view.mainFailures).toEqual([
      {
        key: `o/app ${stuck.link}`,
        repo: 'o/app',
        reason: stuck.reason,
        link: stuck.link,
        held: ['PR #12', 'PR #15']
      }
    ])
    service.stop()
  })

  it('lists a team led by a taskmaster with it first, its emblem and its badge, the others in the order of the path (#211)', async () => {
    const { runner, service } = setup({ pairAgents: () => [source] })
    const steps = {
      taskmaster: 'lead',
      planner: 'before',
      worker: 'build',
      reviewer: 'review'
    } as const
    const agent = (id: string, sessionId: string) => {
      const role = (id.split('-')[0] ?? '') as keyof typeof steps
      runner.add({ id: sessionId, name: `hecaton-app-3-${role}` })
      return pairAgent({ id, role, sessionId, step: steps[role] })
    }
    const line = (agentId: string, type: string, fields: Record<string, unknown>, second: number) =>
      agentEvent(
        new Date(Date.UTC(2026, 11, 15, 10, 0, second)).toISOString(),
        agentId,
        type,
        fields
      )
    // In the order they joined the team: the planner a request of the taskmaster brought in.
    const source = pairSource({
      agents: [
        agent('taskmaster-1', 'ccccccc1'),
        agent('worker-1', 'ccccccc2'),
        agent('reviewer-1', 'ccccccc3'),
        agent('planner-1', 'ccccccc4')
      ],
      events: [
        line('taskmaster-1', 'request', { request: 'start-step', step: 'before' }, 1),
        line('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }, 2),
        line('worker-1', 'waiting', {}, 3)
      ]
    })
    await service.selectProject('app')
    await service.refresh()
    const shown = service.view('app').pairs[0]?.agents ?? []
    expect(shown.map((one) => [one.label, one.emblem.id])).toEqual([
      ['Taskmaster', 'taskmaster'],
      ['Planner', 'planner'],
      ['Worker', 'worker'],
      ['Reviewer', 'reviewer']
    ])
    expect(shown.map((one) => one.step)).toEqual(['lead', 'before', 'build', 'review'])
    // The worker waits for the reviewer; the taskmaster waits for nobody.
    expect(shown.map((one) => one.badge)).toEqual(['idle', 'idle', 'waiting for reviewer', 'idle'])
    service.stop()
  })

  it('orders a team by the path, the lead first and an agent with no step last, keeping the order within a step', () => {
    const team = [
      { id: 'reviewer-1', step: 'review' as const },
      { id: 'helper-1', step: null },
      { id: 'worker-1', step: 'build' as const },
      { id: 'librarian-1', step: 'after' as const },
      { id: 'reviewer-2', step: 'review' as const },
      { id: 'taskmaster-1', step: 'lead' as const },
      { id: 'planner-1', step: 'before' as const }
    ]
    expect(inPathOrder(team).map((agent) => agent.id)).toEqual([
      'taskmaster-1',
      'planner-1',
      'worker-1',
      'reviewer-1',
      'reviewer-2',
      'librarian-1',
      'helper-1'
    ])
  })

  it("re-sends the view when a missing session's grace ends", async () => {
    vi.useFakeTimers()
    try {
      const startedAt = Date.now()
      const { service, onChange } = setup({
        pairAgents: () => [
          pairSource({
            agents: [pairAgent({ startedAt })],
            createdAt: startedAt
          })
        ]
      })
      await service.selectProject('app')
      await service.refresh()
      expect(service.view('app').pairs[0]?.agents[0]?.badge).toBe('working')

      // The session list never changes, yet the view is sent again when the grace ends.
      const sent = onChange.mock.calls.length
      await vi.advanceTimersByTimeAsync(UNLISTED_GRACE_MS + 100)
      expect(onChange.mock.calls.length).toBeGreaterThan(sent)
      expect(onChange.mock.lastCall?.[0].pairs[0]).toMatchObject({
        description: { phase: 'session gone' },
        agents: [{ badge: 'session gone', stopped: false, canRestart: true }]
      })
      service.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  describe('typeWhenIdle', () => {
    function typing() {
      return setup({ typing: { gapMs: 1, settleMs: 5, readyMs: 200, lingerMs: 1 } })
    }
    const LINE = 'The reviewer posted a verdict on PR #12. Read it and continue.'

    it('never types into a session that is busy or waiting, or one that is gone', async () => {
      const { runner, pty, service } = typing()
      runner.add({
        id: 'ccccccc1',
        name: 'hecaton-app-app-3-worker',
        status: 'busy',
        state: 'working'
      })
      runner.add({
        id: 'ccccccc2',
        name: 'hecaton-app-app-4-worker',
        status: 'waiting',
        state: 'blocked',
        waitingFor: 'permission prompt'
      })
      runner.add({ id: 'ccccccc3', name: 'hecaton-app-app-5-worker', status: null, state: 'done' })
      expect(await service.typeWhenIdle('ccccccc1', LINE, '/code/app')).toBe('not-idle')
      expect(await service.typeWhenIdle('ccccccc2', LINE, '/code/app')).toBe('not-idle')
      expect(await service.typeWhenIdle('ccccccc3', LINE, '/code/app')).toBe('gone')
      expect(await service.typeWhenIdle('ccccccc9', LINE, '/code/app')).toBe('gone')
      // Nothing was attached, so nothing could resume a stopped session either.
      expect(pty.started).toEqual([])
    })

    it('types the line and then a carriage return into an idle session, through an attach terminal opened for it', async () => {
      const { runner, pty, service } = typing()
      runner.add({
        id: 'ccccccc1',
        name: 'hecaton-app-app-3-worker',
        status: 'idle',
        state: 'done'
      })
      const typed = service.typeWhenIdle('ccccccc1', LINE, '/code/app')
      await vi.waitFor(() => expect(pty.started).toHaveLength(1))
      pty.started[0]?.print('the session screen')
      expect(await typed).toBe('typed')
      expect(pty.started[0]?.options).toMatchObject({
        command: 'claude',
        args: ['attach', 'ccccccc1'],
        cwd: '/code/app'
      })
      expect(pty.started[0]?.written).toEqual([LINE, '\r'])
      expect(pty.started[0]?.killed).toBe(true)
    })

    it('looks again once the terminal is ready, and types nothing if the session moved on', async () => {
      const { runner, pty, service } = typing()
      runner.add({
        id: 'ccccccc1',
        name: 'hecaton-app-app-3-worker',
        status: 'idle',
        state: 'done'
      })
      const typed = service.typeWhenIdle('ccccccc1', LINE, '/code/app')
      await vi.waitFor(() => expect(pty.started).toHaveLength(1))
      runner.update('ccccccc1', {
        status: 'waiting',
        state: 'blocked',
        waitingFor: 'permission prompt'
      })
      pty.started[0]?.print('the session screen')
      expect(await typed).toBe('not-idle')
      expect(pty.started[0]?.written).toEqual([])
      expect(pty.started[0]?.killed).toBe(true)
    })

    it("uses the session's own attach terminal when it has one, and leaves it open", async () => {
      const { runner, pty, service } = typing()
      runner.add({ id: 'ccccccc1', name: 'hecaton-app-chat-1', status: 'idle', state: 'done' })
      await service.selectProject('app')
      await service.refresh()
      expect(pty.started).toHaveLength(1)
      expect(await service.typeWhenIdle('ccccccc1', LINE, '/code/app')).toBe('typed')
      expect(pty.started).toHaveLength(1)
      expect(pty.started[0]?.written).toEqual([LINE, '\r'])
      expect(pty.started[0]?.killed).toBe(false)
    })

    it('lists, attaches and types nothing once stopped, so quitting never waits for a terminal', async () => {
      const { runner, pty, service } = typing()
      runner.add({ id: 'ccccccc1', name: 'hecaton-app-chat-1', status: 'idle', state: 'done' })
      await service.selectProject('app')
      service.stop()
      await service.refresh()
      expect(pty.started).toEqual([])
      expect(await service.typeWhenIdle('ccccccc1', LINE, '/code/app')).toBe('not-idle')
      expect(pty.started).toEqual([])
    })

    it('refuses anything but one line of plain text', async () => {
      const { service } = typing()
      await expect(service.typeWhenIdle('ccccccc1', 'two\nlines', '/code/app')).rejects.toThrow(
        'A hand-off is one line of plain text.'
      )
    })
  })
})

describe('AgentService: agents started with your own roles (#34)', () => {
  const PLANNER = `---
name: planner
title: Planner
description: Turns ideas into issues.
edits-files: false
approval-counts: false
---

You plan for {{project}} in {{baseFolder}}. The repos are {{repos}}.
`

  function roleSetup() {
    const folder = tempFolder('hecaton-role-agents-')
    const planner = roleFile(PLANNER, 'planner.md')
    const store = new RoleAgentStore(join(folder.path, 'agents'))
    const { runner, service } = setup({
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              name: 'App',
              baseFolder: '/code/app',
              repos: [{ owner: 'o', name: 'web', path: '/code/app/web', folder: 'web' }],
              // A role of yours is off until you switch it on (#195).
              settings: { rolesOn: { planner: true } }
            }
          : null,
      roleAgents: {
        store,
        roles: () => ({
          roles: [{ ...planner, source: 'yours', file: 'planner.md' }]
        }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`)
      }
    })
    return { runner, service, store, folder }
  }

  it('starts a role with its brief filled in, names it, and lists it under the role title', async () => {
    const { runner, service, store, folder } = roleSetup()
    try {
      await service.selectProject('app')
      const sessionId = await started(service.newRoleAgent('app', 'planner'))
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-planner-1',
        cwd: '/code/app',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-planner-1.md')
      })
      expect(runner.started.at(-1)?.kickoff).toBeUndefined()
      expect(
        readFileSync(join(folder.path, 'briefs', 'app', 'hecaton-app-planner-1.md'), 'utf8')
      ).toBe('You plan for App in /code/app. The repos are o/web at /code/app/web.\n')
      expect(store.list('app')).toMatchObject([
        { sessionId, role: 'planner', title: 'Planner', n: 1 }
      ])

      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-planner-2')
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual([
        'Planner',
        'Planner 2'
      ])
      // Its role's title and number say what it is, in front of its model line (#532).
      expect(service.view('app').agents.map((agent) => agent.what)).toEqual([
        'Planner',
        'Planner 2'
      ])
      // A role of yours titled Planner has the shared emblem with a P (#200), though
      // the roles round's planner, built in, will have a picture of its own.
      expect(service.view('app').agents.map((agent) => agent.emblem)).toEqual([
        { id: 'yours', letter: 'P', title: 'Planner' },
        { id: 'yours', letter: 'P', title: 'Planner' }
      ])
    } finally {
      folder.cleanup()
    }
  })

  it('stops and removes a role agent like a chat, and forgets it once removed', async () => {
    const { runner, service, store, folder } = roleSetup()
    try {
      await service.selectProject('app')
      const sessionId = await started(service.newRoleAgent('app', 'planner'))
      await service.stopSession('app', sessionId)
      expect(runner.sessions[0]?.status).toBeNull()
      expect(service.view('app').agents).toEqual([])
      expect(service.view('app').stoppedAgents).toMatchObject([
        { sessionId, label: 'Planner', stopped: true }
      ])
      await service.removeSession('app', sessionId)
      expect(service.view('app').stoppedAgents).toEqual([])
      expect(runner.sessions).toEqual([])
      expect(store.list('app')).toEqual([])
    } finally {
      folder.cleanup()
    }
  })

  it("never lists or acts on a session the record does not name, even with a role agent's name", async () => {
    const { runner, service, folder } = roleSetup()
    try {
      runner.add({ id: 'ddddddd1', name: 'hecaton-app-planner-1', status: 'idle' })
      await service.selectProject('app')
      await service.refresh()
      expect(service.view('app').agents).toEqual([])
      await expect(service.stopSession('app', 'ddddddd1')).rejects.toThrow('No chat ddddddd1')
      // Its number is still taken, so a new one does not reuse the name.
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-planner-2')
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: a role started from the agent bar (#201)', () => {
  const ROLES_DIR = join(__dirname, '..', '..', '..', 'resources', 'roles')

  function library(): LoadedRole[] {
    const role = (text: string, file: string, source: 'built-in' | 'yours'): LoadedRole => ({
      ...roleFile(text, file),
      source,
      file
    })
    return [
      role(readFileSync(join(ROLES_DIR, 'worker.md'), 'utf8'), 'worker.md', 'built-in'),
      role(readFileSync(join(ROLES_DIR, 'reviewer.md'), 'utf8'), 'reviewer.md', 'built-in'),
      role(readFileSync(join(ROLES_DIR, 'librarian.md'), 'utf8'), 'librarian.md', 'built-in'),
      role(readFileSync(join(ROLES_DIR, 'planner.md'), 'utf8'), 'planner.md', 'built-in'),
      // Made up: a built-in role at a step that is off by default.
      role(
        '---\nname: scout\ntitle: Scout\ndescription: Looks ahead.\nstep: before\nedits-files: false\napproval-counts: false\n---\nScout {{issue}}.\n',
        'scout.md',
        'built-in'
      ),
      // Made up: a role of yours, with no step.
      role(
        '---\nname: triage\ntitle: Triage\ndescription: Sorts the issues.\nedits-files: false\napproval-counts: false\n---\nYou sort issues for {{project}} in {{baseFolder}}: {{repos}}.\n',
        'triage.md',
        'yours'
      )
    ]
  }

  /** A project role at build, a variant of the shipped worker (#533). */
  function gameDev(): LoadedRole {
    const parsed = parseProjectRoleFile(
      '---\nname: game-dev\ntitle: Game dev\ndescription: Builds gameplay in Godot\nstep: build\nskills: [game-dev]\nmodel: sonnet\n---\n',
      '.hecaton/roles/game-dev.md in web'
    )
    const worker = library().find((role) => role.name === 'worker')
    if (!parsed.ok || !worker) throw new Error('expected a project role and the worker')
    return variantRole(parsed.role, worker, { folder: 'web', file: '.hecaton/roles/game-dev.md' })
  }

  /** The agent service, with project `app` and its project roles, if any (#533). */
  function barSetup(
    fileExists?: (path: string) => Promise<boolean>,
    projectRoles: readonly LoadedRole[] = []
  ) {
    const folder = tempFolder('hecaton-bar-roles-')
    const store = new RoleAgentStore(join(folder.path, 'agents'))
    const project = {
      id: 'app',
      name: 'App',
      baseFolder: '/code/app',
      repos: [{ owner: 'o', name: 'web', path: '/code/app/web', folder: 'web' }],
      settings: { rolesOn: {} as Record<string, boolean> } as {
        rolesOn: Record<string, boolean>
        wikiFolder?: string
      }
    }
    const { runner, pty, service } = setup({
      project: (id) => (id === 'app' ? project : null),
      roleAgents: {
        store,
        roles: (projectId) => ({
          roles: [...library(), ...(projectId === 'app' ? projectRoles : [])]
        }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`),
        skillsDir: SKILLS_DIR
      },
      ...(fileExists ? { fileExists } : {})
    })
    const brief = (name: string) =>
      readFileSync(join(folder.path, 'briefs', 'app', `${name}.md`), 'utf8')
    return { runner, pty, folder, store, service, project, brief }
  }

  it('names and numbers it per role, lists it as the role, and records it', async () => {
    const { runner, folder, store, service } = barSetup()
    try {
      await service.selectProject('app')
      const first = await started(service.newRoleAgent('app', 'worker'))
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-worker-1',
        cwd: '/code/app',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-worker-1.md'),
        skillsDir: SKILLS_DIR
      })
      // No issue: no first prompt, and no report command allowed.
      expect(runner.started.at(-1)?.kickoff).toBeUndefined()
      expect(runner.started.at(-1)?.allowedTools).toBeUndefined()

      const second = await started(service.newRoleAgent('app', 'worker'))
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-worker-2')
      // The number counts per role.
      await service.newRoleAgent('app', 'reviewer')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-reviewer-1')

      expect(store.list('app')).toMatchObject([
        { sessionId: first, name: 'hecaton-app-worker-1', role: 'worker', title: 'Worker', n: 1 },
        { sessionId: second, name: 'hecaton-app-worker-2', role: 'worker', title: 'Worker', n: 2 },
        { name: 'hecaton-app-reviewer-1', role: 'reviewer', title: 'Reviewer', n: 1 }
      ])
      expect(
        service.view('app').agents.map(({ label, what, emblem }) => ({
          label,
          what,
          emblem
        }))
      ).toEqual([
        {
          label: 'Reviewer',
          what: 'Reviewer',
          emblem: { id: 'reviewer', letter: null, title: 'Reviewer' }
        },
        {
          label: 'Worker',
          what: 'Worker',
          emblem: { id: 'worker', letter: null, title: 'Worker' }
        },
        {
          label: 'Worker 2',
          what: 'Worker 2',
          emblem: { id: 'worker', letter: null, title: 'Worker' }
        }
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('never uses a number again while an agent with it is listed', async () => {
    const { runner, folder, service } = barSetup()
    try {
      await service.selectProject('app')
      const first = await started(service.newRoleAgent('app', 'worker'))
      await service.newRoleAgent('app', 'worker')
      // Stopped, the first is listed under Done, and keeps its number.
      await service.stopSession('app', first)
      await service.newRoleAgent('app', 'worker')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-worker-3')
      expect(service.view('app').stoppedAgents.map((agent) => agent.label)).toEqual(['Worker'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('gives a role with a step the brief the app builds, and one with none its own', async () => {
    const { folder, service, project, brief } = barSetup()
    try {
      await service.newRoleAgent('app', 'worker')
      expect(brief('hecaton-app-worker-1')).toContain('# You are the Worker')
      expect(brief('hecaton-app-worker-1')).toContain('with no issue')
      expect(brief('hecaton-app-worker-1')).toContain('You may change files in the project')
      expect(brief('hecaton-app-worker-1')).not.toContain('{{')
      await service.newRoleAgent('app', 'reviewer')
      expect(brief('hecaton-app-reviewer-1')).toContain('You may not change files.')

      project.settings.rolesOn.triage = true
      await service.newRoleAgent('app', 'triage')
      expect(brief('hecaton-app-triage-1')).toBe(
        'You sort issues for App in /code/app: o/web at /code/app/web.\n'
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("starts a project role of the project on the brief built for its step, with the worker's skills and its own (#533)", async () => {
    const { runner, folder, service, project, brief } = barSetup(undefined, [gameDev()])
    try {
      await service.selectProject('app')
      // On once it is in a repo of the project.
      await service.newRoleAgent('app', 'game-dev')
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-1',
        cwd: '/code/app',
        skillsDir: SKILLS_DIR,
        // Its role file's model, with nothing chosen under its icon.
        model: 'sonnet'
      })
      expect(runner.started.at(-1)?.kickoff).toBeUndefined()
      const text = brief('hecaton-app-game-dev-1')
      expect(text).toContain('# You are the Game dev')
      expect(text).toContain('Your role is the Game dev: Builds gameplay in Godot')
      expect(text).toContain('with no issue')
      // It changes files as the worker does.
      expect(text).toContain('You may change files in the project')
      expect(text).not.toContain('{{')
      expect(text.endsWith(`\n\n${skillsParagraph(['hecaton:implementing', 'game-dev'])}\n`)).toBe(
        true
      )
      // The letter of its title, as your own roles have.
      expect(service.view('app').agents.map(({ label, emblem }) => ({ label, emblem }))).toEqual([
        { label: 'Game dev', emblem: { id: 'yours', letter: 'G', title: 'Game dev' } }
      ])

      // The Model and Effort chosen under its icon.
      await service.newRoleAgent('app', 'game-dev', { model: 'opus', effort: 'high' })
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-2',
        model: 'opus',
        effort: 'high'
      })

      project.settings.rolesOn['game-dev'] = false
      await expect(service.newRoleAgent('app', 'game-dev')).rejects.toThrow(
        'The Game dev is switched off in this project.'
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("gives a project role from a repo below the base folder that repo's own skills, at its start and on a restart, and the worker none (#538)", async () => {
    // Web has a skills folder of its own; api has none.
    const { runner, folder, service, project } = barSetup(
      async (path) => path === join('/code/app/web/.claude/skills'),
      [gameDev()]
    )
    try {
      await service.selectProject('app')
      // A project of two repos: the game dev comes from web.
      project.repos.push({ owner: 'o', name: 'api', path: '/code/app/api', folder: 'api' })
      const sessionId = await started(service.newRoleAgent('app', 'game-dev'))
      const plugin = join(folder.path, 'briefs', 'app', 'hecaton-app-game-dev-1.skills')
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-1',
        cwd: '/code/app',
        skillsDir: SKILLS_DIR,
        repoSkillsDir: plugin
      })
      // Web's skills folder, from the project's repos, never from the role file.
      expect(readlinkSync(join(plugin, 'skills'))).toBe(
        // A junction on Windows, which holds the full path with its drive.
        resolve('/code/app/web/.claude/skills')
      )
      // The built-in worker has no repo of its own.
      await service.newRoleAgent('app', 'worker')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-worker-1')
      expect(runner.started.at(-1)).not.toHaveProperty('repoSkillsDir')

      // A restart on another model is a new start, and --resume keeps no plugin: given again.
      await service.changeModel('app', sessionId, { model: 'haiku', effort: null })
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-1',
        resume: `${sessionId}-uuid`,
        skillsDir: SKILLS_DIR,
        repoSkillsDir: plugin
      })
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a project role as before where its repo is the base folder, or has no skills folder (#538)', async () => {
    let skillsThere = true
    const { runner, folder, service, project } = barSetup(async () => skillsThere, [gameDev()])
    try {
      await service.selectProject('app')
      // Claude Code finds the skills of the folder it starts in itself.
      project.baseFolder = '/code/app/web'
      await service.newRoleAgent('app', 'game-dev')
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-1',
        cwd: '/code/app/web',
        skillsDir: SKILLS_DIR
      })
      expect(runner.started.at(-1)).not.toHaveProperty('repoSkillsDir')

      project.baseFolder = '/code/app'
      skillsThere = false
      await service.newRoleAgent('app', 'game-dev')
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-game-dev-2',
        cwd: '/code/app'
      })
      expect(runner.started.at(-1)).not.toHaveProperty('repoSkillsDir')
      expect(existsSync(join(folder.path, 'briefs', 'app', 'hecaton-app-game-dev-2.skills'))).toBe(
        false
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("gives an agent of a project role with a drawing its role's drawing, on its small tile (#534)", async () => {
    const drawing = {
      viewBox: '0 0 48 48',
      charge: [{ d: 'M4 4h40v40h-40z', fill: 'gold' as const }]
    }
    const { folder, service } = barSetup(undefined, [{ ...gameDev(), icon: { ok: true, drawing } }])
    try {
      await service.selectProject('app')
      await service.newRoleAgent('app', 'game-dev')
      expect(service.view('app').agents.map(({ emblem }) => emblem)).toEqual([
        { id: 'yours', letter: null, title: 'Game dev', drawing }
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts the librarian read-only, with the wiki skill, while the project has it on (#214)', async () => {
    const { folder, service, project, brief } = barSetup()
    try {
      project.settings.rolesOn.librarian = false
      await expect(service.newRoleAgent('app', 'librarian')).rejects.toThrow(RoleRefusedError)
      project.settings.rolesOn.librarian = true
      await service.newRoleAgent('app', 'librarian')
      const text = brief('hecaton-app-librarian-1')
      expect(text).toContain('# You are the Librarian')
      expect(text).toContain(
        'Your role is the Librarian: Keeps the wiki. Files what the issue taught.'
      )
      expect(text).toContain(
        '## Changing files\n\nYou are here to answer questions. Change no files, and do not commit or push.'
      )
      expect(text).not.toContain('You may change files')
      expect(text.endsWith(`\n\n${skillsParagraph(['hecaton:wiki'])}\n`)).toBe(true)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts the planner with no issue, changing no files and with its skills, while the project has it on (#205, #535)', async () => {
    const { runner, folder, service, project, brief } = barSetup()
    try {
      project.settings.rolesOn.planner = false
      await expect(service.newRoleAgent('app', 'planner')).rejects.toThrow(
        'The Planner is switched off in this project.'
      )
      project.settings.rolesOn.planner = true
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-planner-1',
        cwd: '/code/app',
        skillsDir: SKILLS_DIR
      })
      expect(runner.started.at(-1)?.kickoff).toBeUndefined()
      const text = brief('hecaton-app-planner-1')
      expect(text).toContain('# You are the Planner')
      expect(text).toContain(
        'Your role is the Planner: Asks you until an issue is clear, or turns an idea or a role you describe into issues'
      )
      expect(text).toContain('You may not change files.')
      // The brief for an issue is not used here: it has no issue to name.
      expect(text).not.toContain('# You are the planner')
      expect(
        text.endsWith(
          `\n\n${skillsParagraph(['hecaton:interviewing', 'hecaton:writing-issues', 'hecaton:making-roles'])}\n`
        )
      ).toBe(true)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("points the brief at each repo's wiki index in the repo's own folder, when it is there (#214)", async () => {
    const asked: string[] = []
    let there = new Set<string>()
    const { folder, service, project, brief } = barSetup(async (path) => {
      asked.push(path)
      return there.has(path)
    })
    try {
      project.repos.push({ owner: 'o', name: 'api', path: '/code/app/api', folder: 'api' })
      await service.newRoleAgent('app', 'worker')
      expect(asked).toEqual([
        join('/code/app/web/docs/wiki/index.md'),
        join('/code/app/api/docs/wiki/index.md')
      ])
      expect(brief('hecaton-app-worker-1')).not.toContain('## Wiki')

      there = new Set([join('/code/app/api/docs/wiki/index.md')])
      await service.newRoleAgent('app', 'worker')
      expect(brief('hecaton-app-worker-2')).toContain(
        `\n\n${wikiParagraph([{ repo: 'o/api', path: join('/code/app/api/docs/wiki/index.md') }])}\n\n## Skills\n`
      )

      // The folder of the project's settings, and for a role of yours too.
      project.settings.wikiFolder = 'kb'
      project.settings.rolesOn.triage = true
      there = new Set([join('/code/app/web/kb/index.md')])
      await service.newRoleAgent('app', 'triage')
      expect(brief('hecaton-app-triage-1')).toBe(
        `You sort issues for App in /code/app: o/web at /code/app/web; o/api at /code/app/api.\n\n${wikiParagraph([{ repo: 'o/web', path: join('/code/app/web/kb/index.md') }])}\n`
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("names the role's skills in this project in its brief: its own, then the project's more (#196)", async () => {
    const { folder, service, project, brief } = barSetup()
    try {
      Object.assign(project.settings, {
        roleSkills: { worker: ['ui-components-preference'], triage: ['grill-me'] }
      })
      await service.newRoleAgent('app', 'worker')
      expect(
        brief('hecaton-app-worker-1').endsWith(
          `\n\n${skillsParagraph(['hecaton:implementing', 'ui-components-preference'])}\n`
        )
      ).toBe(true)
      // A role with no step: its own brief, with the project's skills for it.
      project.settings.rolesOn.triage = true
      await service.newRoleAgent('app', 'triage')
      expect(brief('hecaton-app-triage-1')).toBe(
        `You sort issues for App in /code/app: o/web at /code/app/web.\n\n${skillsParagraph(['grill-me'])}\n`
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts on the model and effort chosen under its icon, else the project setting, else the role file', async () => {
    const { runner, folder, store, service, project } = barSetup()
    try {
      Object.assign(project.settings, {
        roleModels: { reviewer: 'haiku' },
        roleEfforts: { reviewer: 'low' }
      })
      await service.newRoleAgent('app', 'reviewer')
      expect(runner.started.at(-1)).toMatchObject({ model: 'haiku', effort: 'low' })
      await service.newRoleAgent('app', 'reviewer', { model: 'opus', effort: 'max' })
      expect(runner.started.at(-1)).toMatchObject({ model: 'opus', effort: 'max' })
      // Nothing chosen, nothing set: your Claude Code default.
      await service.newRoleAgent('app', 'worker')
      expect(runner.started.at(-1)).not.toHaveProperty('model')
      expect(runner.started.at(-1)).not.toHaveProperty('effort')
      expect(store.list('app').map(({ model, effort }) => ({ model, effort }))).toEqual([
        { model: 'haiku', effort: 'low' },
        { model: 'opus', effort: 'max' },
        { model: null, effort: null }
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('refuses a role that is off in the project, or not in the library, with the reason', async () => {
    const { runner, folder, service, project } = barSetup()
    try {
      // A role of yours is off until it is switched on, and a built-in role is
      // on until it is switched off (#326).
      await expect(service.newRoleAgent('app', 'triage')).rejects.toThrow(
        new RoleRefusedError('The Triage is switched off in this project.')
      )
      project.settings.rolesOn.scout = false
      await expect(service.newRoleAgent('app', 'scout')).rejects.toThrow(
        'The Scout is switched off in this project.'
      )
      project.settings.rolesOn.triage = true
      project.settings.rolesOn.scout = true
      await service.newRoleAgent('app', 'triage')
      await service.newRoleAgent('app', 'scout')
      project.settings.rolesOn.triage = false
      await expect(service.newRoleAgent('app', 'triage')).rejects.toThrow(
        'The Triage is switched off in this project.'
      )
      await expect(service.newRoleAgent('app', 'ghost')).rejects.toThrow(
        'There is no role "ghost" in the library.'
      )
      expect(runner.started.map((start) => start.name)).toEqual([
        'hecaton-app-triage-1',
        'hecaton-app-scout-1'
      ])
      // Switched off, its running agent stays listed.
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual(['Scout', 'Triage'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('asks to trust the folder as for a chat, and starts the agent on its choice when that ends', async () => {
    const { runner, pty, folder, service } = barSetup()
    try {
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      const result = await service.newRoleAgent('app', 'reviewer', { effort: 'high' })
      expect(result.sessionId).toBeNull()
      expect(service.view('app').trust).toEqual({
        folder: '/code/app',
        terminalId: result.trustTerminalId,
        talk: null,
        role: { name: 'reviewer', title: 'Reviewer' }
      })
      expect(pty.started[0]?.options).toMatchObject({
        command: 'claude',
        args: [],
        cwd: '/code/app'
      })

      // Started again before trusting: the prompt stays, and says which button starts it.
      expect((await service.newRoleAgent('app', 'reviewer')).sessionId).toBeNull()
      expect(service.view('app').error).toBe(
        'Claude Code does not trust /code/app yet. Choose Yes in the terminal, then press Start Reviewer.'
      )

      runner.untrusted.delete('/code/app')
      pty.started[0]?.exit({ exitCode: 0, signal: null })
      await vi.waitFor(() => expect(service.view('app').agents).toHaveLength(1))
      expect(runner.started).toMatchObject([{ name: 'hecaton-app-reviewer-1', effort: 'high' }])
      expect(service.view('app').agents[0]?.label).toBe('Reviewer')
      expect(service.view('app').trust).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('says how to be asked again when the trust prompt ends without trusting', async () => {
    const { runner, pty, folder, service } = barSetup()
    try {
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      await service.newRoleAgent('app', 'worker')
      pty.started[0]?.exit({ exitCode: 1, signal: null })
      await vi.waitFor(() =>
        expect(service.view('app').error).toBe(
          'Claude Code still does not trust /code/app. Choose Worker in the agent bar, to be asked again.'
        )
      )
      expect(pty.started).toHaveLength(1)
      expect(runner.sessions).toEqual([])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('says why when the role was switched off while the trust prompt was open', async () => {
    const { runner, pty, folder, service, project } = barSetup()
    try {
      project.settings.rolesOn.triage = true
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      await service.newRoleAgent('app', 'triage')
      project.settings.rolesOn.triage = false
      runner.untrusted.delete('/code/app')
      pty.started[0]?.exit({ exitCode: 0, signal: null })
      await vi.waitFor(() =>
        expect(service.view('app').error).toBe('The Triage is switched off in this project.')
      )
      expect(runner.sessions).toEqual([])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('says a failed start in the agents pane', async () => {
    const { runner, folder, service } = barSetup()
    try {
      vi.spyOn(runner, 'start').mockRejectedValueOnce(new Error('Not logged in.'))
      await expect(service.newRoleAgent('app', 'worker')).rejects.toThrow('Not logged in.')
      expect(service.view('app').error).toBe('The Worker agent could not start: Not logged in.')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: models (#39) and efforts (#103)', () => {
  const PLANNER = `---
name: planner
title: Planner
description: Plans.
edits-files: false
approval-counts: false
model: sonnet
effort: medium
---

You plan for {{project}}.
`

  function modelSetup() {
    const folder = tempFolder('hecaton-models-')
    const planner = roleFile(PLANNER, 'planner.md')
    const store = new RoleAgentStore(join(folder.path, 'agents'))
    const running = new Map<string, { id: string; displayName: string }>()
    const runningEffort = new Map<string, string>()
    const restartPair = vi.fn(async (): Promise<ModelRestart> => ({ result: 'not-idle' }))
    const pairs: PairAgentsSource[] = []
    const project = {
      id: 'app',
      name: 'App',
      baseFolder: '/code/app',
      settings: {
        roleModels: {} as Record<string, string>,
        roleEfforts: {} as Record<string, Effort>,
        rolesOn: { planner: true },
        roleSkills: {} as Record<string, string[]>
      }
    }
    const { runner, pty, service } = setup({
      project: (id) => (id === 'app' ? project : null),
      roleAgents: {
        store,
        roles: () => ({ roles: [{ ...planner, source: 'yours', file: 'planner.md' }] }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`),
        skillsDir: SKILLS_DIR
      },
      runningModel: (id) => running.get(id) ?? null,
      runningEffort: (id) => runningEffort.get(id) ?? null,
      restartPairAgentOnModel: restartPair,
      pairAgents: () => pairs
    })
    return {
      runner,
      pty,
      service,
      store,
      folder,
      running,
      runningEffort,
      restartPair,
      pairs,
      project
    }
  }

  it('starts a chat on the model chosen for it, unconfirmed until its status line names it', async () => {
    const { runner, service, running, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app', { model: 'opus' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        model: 'opus'
      })
      const chat = () => service.view('app').agents[0]
      expect(chat()).toMatchObject({
        modelLine: 'opus, not confirmed yet',
        asked: { model: 'opus', effort: null },
        canChangeModel: true
      })
      running.set(`${sessionId}-uuid`, { id: 'claude-opus-5-5', displayName: 'Opus 5.5' })
      expect(chat()?.modelLine).toBe('Opus 5.5')
      running.set(`${sessionId}-uuid`, { id: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5' })
      expect(chat()?.modelLine).toBe('Sonnet 5.5 (asked for opus)')

      // Default: no --model at all.
      await service.newChat('app')
      expect(runner.started.at(-1)).toEqual({ name: 'hecaton-app-chat-2', cwd: '/code/app' })
      expect(service.view('app').agents[1]?.modelLine).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a role agent on its own choice, else the project setting, else the role file', async () => {
    const { runner, service, store, project, folder } = modelSetup()
    try {
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.model).toBe('sonnet')
      project.settings.roleModels.planner = 'haiku'
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.model).toBe('haiku')
      await service.newRoleAgent('app', 'planner', { model: 'opus' })
      expect(runner.started.at(-1)?.model).toBe('opus')
      expect(store.list('app').map((agent) => agent.model)).toEqual(['sonnet', 'haiku', 'opus'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a role named constructor on the default model when the project saved none for it (#377)', async () => {
    const folder = tempFolder('hecaton-models-')
    const roleOfYours = roleFile(
      PLANNER.replace('name: planner', 'name: constructor'),
      'constructor.md'
    )
    const { runner, service } = setup({
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              name: 'App',
              baseFolder: '/code/app',
              settings: {
                roleModels: {} as Record<string, string>,
                roleEfforts: {} as Record<string, Effort>,
                rolesOn: { constructor: true },
                roleSkills: {} as Record<string, string[]>
              }
            }
          : null,
      roleAgents: {
        store: new RoleAgentStore(join(folder.path, 'agents')),
        roles: () => ({
          roles: [
            { ...roleOfYours, model: null, effort: null, source: 'yours', file: 'constructor.md' }
          ]
        }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`),
        skillsDir: SKILLS_DIR
      }
    })
    try {
      await service.newRoleAgent('app', 'constructor')
      expect(runner.started.at(-1)).not.toHaveProperty('model')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("fills in a role agent's brief with the project's more skills for its role (#196)", async () => {
    const { service, project, folder } = modelSetup()
    const brief = (n: number) =>
      readFileSync(join(folder.path, 'briefs', 'app', `hecaton-app-planner-${n}.md`), 'utf8')
    try {
      await service.newRoleAgent('app', 'planner')
      expect(brief(1)).toBe('You plan for App.\n')
      project.settings.roleSkills = { planner: ['grill-me'], worker: ['ui-components-preference'] }
      await service.newRoleAgent('app', 'planner')
      expect(brief(2)).toBe(`You plan for App.\n\n${skillsParagraph(['grill-me'])}\n`)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('restarts an idle chat on another model, on the same conversation, and remembers it', async () => {
    const { runner, service, store, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.newChat('app')
      expect(
        await service.changeModel('app', first ?? '', { model: 'opus', effort: null })
      ).toEqual({ status: 'restarted' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${first}-uuid`,
        model: 'opus'
      })
      // The old session is removed, so the chat is listed once.
      expect(runner.sessions.map((session) => session.name)).toEqual(['hecaton-app-chat-1'])
      const second = runner.sessions[0]?.id ?? ''
      expect(service.view('app').agents).toMatchObject([
        {
          sessionId: second,
          replaces: [first],
          modelLine: 'opus, not confirmed yet',
          pendingChange: null
        }
      ])
      expect(store.chatChoice('app', second)).toEqual({ model: 'opus', effort: null })

      await service.changeModel('app', second, { model: null, effort: null })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${second}-uuid`
      })
      expect(store.chatChoice('app', runner.sessions[0]?.id ?? '')).toEqual({
        model: null,
        effort: null
      })
      // Restarted twice: the window can still follow it from the first session.
      expect(service.view('app').agents[0]?.replaces).toEqual([second, first])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('restarts a chat with no message since its last restart on the conversation it was copied from (#573)', async () => {
    const { runner, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.newChat('app')
      await service.changeModel('app', first ?? '', { model: 'opus', effort: null })
      const second = runner.sessions[0]?.id ?? ''
      // A copy has no transcript of its own until its first message.
      runner.conversations.set(second, `${first}-uuid`)

      await service.changeModel('app', second, { model: 'sonnet', effort: null })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${first}-uuid`,
        model: 'sonnet'
      })
      expect(runner.sessions.map((session) => session.name)).toEqual(['hecaton-app-chat-1'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('restarts nothing when it cannot tell whether the agent has a conversation (#573)', async () => {
    const { runner, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app')
      const id = sessionId ?? ''
      runner.conversations.set(id, new Error('Could not read its job state'))

      await expect(service.changeModel('app', id, { model: 'opus', effort: null })).rejects.toThrow(
        'Could not read its job state'
      )
      // Still the same session, running, on the conversation it has.
      expect(runner.started).toHaveLength(1)
      expect(runner.sessions).toMatchObject([{ id, status: 'idle' }])
      expect(service.view('app').error).toBe(
        'Could not restart on opus, your default effort: Could not read its job state'
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('waits while the agent works, shown as pending, and restarts it once it is idle', async () => {
    const { runner, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app')
      const id = sessionId ?? ''
      runner.update(id, { status: 'busy', state: 'working' })
      await service.refresh()
      expect(await service.changeModel('app', id, { model: 'opus', effort: null })).toEqual({
        status: 'pending'
      })
      expect(runner.started).toHaveLength(1)
      expect(runner.sessions[0]?.status).toBe('busy')
      expect(service.view('app').agents[0]?.pendingChange).toEqual({ model: 'opus', effort: null })

      runner.update(id, { status: 'idle', state: 'done' })
      await service.refresh()
      await vi.waitFor(() =>
        expect(runner.started.at(-1)).toMatchObject({ resume: `${id}-uuid`, model: 'opus' })
      )
      await vi.waitFor(() => expect(service.view('app').agents[0]?.pendingChange).toBeNull())
      service.stop()
      // The restarted chat's model is written, so no write comes after the folder is removed (#333).
      await vi.waitFor(() =>
        expect(
          JSON.parse(readFileSync(join(folder.path, 'agents', 'app.json'), 'utf8')).chats
        ).toMatchObject([{ model: 'opus' }])
      )
    } finally {
      folder.cleanup()
    }
  })

  it('never touches a session that is waiting: nothing is typed and nothing is stopped', async () => {
    const { runner, pty, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app')
      const id = sessionId ?? ''
      runner.update(id, { status: 'waiting', state: 'blocked', waitingFor: 'permission prompt' })
      await service.refresh()
      expect(await service.changeModel('app', id, { model: 'opus', effort: null })).toEqual({
        status: 'pending'
      })
      await service.refresh()
      expect(pty.started.flatMap((terminal) => terminal.written)).toEqual([])
      expect(runner.sessions).toMatchObject([{ id, status: 'waiting' }])
      expect(runner.started).toHaveLength(1)
      expect(service.view('app').agents[0]?.pendingChange).toEqual({ model: 'opus', effort: null })
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('restarts a role agent with its brief given again, and keeps the model on its record', async () => {
    const { runner, service, store, folder } = modelSetup()
    try {
      const sessionId = await started(service.newRoleAgent('app', 'planner'))
      await service.changeModel('app', sessionId, { model: 'opus', effort: null })
      const restarted = runner.sessions[0]?.id
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-planner-1',
        cwd: '/code/app',
        resume: `${sessionId}-uuid`,
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-planner-1.md'),
        skillsDir: SKILLS_DIR,
        model: 'opus'
      })
      expect(store.list('app')).toMatchObject([{ sessionId: restarted, model: 'opus' }])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("gives an agent of your roles the app's skills at its start and on a restart, and a chat none (#202)", async () => {
    const { runner, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const sessionId = await started(service.newRoleAgent('app', 'planner'))
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-planner-1',
        skillsDir: SKILLS_DIR
      })
      const chat = await service.newChat('app')
      expect(runner.started.at(-1)?.name).toBe('hecaton-app-chat-1')
      expect(runner.started.at(-1)).not.toHaveProperty('skillsDir')

      // A restart on another model is a new start, and --resume keeps no plugin: given again.
      await service.changeModel('app', sessionId, { model: 'haiku', effort: null })
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-planner-1',
        resume: `${sessionId}-uuid`,
        skillsDir: SKILLS_DIR
      })
      await service.changeModel('app', chat.sessionId ?? '', { model: 'haiku', effort: null })
      expect(runner.started.at(-1)).toMatchObject({ name: 'hecaton-app-chat-1', model: 'haiku' })
      expect(runner.started.at(-1)).not.toHaveProperty('skillsDir')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("hands a pair agent's change to its pair, and keeps it pending while the pair says it is busy", async () => {
    const { runner, service, restartPair, pairs, folder } = modelSetup()
    try {
      runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-app-3-worker-1' })
      pairs.push(
        pairSource({
          agents: [pairAgent({ model: 'sonnet' })]
        })
      )
      await service.selectProject('app')
      await service.refresh()
      expect(service.view('app').pairs[0]?.agents[0]).toMatchObject({
        modelLine: 'sonnet, not confirmed yet',
        canChangeModel: true
      })
      expect(await service.changeModel('app', 'bbbbbbb1', { model: 'opus', effort: null })).toEqual(
        { status: 'pending' }
      )
      expect(restartPair).toHaveBeenLastCalledWith('app', 'pair-1', 'worker-1', {
        model: 'opus',
        effort: null
      })

      // It worked a while, and is idle again: the pair restarts it now.
      runner.update('bbbbbbb1', { status: 'busy', state: 'working' })
      await service.refresh()
      expect(restartPair).toHaveBeenCalledTimes(1)
      restartPair.mockResolvedValue({ result: 'restarted', sessionId: 'bbbbbbb2' })
      runner.update('bbbbbbb1', { status: 'idle', state: 'done' })
      await service.refresh()
      await vi.waitFor(() => expect(restartPair).toHaveBeenCalledTimes(2))
      await vi.waitFor(() =>
        expect(service.view('app').pairs[0]?.agents[0]?.pendingChange).toBeNull()
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('refuses a model that is not one, and a session that is not an agent of the project', async () => {
    const { runner, service, folder } = modelSetup()
    try {
      runner.add({ id: 'cccccccc', name: 'someone-else' })
      await service.refresh()
      await expect(
        service.changeModel('app', 'cccccccc', { model: 'opus', effort: null })
      ).rejects.toThrow('No agent')
      const { sessionId } = await service.newChat('app')
      await expect(
        service.changeModel('app', sessionId ?? '', { model: '--x', effort: null })
      ).rejects.toThrow('Not a model')
      expect(runner.sessions.find((session) => session.id === 'cccccccc')?.status).toBe('idle')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a chat at the effort chosen for it, and shows it on its model line', async () => {
    const { runner, service, running, runningEffort, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app', { effort: 'high' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        effort: 'high'
      })
      const chat = () => service.view('app').agents[0]
      expect(chat()).toMatchObject({
        modelLine: 'high effort, not confirmed yet',
        asked: { model: null, effort: 'high' }
      })
      running.set(`${sessionId}-uuid`, { id: 'claude-opus-5-5', displayName: 'Opus 5.5' })
      runningEffort.set(`${sessionId}-uuid`, 'high')
      expect(chat()?.modelLine).toBe('Opus 5.5, high effort')

      // Default: no --effort at all, and the line shows what the status line reports.
      const { sessionId: second } = await service.newChat('app', { model: 'opus' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-2',
        cwd: '/code/app',
        model: 'opus'
      })
      runningEffort.set(`${second}-uuid`, 'xhigh')
      expect(service.view('app').agents[1]?.modelLine).toBe('opus, xhigh effort')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a role agent at its own effort, else the project setting, else the role file', async () => {
    const { runner, service, store, project, folder } = modelSetup()
    try {
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.effort).toBe('medium')
      project.settings.roleEfforts.planner = 'max'
      await service.newRoleAgent('app', 'planner')
      expect(runner.started.at(-1)?.effort).toBe('max')
      await service.newRoleAgent('app', 'planner', { effort: 'low' })
      expect(runner.started.at(-1)).toMatchObject({ model: 'sonnet', effort: 'low' })
      expect(store.list('app').map((agent) => agent.effort)).toEqual(['medium', 'max', 'low'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('restarts an idle chat at another effort, keeping its model, and back to the default', async () => {
    const { runner, service, store, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.newChat('app', { model: 'opus', effort: 'high' })
      expect(
        await service.changeModel('app', first ?? '', { model: 'opus', effort: 'low' })
      ).toEqual({ status: 'restarted' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${first}-uuid`,
        model: 'opus',
        effort: 'low'
      })
      const second = runner.sessions[0]?.id ?? ''
      expect(store.chatChoice('app', second)).toEqual({ model: 'opus', effort: 'low' })
      expect(service.view('app').agents[0]?.modelLine).toBe('opus, low effort, not confirmed yet')

      // Your default effort: no --effort, so the session runs at your own setting.
      await service.changeModel('app', second, { model: 'opus', effort: null })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${second}-uuid`,
        model: 'opus'
      })
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('keeps a change of effort pending while the agent works, and makes it once it is idle', async () => {
    const { runner, service, folder } = modelSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app')
      const id = sessionId ?? ''
      runner.update(id, { status: 'busy', state: 'working' })
      await service.refresh()
      expect(await service.changeModel('app', id, { model: null, effort: 'high' })).toEqual({
        status: 'pending'
      })
      expect(runner.started).toHaveLength(1)
      expect(service.view('app').agents[0]).toMatchObject({
        asked: { model: null, effort: null },
        pendingChange: { model: null, effort: 'high' }
      })

      runner.update(id, { status: 'idle', state: 'done' })
      await service.refresh()
      await vi.waitFor(() =>
        expect(runner.started.at(-1)).toMatchObject({ resume: `${id}-uuid`, effort: 'high' })
      )
      await vi.waitFor(() => expect(service.view('app').agents[0]?.pendingChange).toBeNull())
      await vi.waitFor(() =>
        expect(service.view('app').agents[0]?.asked).toEqual({ model: null, effort: 'high' })
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('refuses an effort that is not one of the levels', async () => {
    const { service, folder } = modelSetup()
    try {
      const { sessionId } = await service.newChat('app')
      await expect(
        service.changeModel('app', sessionId ?? '', { model: null, effort: 'huge' as Effort })
      ).rejects.toThrow('Not an effort level: huge')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('whenToRestart', () => {
  it('restarts an idle or stopped agent now', () => {
    expect(whenToRestart({ status: 'idle' })).toBe('now')
    expect(whenToRestart({ status: null })).toBe('now')
  })

  it('keeps the change pending while the agent works or waits for an answer', () => {
    expect(whenToRestart({ status: 'busy' })).toBe('pending')
    expect(whenToRestart({ status: 'waiting' })).toBe('pending')
    expect(whenToRestart({ status: 'something new' })).toBe('pending')
  })

  it('makes no change when the session is gone', () => {
    expect(whenToRestart(undefined)).toBe('gone')
  })
})

describe('AgentService: the name you give a chat (#115)', () => {
  const PLANNER = `---
name: planner
title: Planner
description: Plans.
edits-files: false
approval-counts: false
---

You plan.
`

  function nameSetup() {
    const folder = tempFolder('hecaton-chat-names-')
    const planner = roleFile(PLANNER, 'planner.md')
    const agentsDir = join(folder.path, 'agents')
    const store = new RoleAgentStore(agentsDir)
    const views: AgentsView[] = []
    const { runner, service } = setup({
      project: (id) =>
        id === 'app'
          ? { id: 'app', baseFolder: '/code/app', settings: { rolesOn: { planner: true } } }
          : null,
      onChange: (view) => views.push(view),
      roleAgents: {
        store,
        roles: () => ({ roles: [{ ...planner, source: 'yours', file: 'planner.md' }] }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`)
      }
    })
    return { runner, service, store, agentsDir, folder, views }
  }

  it('shows the name instead of Chat N, keeps the chat in its place, and goes back to Chat N when empty', async () => {
    const { runner, service, store, folder, views } = nameSetup()
    try {
      await service.selectProject('app')
      await service.newChat('app')
      const { sessionId } = await service.newChat('app')
      const labels = (): string[] => service.view('app').agents.map((agent) => agent.label)
      expect(labels()).toEqual(['Chat 1', 'Chat 2'])
      expect(service.view('app').agents.map((agent) => agent.canRename)).toEqual([true, true])

      // "Aaa" sorts before "Chat 1", but the list stays sorted by session.
      await service.renameChat('app', sessionId ?? '', '  Aaa\nwork ')
      expect(labels()).toEqual(['Chat 1', 'Aaa work'])
      expect(views.at(-1)?.agents.map((agent) => agent.label)).toEqual(['Chat 1', 'Aaa work'])
      expect(store.chatName('app', sessionId ?? '')).toBe('Aaa work')
      // The session keeps its own name, and nothing new was started.
      expect(runner.sessions.map((session) => session.name)).toEqual([
        'hecaton-app-chat-1',
        'hecaton-app-chat-2'
      ])
      expect(runner.started).toHaveLength(2)

      await service.renameChat('app', sessionId ?? '', '   ')
      expect(labels()).toEqual(['Chat 1', 'Chat 2'])
      expect(store.chatName('app', sessionId ?? '')).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('keeps the name across a model change, a stop and restart, and a restart of the app, and forgets it on remove', async () => {
    const { runner, service, agentsDir, folder } = nameSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.newChat('app')
      await service.renameChat('app', first ?? '', 'Mirror figure')

      // A model change gives the chat a new session: the name goes with it.
      await service.changeModel('app', first ?? '', { model: 'opus', effort: 'high' })
      const second = runner.sessions[0]?.id ?? ''
      expect(second).not.toBe(first)
      expect(service.view('app').agents).toMatchObject([
        { sessionId: second, label: 'Mirror figure', replaces: [first] }
      ])

      await service.stopSession('app', second)
      expect(service.view('app').stoppedAgents).toMatchObject([
        { sessionId: second, label: 'Mirror figure' }
      ])
      await service.resumeSession('app', second)
      expect(service.view('app').agents).toMatchObject([
        { sessionId: second, label: 'Mirror figure' }
      ])

      // The app starts again: a new store reads the name from the file.
      const restarted = new RoleAgentStore(agentsDir)
      await restarted.load('app')
      expect(restarted.chatName('app', second)).toBe('Mirror figure')

      await service.removeSession('app', second)
      const afterRemove = new RoleAgentStore(agentsDir)
      await afterRemove.load('app')
      expect(afterRemove.chatName('app', second)).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('renames only chats: not a role agent, and not a session of someone else', async () => {
    const { runner, service, store, folder } = nameSetup()
    try {
      await service.selectProject('app')
      const planner = await started(service.newRoleAgent('app', 'planner'))
      runner.add({ id: 'cccccccc', name: 'someone-else' })
      await service.refresh()
      expect(service.view('app').agents).toMatchObject([{ label: 'Planner', canRename: false }])
      await expect(service.renameChat('app', planner, 'Mine')).rejects.toThrow('No chat')
      await expect(service.renameChat('app', 'cccccccc', 'Mine')).rejects.toThrow('No chat')
      await expect(service.renameChat('other', planner, 'Mine')).rejects.toThrow('No project')
      expect(store.chatName('app', planner)).toBeNull()
      expect(store.chatName('app', 'cccccccc')).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: the name a chat gives itself (#144)', () => {
  const KEYS = ['0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210']

  function ownNameSetup() {
    const folder = tempFolder('hecaton-chat-own-names-')
    const agentsDir = join(folder.path, 'agents')
    const namesDir = join(folder.path, 'chat-names')
    const store = new RoleAgentStore(agentsDir)
    const views: AgentsView[] = []
    const keys = [...KEYS]
    const { runner, service } = setup({
      onChange: (view) => views.push(view),
      roleAgents: {
        store,
        roles: () => ({ roles: [] }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`)
      },
      chatNaming: {
        file: (key) => join(namesDir, `${key}.json`),
        commandLine: (file) => `node /app/out/cli/chat-name.cjs --file ${file}`,
        allowRule: 'Bash(node /app/out/cli/chat-name.cjs *)',
        newKey: () => keys.shift() ?? 'ffffffffffffffffffffffffffffffff'
      }
    })
    const briefOf = (name: string): string =>
      readFileSync(join(folder.path, 'briefs', 'app', `${name}.md`), 'utf8')
    const labels = (): string[] => service.view('app').agents.map((agent) => agent.label)
    return { runner, service, store, folder, namesDir, views, briefOf, labels }
  }

  it('starts a new chat with a brief that gives it the command, allowed with no permission prompt', async () => {
    const { runner, service, store, folder, namesDir, briefOf } = ownNameSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app', { model: 'sonnet' })
      expect(runner.started).toEqual([
        {
          name: 'hecaton-app-chat-1',
          cwd: '/code/app',
          briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-chat-1.md'),
          allowedTools: ['Bash(node /app/out/cli/chat-name.cjs *)'],
          model: 'sonnet'
        }
      ])
      // No prompt: the chat waits for you, as before.
      expect(runner.started[0]?.kickoff).toBeUndefined()
      expect(briefOf('hecaton-app-chat-1')).toContain(
        `node /app/out/cli/chat-name.cjs --file ${join(namesDir, `${KEYS[0]}.json`)} "<name>"`
      )
      expect(store.nameKey('app', sessionId ?? '')).toBe(KEYS[0])
      expect(store.chatChoice('app', sessionId ?? '')).toEqual({ model: 'sonnet', effort: null })
      // The command never makes folders, so the app does.
      expect(existsSync(namesDir)).toBe(true)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('shows the name it gave itself until then Chat N, and a name from Rename always wins', async () => {
    const { service, store, folder, views, labels } = ownNameSetup()
    try {
      await service.selectProject('app')
      await service.newChat('app')
      const { sessionId } = await service.newChat('app')
      const id = sessionId ?? ''
      expect(labels()).toEqual(['Chat 1', 'Chat 2'])

      await service.namesRead(new Map([[KEYS[1] ?? '', '  Queue\nrelease test  ']]))
      expect(labels()).toEqual(['Chat 1', 'Queue release test'])
      expect(views.at(-1)?.agents.map((agent) => agent.label)).toEqual([
        'Chat 1',
        'Queue release test'
      ])
      expect(store.ownName('app', id)).toBe('Queue release test')
      // Read again unchanged: nothing is sent again.
      const sent = views.length
      await service.namesRead(new Map([[KEYS[1] ?? '', 'Queue release test']]))
      expect(views).toHaveLength(sent)

      // Yours wins, and the chat never overwrites it.
      await service.renameChat('app', id, 'Mine')
      await service.namesRead(new Map([[KEYS[1] ?? '', 'Something else']]))
      expect(labels()).toEqual(['Chat 1', 'Mine'])
      expect(store.chatName('app', id)).toBe('Mine')
      expect(store.ownName('app', id)).toBe('Something else')

      // Yours saved empty: the chat's own name shows again.
      await service.renameChat('app', id, '')
      expect(labels()).toEqual(['Chat 1', 'Something else'])

      // An empty name, or a key no chat has, changes nothing.
      await service.namesRead(
        new Map([
          [KEYS[1] ?? '', '   '],
          ['00000000000000000000000000000000', 'Nobody']
        ])
      )
      expect(labels()).toEqual(['Chat 1', 'Something else'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('keeps its own name across a model change, giving the brief again, and a restart from Done, and forgets it on remove', async () => {
    const { runner, service, store, folder, namesDir, briefOf, labels } = ownNameSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.newChat('app')
      const brief = briefOf('hecaton-app-chat-1')
      mkdirSync(namesDir, { recursive: true })
      const nameFile = join(namesDir, `${KEYS[0]}.json`)
      writeFileSync(nameFile, '{"name":"Queue release test"}\n')
      await service.namesRead(new Map([[KEYS[0] ?? '', 'Queue release test']]))

      await service.changeModel('app', first ?? '', { model: 'opus', effort: null })
      const second = runner.sessions[0]?.id ?? ''
      expect(second).not.toBe(first)
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: `${first}-uuid`,
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-chat-1.md'),
        allowedTools: ['Bash(node /app/out/cli/chat-name.cjs *)'],
        model: 'opus'
      })
      // The same name file: it goes on naming itself there.
      expect(briefOf('hecaton-app-chat-1')).toBe(brief)
      expect(labels()).toEqual(['Queue release test'])
      await service.namesRead(new Map([[KEYS[0] ?? '', 'Queue the release']]))
      expect(labels()).toEqual(['Queue the release'])

      // Stopped and restarted from Done: the same session, the same name.
      await service.stopSession('app', second)
      expect(service.view('app').stoppedAgents).toMatchObject([
        { sessionId: second, label: 'Queue the release' }
      ])
      await service.resumeSession('app', second)
      expect(labels()).toEqual(['Queue the release'])

      await service.stopSession('app', second)
      await service.removeSession('app', second)
      expect(store.ownName('app', second)).toBeNull()
      expect(store.nameKey('app', second)).toBeNull()
      expect(existsSync(nameFile)).toBe(false)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a chat with no message yet again without --resume, on the new model and effort, with its brief and key (#573)', async () => {
    const { runner, service, store, folder, briefOf, labels } = ownNameSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newChat('app')
      const first = sessionId ?? ''
      const brief = briefOf('hecaton-app-chat-1')
      // Claude Code writes a conversation with its first message: there is none to resume.
      runner.conversations.set(first, null)

      expect(await service.changeModel('app', first, { model: 'fable', effort: 'xhigh' })).toEqual({
        status: 'restarted'
      })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-chat-1.md'),
        allowedTools: ['Bash(node /app/out/cli/chat-name.cjs *)'],
        model: 'fable',
        effort: 'xhigh'
      })
      expect(briefOf('hecaton-app-chat-1')).toBe(brief)
      // The old session is removed, and the record follows the new one.
      const second = runner.sessions[0]?.id ?? ''
      expect(runner.sessions.map((session) => session.id)).toEqual([second])
      expect(second).not.toBe(first)
      expect(store.nameKey('app', second)).toBe(KEYS[0])
      expect(store.chatChoice('app', second)).toEqual({ model: 'fable', effort: 'xhigh' })
      expect(labels()).toEqual(['Chat 1'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('leaves a chat started before alone: Chat N, and no brief on a model change', async () => {
    const { runner, service, folder, labels } = ownNameSetup()
    try {
      runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-1', status: 'idle' })
      await service.refresh()
      await service.selectProject('app')
      expect(labels()).toEqual(['Chat 1'])
      await service.changeModel('app', 'aaaaaaa1', { model: 'opus', effort: null })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-chat-1',
        cwd: '/code/app',
        resume: 'aaaaaaa1-uuid',
        model: 'opus'
      })
      expect(labels()).toEqual(['Chat 1'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: every agent names itself (#532)', () => {
  const ROLES_DIR = join(__dirname, '..', '..', '..', 'resources', 'roles')
  const KEYS = [
    '0123456789abcdef0123456789abcdef',
    'fedcba9876543210fedcba9876543210',
    'aaaaaaaabbbbbbbbccccccccdddddddd'
  ]
  const ALLOW = 'Bash(node /app/out/cli/chat-name.cjs *)'

  function namingSetup({ teams = [] as PairAgentsSource[] } = {}) {
    const folder = tempFolder('hecaton-every-name-')
    const namesDir = join(folder.path, 'chat-names')
    const teamDir = (projectId: string, pairId: string) =>
      join(folder.path, 'teams', projectId, pairId)
    const store = new RoleAgentStore(join(folder.path, 'agents'))
    const keys = [...KEYS]
    const role = (text: string, file: string, source: 'built-in' | 'yours'): LoadedRole => ({
      ...roleFile(text, file),
      source,
      file
    })
    const { runner, service } = setup({
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              name: 'App',
              baseFolder: '/code/app',
              repos: [{ owner: 'o', name: 'web', path: '/code/app/web', folder: 'web' }],
              settings: { rolesOn: { triage: true } }
            }
          : null,
      roleAgents: {
        store,
        roles: () => ({
          roles: [
            role(readFileSync(join(ROLES_DIR, 'reviewer.md'), 'utf8'), 'reviewer.md', 'built-in'),
            // Made up: a role of yours, with no step, whose file says nothing of names.
            role(
              '---\nname: triage\ntitle: Triage\ndescription: Sorts the issues.\nedits-files: false\napproval-counts: false\n---\nYou sort issues for {{project}}.\n',
              'triage.md',
              'yours'
            )
          ]
        }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`),
        skillsDir: SKILLS_DIR
      },
      chatNaming: {
        file: (key) => join(namesDir, `${key}.json`),
        commandLine: (file) => `node /app/out/cli/chat-name.cjs --file ${file}`,
        allowRule: ALLOW,
        newKey: () => keys.shift() ?? 'ffffffffffffffffffffffffffffffff'
      },
      pairAgents: () => teams,
      explain: {
        teamDir,
        statusFile: (projectId, pairId) => join(teamDir(projectId, pairId), 'status.json'),
        outputDir: (projectId, pairId) => join(teamDir(projectId, pairId), 'output')
      }
    })
    const briefOf = (name: string): string =>
      readFileSync(join(folder.path, 'briefs', 'app', `${name}.md`), 'utf8')
    /** Each listed agent's name, and what its second line says it is. */
    const rows = (): { label: string; line: string }[] =>
      service.view('app').agents.map((agent) => ({ label: agent.label, line: agentLine(agent) }))
    const command = (key: string): string =>
      `node /app/out/cli/chat-name.cjs --file ${join(namesDir, `${key}.json`)} "<name>"`
    return { runner, service, store, folder, namesDir, briefOf, rows, command }
  }

  it('starts an agent from the bar, of a built-in role or of yours, with the naming part and its rule', async () => {
    const { runner, service, store, folder, namesDir, briefOf, command } = namingSetup()
    try {
      await service.selectProject('app')
      const reviewer = await started(service.newRoleAgent('app', 'reviewer'))
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-reviewer-1',
        cwd: '/code/app',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-reviewer-1.md'),
        skillsDir: SKILLS_DIR,
        allowedTools: [ALLOW]
      })
      const built = briefOf('hecaton-app-reviewer-1')
      // Still no report command: naming is the one command of the app it runs.
      expect(built).toContain(
        'Run no report command, and wait for no line from the app: the one command of the app you run is the one under "Your name", which names you.'
      )
      // Its naming part ends the brief, after its skills.
      const naming = built.indexOf('\n\n## Your name\n')
      expect(naming).toBeGreaterThan(built.indexOf('\n\n## Skills\n'))
      expect(built.slice(naming)).toContain(command(KEYS[0] ?? ''))
      expect(store.nameKey('app', reviewer)).toBe(KEYS[0])

      // A role of yours gets it after its own brief, with no change to its file.
      const triage = await started(service.newRoleAgent('app', 'triage'))
      expect(runner.started.at(-1)?.allowedTools).toEqual([ALLOW])
      const own = briefOf('hecaton-app-triage-1')
      expect(own.startsWith('You sort issues for App.')).toBe(true)
      expect(own).toContain(command(KEYS[1] ?? ''))
      expect(store.nameKey('app', triage)).toBe(KEYS[1])
      // The command never makes folders, so the app does.
      expect(existsSync(namesDir)).toBe(true)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('shows the name an agent from the bar gave itself, with its role and number on the second line', async () => {
    const { service, folder, rows } = namingSetup()
    try {
      await service.selectProject('app')
      await service.newRoleAgent('app', 'reviewer')
      await service.newRoleAgent('app', 'reviewer')
      expect(rows()).toEqual([
        { label: 'Reviewer', line: 'Reviewer' },
        { label: 'Reviewer 2', line: 'Reviewer 2' }
      ])
      await service.namesRead(new Map([[KEYS[1] ?? '', '  Review of\nthe queue fix  ']]))
      expect(rows()).toEqual([
        { label: 'Reviewer', line: 'Reviewer' },
        { label: 'Review of the queue fix', line: 'Reviewer 2' }
      ])
      // An empty name changes nothing.
      await service.namesRead(new Map([[KEYS[1] ?? '', '   ']]))
      expect(rows()[1]?.label).toBe('Review of the queue fix')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('keeps the name of an agent from the bar across a model change and a restart from Done, and forgets it on remove', async () => {
    const { runner, service, store, folder, namesDir, briefOf, rows } = namingSetup()
    try {
      await service.selectProject('app')
      const first = await started(service.newRoleAgent('app', 'reviewer'))
      const brief = briefOf('hecaton-app-reviewer-1')
      mkdirSync(namesDir, { recursive: true })
      const nameFile = join(namesDir, `${KEYS[0]}.json`)
      writeFileSync(nameFile, '{"name":"Queue fix review"}\n')
      await service.namesRead(new Map([[KEYS[0] ?? '', 'Queue fix review']]))

      await service.changeModel('app', first, { model: 'opus', effort: null })
      const second = runner.sessions[0]?.id ?? ''
      expect(second).not.toBe(first)
      // The same brief, with its naming part, and the rule again.
      expect(runner.started.at(-1)).toMatchObject({
        resume: `${first}-uuid`,
        allowedTools: [ALLOW]
      })
      expect(briefOf('hecaton-app-reviewer-1')).toBe(brief)
      expect(rows()).toEqual([
        {
          label: 'Queue fix review',
          line: 'Reviewer · opus, not confirmed yet'
        }
      ])
      expect(store.nameKey('app', second)).toBe(KEYS[0])

      await service.stopSession('app', second)
      expect(service.view('app').stoppedAgents.map((agent) => agent.label)).toEqual([
        'Queue fix review'
      ])
      await service.resumeSession('app', second)
      expect(rows()[0]?.label).toBe('Queue fix review')

      await service.stopSession('app', second)
      await service.removeSession('app', second)
      expect(store.ownName('app', second)).toBeNull()
      expect(store.nameKey('app', second)).toBeNull()
      expect(existsSync(nameFile)).toBe(false)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts an agent from the bar with no message yet again without --resume, with its brief, skills and key (#573)', async () => {
    const { runner, service, store, folder, briefOf } = namingSetup()
    try {
      await service.selectProject('app')
      const first = await started(service.newRoleAgent('app', 'reviewer'))
      const brief = briefOf('hecaton-app-reviewer-1')
      runner.conversations.set(first, null)

      await service.changeModel('app', first, { model: 'opus', effort: 'low' })
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-reviewer-1',
        cwd: '/code/app',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-reviewer-1.md'),
        skillsDir: SKILLS_DIR,
        allowedTools: [ALLOW],
        model: 'opus',
        effort: 'low'
      })
      expect(briefOf('hecaton-app-reviewer-1')).toBe(brief)
      const second = runner.sessions[0]?.id ?? ''
      expect(runner.sessions.map((session) => session.id)).toEqual([second])
      expect(store.list('app')).toMatchObject([{ sessionId: second, model: 'opus', effort: 'low' }])
      expect(store.nameKey('app', second)).toBe(KEYS[0])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a talk with only the naming part as its brief, and keeps the issue on its second line', async () => {
    const { runner, service, store, folder, namesDir, briefOf, rows, command } = namingSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.talk('app', 'o/web#12')
      const id = sessionId ?? ''
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-12-talk',
        cwd: '/code/app',
        kickoff: talkPrompt('o/web#12'),
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-12-talk.md'),
        allowedTools: [ALLOW]
      })
      const brief = briefOf('hecaton-app-12-talk')
      expect(brief.startsWith('## Your name\n')).toBe(true)
      expect(brief).toContain(command(KEYS[0] ?? ''))
      expect(brief).not.toContain('You are a chat')
      expect(rows()).toEqual([{ label: 'Talk #12', line: 'Talk #12' }])

      await service.namesRead(new Map([[KEYS[0] ?? '', 'Retry design']]))
      expect(rows()).toEqual([{ label: 'Retry design', line: 'Talk #12' }])

      // A model change gives the brief again, with the same key.
      runner.update(id, { status: 'idle' })
      await service.changeModel('app', id, { model: 'opus', effort: null })
      const restarted = runner.sessions[0]?.id ?? ''
      expect(runner.started.at(-1)).toMatchObject({
        resume: `${id}-uuid`,
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-12-talk.md'),
        allowedTools: [ALLOW]
      })
      expect(briefOf('hecaton-app-12-talk')).toBe(brief)
      expect(rows()[0]?.label).toBe('Retry design')

      mkdirSync(namesDir, { recursive: true })
      const nameFile = join(namesDir, `${KEYS[0]}.json`)
      writeFileSync(nameFile, '{"name":"Retry design"}\n')
      await service.stopSession('app', restarted)
      await service.removeSession('app', restarted)
      expect(store.nameKey('app', restarted)).toBeNull()
      expect(existsSync(nameFile)).toBe(false)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts an explainer with the naming part and both its rules, and keeps the issue on its second line', async () => {
    const team = pairSource({ agents: [pairAgent({ sessionId: 'bbbbbbb1' })] })
    const { runner, service, store, folder, briefOf, rows, command } = namingSetup({
      teams: [team]
    })
    try {
      runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-worker', status: 'idle' })
      await service.refresh()
      await service.selectProject('app')
      const { sessionId } = await service.explain('app', 'pair-1')
      const id = sessionId ?? ''
      const read = folderReadRule(join(folder.path, 'teams', 'app', 'pair-1'))
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-app-3-explain',
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-3-explain.md'),
        allowedTools: [read, ALLOW]
      })
      expect(briefOf('hecaton-app-3-explain')).toContain(command(KEYS[0] ?? ''))
      expect(store.nameKey('app', id)).toBe(KEYS[0])
      await service.namesRead(new Map([[KEYS[0] ?? '', 'Where the worker stands']]))
      expect(rows()).toEqual([{ label: 'Where the worker stands', line: 'Explain #3' }])

      runner.update(id, { status: 'idle' })
      await service.changeModel('app', id, { model: 'opus', effort: null })
      expect(runner.started.at(-1)).toMatchObject({
        resume: `${id}-uuid`,
        briefFile: join(folder.path, 'briefs', 'app', 'hecaton-app-3-explain.md'),
        allowedTools: [read, ALLOW]
      })
      expect(rows()[0]?.label).toBe('Where the worker stands')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("shows the name a team's agent gave itself, with its role on the second line", async () => {
    const team = pairSource({
      agents: [
        pairAgent({ ownName: 'Retry backoff tests' }),
        pairAgent({ id: 'reviewer-1', role: 'reviewer', step: 'review', sessionId: 'bbbbbbb2' })
      ]
    })
    const { runner, service, folder } = namingSetup({ teams: [team] })
    try {
      runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-worker', status: 'idle' })
      runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-3-reviewer', status: 'idle' })
      await service.refresh()
      expect(
        service.view('app').pairs[0]?.agents.map((agent) => ({
          label: agent.label,
          line: agentLine(agent)
        }))
      ).toEqual([
        { label: 'Retry backoff tests', line: 'Worker' },
        // Until it names itself, its role.
        { label: 'Reviewer', line: 'Reviewer' }
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: talks about an issue (#123)', () => {
  const KEY = 'o/web#12'

  function talkSetup({ repos = 1 }: { repos?: number } = {}) {
    const folder = tempFolder('hecaton-talks-')
    const agentsDir = join(folder.path, 'agents')
    const options = (store: RoleAgentStore): Partial<AgentServiceOptions> => ({
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              baseFolder: '/code/app',
              repos: [
                { owner: 'o', name: 'web', path: '/code/app/web', folder: 'web' },
                { owner: 'o', name: 'lib', path: '/code/app/lib', folder: 'lib' }
              ].slice(0, repos)
            }
          : null,
      roleAgents: {
        store,
        roles: () => ({ roles: [] }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`)
      }
    })
    const store = new RoleAgentStore(agentsDir)
    // The first service hears the terminals' exits; one made again shares its sessions and terminals.
    const { runner, pty, terminals, service } = setup(options(store))
    const make = (store: RoleAgentStore) => setup({ runner, terminals, ...options(store) }).service
    return { runner, pty, folder, agentsDir, store, service, make }
  }

  it('starts a talk with the prompt, on your default model, and opens the same one on the next click', async () => {
    const { runner, service, store, folder } = talkSetup()
    try {
      await service.selectProject('app')
      const first = await service.talk('app', KEY)
      expect(first.sessionId).not.toBeNull()
      expect(runner.started).toEqual([
        { name: 'hecaton-app-12-talk', cwd: '/code/app', kickoff: talkPrompt(KEY) }
      ])
      expect(service.view('app').agents).toMatchObject([
        {
          sessionId: first.sessionId,
          label: 'Talk #12',
          talkAbout: KEY,
          what: 'Talk #12',
          emblem: { id: 'generalist', letter: null, title: 'Generalist' },
          canRename: false,
          canChangeModel: true,
          asked: { model: null, effort: null },
          badge: 'working'
        }
      ])
      expect(store.talks('app')).toMatchObject([
        { sessionId: first.sessionId, name: 'hecaton-app-12-talk', issueKey: KEY }
      ])

      // Open talk: the same session, and nothing new is started.
      expect(await service.talk('app', KEY)).toEqual({
        sessionId: first.sessionId,
        trustTerminalId: null
      })
      expect(runner.started).toHaveLength(1)

      // Another issue has a talk of its own.
      await service.talk('app', 'o/web#13')
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual([
        'Talk #12',
        'Talk #13'
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts one talk for two clicks at once', async () => {
    const { runner, service, folder } = talkSetup()
    try {
      const [one, two] = await Promise.all([service.talk('app', KEY), service.talk('app', KEY)])
      expect(one.sessionId).toBe(two.sessionId)
      expect(runner.started).toHaveLength(1)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('names the repo when the project has several', async () => {
    const { runner, service, folder } = talkSetup({ repos: 2 })
    try {
      await service.talk('app', 'o/lib#7')
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual(['Talk lib#7'])
      expect(runner.started.map((start) => start.name)).toEqual(['hecaton-app-lib-7-talk'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('stops, restarts, changes model and removes like a chat, and the issue can then have a new talk', async () => {
    const { runner, service, store, folder } = talkSetup()
    try {
      await service.selectProject('app')
      const { sessionId: first } = await service.talk('app', KEY)
      const id = first ?? ''

      await service.stopSession('app', id)
      expect(service.view('app').agents).toEqual([])
      expect(service.view('app').stoppedAgents).toMatchObject([
        { sessionId: id, label: 'Talk #12', stopped: true, talkAbout: KEY }
      ])
      // A stopped talk is still the issue's talk.
      expect((await service.talk('app', KEY)).sessionId).toBe(id)
      await service.resumeSession('app', id)
      expect(service.view('app').agents).toMatchObject([{ sessionId: id, label: 'Talk #12' }])

      // A model change gives it a new session on the same conversation; it is still the talk.
      runner.update(id, { status: 'idle' })
      await service.changeModel('app', id, { model: 'sonnet', effort: null })
      const second = runner.sessions[0]?.id ?? ''
      expect(second).not.toBe(id)
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-12-talk',
        cwd: '/code/app',
        resume: `${id}-uuid`,
        model: 'sonnet'
      })
      expect(service.view('app').agents).toMatchObject([
        { sessionId: second, label: 'Talk #12', asked: { model: 'sonnet', effort: null } }
      ])
      expect((await service.talk('app', KEY)).sessionId).toBe(second)

      await service.removeSession('app', second)
      expect(store.talks('app')).toEqual([])
      const third = await service.talk('app', KEY)
      expect(third.sessionId).not.toBe(second)
      expect(runner.started.at(-1)?.kickoff).toBe(talkPrompt(KEY))
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('lists the talk again after the app restarts, and opens it from there', async () => {
    const { runner, service, agentsDir, folder, make } = talkSetup()
    try {
      const { sessionId } = await service.talk('app', KEY)
      service.stop()

      const store = new RoleAgentStore(agentsDir)
      await store.load('app')
      const again = make(store)
      await again.refresh()
      expect(again.view('app').agents).toMatchObject([{ sessionId, label: 'Talk #12' }])
      expect((await again.talk('app', KEY)).sessionId).toBe(sessionId)
      expect(runner.started).toHaveLength(1)
      again.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('still knows a talk started before #140, named with the repo in a one-repo project', async () => {
    const { runner, service, store, folder } = talkSetup()
    try {
      runner.add({ id: 'eeeeeee1', name: 'hecaton-app-web-12-talk', status: 'idle' })
      await store.addTalk('app', {
        sessionId: 'eeeeeee1',
        name: 'hecaton-app-web-12-talk',
        issueKey: KEY,
        startedAt: 1,
        model: null,
        effort: null
      })
      await service.refresh()
      expect(service.view('app').agents).toMatchObject([
        { sessionId: 'eeeeeee1', label: 'Talk #12', talkAbout: KEY }
      ])
      // Talk about it opens it, and starts nothing.
      expect((await service.talk('app', KEY)).sessionId).toBe('eeeeeee1')
      expect(runner.started).toEqual([])
      await service.stopSession('app', 'eeeeeee1')
      expect(runner.sessions[0]?.status).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a new talk when its session was removed outside the app', async () => {
    const { runner, service, store, folder } = talkSetup()
    try {
      const { sessionId: first } = await service.talk('app', KEY)
      await runner.remove(first ?? '')
      const { sessionId: second } = await service.talk('app', KEY)
      expect(second).not.toBe(first)
      expect(runner.started).toHaveLength(2)
      expect(store.talks('app').map((talk) => talk.sessionId)).toEqual([second])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('never lists or acts on a session the record does not name, nor a chat a record names', async () => {
    const { runner, service, store, folder } = talkSetup()
    try {
      runner.add({ id: 'eeeeeee1', name: 'hecaton-app-web-12-talk', status: 'idle' })
      runner.add({ id: 'eeeeeee2', name: 'hecaton-app-chat-1', status: 'idle' })
      await store.addTalk('app', {
        sessionId: 'eeeeeee2',
        name: 'hecaton-app-chat-1',
        issueKey: 'o/web#13',
        startedAt: 1,
        model: null,
        effort: null
      })
      await service.refresh()
      expect(service.view('app').agents).toMatchObject([
        { sessionId: 'eeeeeee2', label: 'Chat 1', canRename: true }
      ])
      expect(service.view('app').agents[0]?.talkAbout).toBeUndefined()
      await expect(service.stopSession('app', 'eeeeeee1')).rejects.toThrow('No chat eeeeeee1')

      // Talk about it on that issue starts a real talk, and never opens the chat.
      await store.setChatName('app', 'eeeeeee2', 'Mine')
      const { sessionId } = await service.talk('app', 'o/web#13')
      expect(sessionId).not.toBe('eeeeeee2')
      expect(sessionId).not.toBeNull()
      expect(runner.started).toEqual([
        { name: 'hecaton-app-13-talk', cwd: '/code/app', kickoff: talkPrompt('o/web#13') }
      ])
      expect(store.talks('app')).toMatchObject([{ sessionId, issueKey: 'o/web#13' }])
      // Only the talk record went: the chat keeps its own.
      expect(store.chatName('app', 'eeeeeee2')).toBe('Mine')
      // Sorted by session: hecaton-app-13-talk comes before hecaton-app-chat-1.
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual(['Talk #13', 'Mine'])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('refuses an issue that is not in one of the project repos', async () => {
    const { runner, service, folder } = talkSetup()
    try {
      await expect(service.talk('app', 'o/other#12')).rejects.toThrow('No issue o/other#12')
      await expect(service.talk('app', 'Mirror figure')).rejects.toThrow('No issue')
      await expect(service.talk('web', KEY)).rejects.toThrow('No project web')
      expect(runner.started).toEqual([])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('asks to trust the folder as for a chat, and starts the talk when that ends', async () => {
    const { runner, pty, service, folder } = talkSetup()
    try {
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      const result = await service.talk('app', KEY)
      expect(result.sessionId).toBeNull()
      expect(service.view('app').trust).toEqual({
        folder: '/code/app',
        terminalId: result.trustTerminalId,
        talk: KEY,
        role: null
      })

      // Start talk before trusting: the prompt stays.
      await service.talk('app', KEY)
      expect(service.view('app').error).toBe(
        'Claude Code does not trust /code/app yet. Choose Yes in the terminal, then press Start talk.'
      )

      runner.untrusted.delete('/code/app')
      pty.started[0]?.exit({ exitCode: 0, signal: null })
      await vi.waitFor(() =>
        expect(service.view('app').agents).toMatchObject([{ label: 'Talk #12' }])
      )
      expect(runner.started).toEqual([
        { name: 'hecaton-app-12-talk', cwd: '/code/app', kickoff: talkPrompt(KEY) }
      ])
      expect(service.view('app').trust).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('names the button the trust box shows when a chat is the one waiting', async () => {
    const { runner, service, folder } = talkSetup()
    try {
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      await service.newChat('app')
      await service.talk('app', KEY)
      expect(service.view('app').trust?.talk).toBeNull()
      expect(service.view('app').error).toBe(
        'Claude Code does not trust /code/app yet. Choose Yes in the terminal, then press Start chat.'
      )
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('says how to be asked again when the trust prompt ends without trusting', async () => {
    const { runner, pty, service, folder } = talkSetup()
    try {
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      await service.talk('app', KEY)
      pty.started[0]?.exit({ exitCode: 1, signal: null })
      await vi.waitFor(() =>
        expect(service.view('app').error).toBe(
          'Claude Code still does not trust /code/app. Choose Talk about it on the issue, to be asked again.'
        )
      )
      expect(runner.started).toEqual([])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService: Explain on a running team (#305)', () => {
  const KEY = 'o/web#3'

  function explainSetup({
    repos = 1,
    teams = [] as PairAgentsSource[]
  }: { repos?: number; teams?: PairAgentsSource[] } = {}) {
    const folder = tempFolder('hecaton-explain-')
    const agentsDir = join(folder.path, 'agents')
    const teamDir = (projectId: string, pairId: string) =>
      join(folder.path, 'teams', projectId, pairId)
    const list = { teams }
    const options = (store: RoleAgentStore): Partial<AgentServiceOptions> => ({
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              baseFolder: '/code/app',
              repos: [
                { owner: 'o', name: 'web', path: '/code/app/web', folder: 'web' },
                { owner: 'o', name: 'lib', path: '/code/app/lib', folder: 'lib' }
              ].slice(0, repos)
            }
          : null,
      roleAgents: {
        store,
        roles: () => ({ roles: [] }),
        briefFile: (projectId, name) => join(folder.path, 'briefs', projectId, `${name}.md`)
      },
      pairAgents: () => list.teams,
      explain: {
        teamDir,
        statusFile: (projectId, pairId) => join(teamDir(projectId, pairId), 'status.json'),
        outputDir: (projectId, pairId) => join(teamDir(projectId, pairId), 'output')
      }
    })
    const store = new RoleAgentStore(agentsDir)
    const { runner, pty, terminals, service } = setup(options(store))
    const make = (store: RoleAgentStore) => setup({ runner, terminals, ...options(store) }).service
    const team = teamDir('app', 'pair-1')
    const files = { status: join(team, 'status.json'), output: join(team, 'output') }
    /** What the app wrote as an agent's output, or null when it wrote nothing. */
    const output = (agentId: string): string | null => {
      const file = join(files.output, `${agentId}.txt`)
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    }
    return { runner, pty, folder, agentsDir, store, service, make, list, team, files, output }
  }

  /** A running team on o/web#3 with a worker and a reviewer, each on a session the runner lists. */
  function runningTeam(change: Partial<PairAgentsSource> = {}): PairAgentsSource {
    return pairSource({
      issueKey: KEY,
      repo: 'o/web',
      agents: [
        pairAgent({ sessionId: 'bbbbbbb1' }),
        pairAgent({ id: 'reviewer-1', role: 'reviewer', step: 'review', sessionId: 'bbbbbbb2' }),
        // Not started yet: it has no output.
        pairAgent({ id: 'librarian-1', role: 'librarian', step: 'after', sessionId: null })
      ],
      ...change
    })
  }

  function teamSessions(runner: FakeSessionRunner): void {
    runner.add({ id: 'bbbbbbb1', name: 'hecaton-app-3-worker', status: 'idle' })
    runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-3-reviewer', status: 'idle' })
    runner.output.set('bbbbbbb1', '\x1b[1m> \x1b[0mOpened PR #12.\r\n')
    runner.output.set('bbbbbbb2', '\x1b]0;claude\x07Waiting for checks.\n')
  }

  it('starts an explainer that reads the team, on your default model, and opens the same one on the next click', async () => {
    const { runner, service, store, folder, team, files, output } = explainSetup({
      teams: [runningTeam()]
    })
    try {
      teamSessions(runner)
      await service.selectProject('app')
      await service.refresh()
      expect(service.view('app').pairs[0]?.canExplain).toBe(true)

      const first = await service.explain('app', 'pair-1')
      expect(first.sessionId).not.toBeNull()
      expect(runner.started).toEqual([
        {
          name: 'hecaton-app-3-explain',
          cwd: '/code/app',
          kickoff: explainPrompt(KEY, files),
          // It reads the team's folder with no permission prompt.
          allowedTools: [folderReadRule(team)]
        }
      ])
      // Each started agent's recent output, escape codes taken out, written before it started.
      expect(output('worker-1')).toBe('> Opened PR #12.\n')
      expect(output('reviewer-1')).toBe('Waiting for checks.\n')
      expect(output('librarian-1')).toBeNull()

      // Listed with the chats, as a Generalist on your default model.
      expect(service.view('app').agents).toMatchObject([
        {
          sessionId: first.sessionId,
          label: 'Explain #3',
          what: 'Explain #3',
          emblem: { id: 'generalist', letter: null, title: 'Generalist' },
          canRename: false,
          canChangeModel: true,
          asked: { model: null, effort: null },
          badge: 'working'
        }
      ])
      expect(store.explainers('app')).toMatchObject([
        {
          sessionId: first.sessionId,
          name: 'hecaton-app-3-explain',
          pairId: 'pair-1',
          issueKey: KEY
        }
      ])

      // The next click opens the same session and starts nothing, with the output written again.
      runner.output.set('bbbbbbb1', 'Pushed abc1234.\n')
      expect(await service.explain('app', 'pair-1')).toEqual({
        sessionId: first.sessionId,
        trustTerminalId: null
      })
      expect(runner.started).toHaveLength(1)
      expect(output('worker-1')).toBe('Pushed abc1234.\n')
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts one explainer for two clicks at once', async () => {
    const { runner, service, folder } = explainSetup({ teams: [runningTeam()] })
    try {
      teamSessions(runner)
      const [one, two] = await Promise.all([
        service.explain('app', 'pair-1'),
        service.explain('app', 'pair-1')
      ])
      expect(one.sessionId).toBe(two.sessionId)
      expect(runner.started).toHaveLength(1)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('names the repo when the project has several, and gives each team its own', async () => {
    const { runner, service, folder } = explainSetup({
      repos: 2,
      teams: [
        runningTeam({ agents: [] }),
        runningTeam({ pairId: 'pair-2', issueKey: 'o/lib#7', repo: 'o/lib', issueNumber: 7 })
      ]
    })
    try {
      teamSessions(runner)
      await service.explain('app', 'pair-1')
      await service.explain('app', 'pair-2')
      expect(runner.started.map((start) => start.name)).toEqual([
        'hecaton-app-web-3-explain',
        'hecaton-app-lib-7-explain'
      ])
      expect(service.view('app').agents.map((agent) => agent.label)).toEqual([
        'Explain lib#7',
        'Explain web#3'
      ])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('offers Explain on a starting or running team only, and refuses any other', async () => {
    const { service, list, folder } = explainSetup()
    try {
      const statuses = ['starting', 'running', 'merged', 'done'] as const
      list.teams = statuses.map((status, n) =>
        runningTeam({
          pairId: `pair-${n + 1}`,
          issueNumber: n + 1,
          status,
          // Starting: no agent has a session yet.
          ...(status === 'starting' ? { agents: [] } : {})
        })
      )
      const outputOf = (pairId: string) => join(folder.path, 'teams', 'app', pairId, 'output')
      expect(service.view('app').pairs.map((pair) => [pair.status, pair.canExplain])).toEqual([
        ['starting', true],
        ['running', true],
        ['merged', false],
        ['done', false]
      ])
      await expect(service.explain('app', 'pair-3')).rejects.toThrow(
        'Only a running team can be explained.'
      )
      await expect(service.explain('app', 'pair-4')).rejects.toThrow(
        'Only a running team can be explained.'
      )
      // A stopped team is no longer listed with the agents.
      await expect(service.explain('app', 'pair-9')).rejects.toThrow('No team pair-9')
      await expect(service.explain('web', 'pair-1')).rejects.toThrow('No project web')
      // Nothing is written for a team it refuses.
      expect(existsSync(outputOf('pair-3'))).toBe(false)
      expect(existsSync(outputOf('pair-4'))).toBe(false)

      // A starting team with no agent started yet: its output folder is there, empty.
      await service.explain('app', 'pair-1')
      expect(readdirSync(outputOf('pair-1'))).toEqual([])
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('stops, restarts, changes model and removes like a talk, and the team can then have a new one', async () => {
    const { runner, service, store, folder, team, files } = explainSetup({
      teams: [runningTeam()]
    })
    try {
      teamSessions(runner)
      await service.selectProject('app')
      const id = (await service.explain('app', 'pair-1')).sessionId ?? ''

      await service.stopSession('app', id)
      expect(service.view('app').agents).toEqual([])
      expect(service.view('app').stoppedAgents).toMatchObject([
        { sessionId: id, label: 'Explain #3', stopped: true }
      ])
      // A stopped explainer is still the team's.
      expect((await service.explain('app', 'pair-1')).sessionId).toBe(id)
      await service.resumeSession('app', id)
      expect(service.view('app').agents).toMatchObject([{ sessionId: id, label: 'Explain #3' }])

      // A model change gives it a new session on the same conversation, with its Read rule again.
      runner.update(id, { status: 'idle' })
      await service.changeModel('app', id, { model: 'sonnet', effort: null })
      const second = runner.sessions.find((session) => session.name.endsWith('-explain'))?.id ?? ''
      expect(second).not.toBe(id)
      expect(runner.started.at(-1)).toEqual({
        name: 'hecaton-app-3-explain',
        cwd: '/code/app',
        resume: `${id}-uuid`,
        allowedTools: [folderReadRule(team)],
        model: 'sonnet'
      })
      expect(service.view('app').agents).toMatchObject([
        { sessionId: second, label: 'Explain #3', asked: { model: 'sonnet', effort: null } }
      ])
      expect((await service.explain('app', 'pair-1')).sessionId).toBe(second)

      await service.removeSession('app', second)
      expect(store.explainers('app')).toEqual([])
      const third = await service.explain('app', 'pair-1')
      expect(third.sessionId).not.toBe(second)
      expect(runner.started.at(-1)?.kickoff).toBe(explainPrompt(KEY, files))
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('lists the explainer again after the app restarts, and opens it from there', async () => {
    const { runner, service, agentsDir, folder, make } = explainSetup({ teams: [runningTeam()] })
    try {
      teamSessions(runner)
      const { sessionId } = await service.explain('app', 'pair-1')
      service.stop()

      const store = new RoleAgentStore(agentsDir)
      await store.load('app')
      const again = make(store)
      await again.refresh()
      expect(again.view('app').agents).toMatchObject([{ sessionId, label: 'Explain #3' }])
      expect((await again.explain('app', 'pair-1')).sessionId).toBe(sessionId)
      expect(runner.started).toHaveLength(1)
      again.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('starts a new explainer when its session was removed outside the app, and never opens a chat its record names', async () => {
    const { runner, service, store, folder } = explainSetup({ teams: [runningTeam()] })
    try {
      teamSessions(runner)
      const { sessionId: first } = await service.explain('app', 'pair-1')
      await runner.remove(first ?? '')
      const { sessionId: second } = await service.explain('app', 'pair-1')
      expect(second).not.toBe(first)
      expect(store.explainers('app').map((record) => record.sessionId)).toEqual([second])

      runner.add({ id: 'eeeeeee2', name: 'hecaton-app-chat-1', status: 'idle' })
      await store.addExplainer('app', {
        sessionId: 'eeeeeee2',
        name: 'hecaton-app-chat-1',
        pairId: 'pair-1',
        issueKey: KEY,
        startedAt: 1,
        model: null,
        effort: null
      })
      await service.refresh()
      expect(service.view('app').agents.map((agent) => agent.label)).toContain('Chat 1')
      const { sessionId: third } = await service.explain('app', 'pair-1')
      expect(third).not.toBe('eeeeeee2')
      expect(runner.started).toHaveLength(3)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it("says in an agent's output file why its output could not be read", async () => {
    const { runner, service, folder, output } = explainSetup({ teams: [runningTeam()] })
    try {
      // The worker's session is gone: claude logs fails for it.
      runner.add({ id: 'bbbbbbb2', name: 'hecaton-app-3-reviewer', status: 'idle' })
      await service.explain('app', 'pair-1')
      expect(output('worker-1')).toBe(
        'The app could not read the output of worker-1: No background session bbbbbbb1\n'
      )
      expect(output('reviewer-1')).toBe('')
      expect(runner.started).toHaveLength(1)
      service.stop()
    } finally {
      folder.cleanup()
    }
  })

  it('asks to trust the folder as for a chat, and starts the explainer when that ends', async () => {
    const { runner, pty, service, folder, files } = explainSetup({ teams: [runningTeam()] })
    try {
      teamSessions(runner)
      runner.untrusted.add('/code/app')
      await service.selectProject('app')
      const result = await service.explain('app', 'pair-1')
      expect(result.sessionId).toBeNull()
      expect(service.view('app').trust).toEqual({
        folder: '/code/app',
        terminalId: result.trustTerminalId,
        talk: null,
        role: null,
        explain: 'pair-1'
      })

      // Explain again before trusting: the prompt stays.
      await service.explain('app', 'pair-1')
      expect(service.view('app').error).toBe(
        'Claude Code does not trust /code/app yet. Choose Yes in the terminal, then press Start explainer.'
      )

      runner.untrusted.delete('/code/app')
      pty.started[0]?.exit({ exitCode: 0, signal: null })
      await vi.waitFor(() =>
        expect(service.view('app').agents).toMatchObject([{ label: 'Explain #3' }])
      )
      expect(runner.started.map((start) => start.kickoff)).toEqual([explainPrompt(KEY, files)])
      expect(service.view('app').trust).toBeNull()
      service.stop()
    } finally {
      folder.cleanup()
    }
  })
})

describe('AgentService, when listing sessions fails (#110)', () => {
  const timedOut = (n: number): Error =>
    new Error(`claude agents --json --all timed out after 15000 ms (${n})`)

  async function failListings(runner: FakeSessionRunner, service: AgentService, n: number) {
    for (let i = 1; i <= n; i++) {
      vi.spyOn(runner, 'list').mockRejectedValueOnce(timedOut(i))
      await service.refresh()
    }
  }

  it('shows nothing for one or two failed listings in a row, and the message on the third', async () => {
    const { runner, service } = setup()
    await service.selectProject('app')
    await failListings(runner, service, 2)
    expect(service.view('app').error).toBeNull()

    vi.spyOn(runner, 'list').mockRejectedValueOnce(timedOut(3))
    await service.refresh()
    expect(service.view('app').error).toBe(`Could not list sessions: ${timedOut(3).message}`)
  })

  it('clears the message as soon as a listing works', async () => {
    const { runner, service, onChange } = setup()
    await service.selectProject('app')
    await failListings(runner, service, 3)
    expect(service.view('app').error).not.toBeNull()

    await service.refresh()
    expect(service.view('app').error).toBeNull()
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ error: null }))
  })

  it('counts again from zero after a listing works', async () => {
    const { runner, service } = setup()
    await service.selectProject('app')
    await failListings(runner, service, 2)
    await service.refresh()
    await failListings(runner, service, 2)
    expect(service.view('app').error).toBeNull()
  })

  it('keeps showing a listing that keeps failing, with the latest reason', async () => {
    const { runner, service } = setup()
    await service.selectProject('app')
    await failListings(runner, service, 6)
    expect(service.view('app').error).toBe(`Could not list sessions: ${timedOut(6).message}`)
  })

  it('leaves other messages alone when a listing works', async () => {
    const { runner, service } = setup()
    await service.selectProject('app')
    vi.spyOn(runner, 'start').mockRejectedValueOnce(new Error('claude is missing'))
    await expect(service.newChat('app')).rejects.toThrow('claude is missing')

    await service.refresh()
    expect(service.view('app').error).toBe('The chat could not start: claude is missing')
  })
})

describe('Done (#150)', () => {
  function doneSetup(folder: string, runner = new FakeSessionRunner()) {
    const clock = { now: 1_000 }
    const store = new RoleAgentStore(join(folder, 'agents'))
    const pair = (pairId: string, issueNumber: number, endedAt: number) =>
      pairSource({
        pairId,
        issueKey: `o/app#${issueNumber}`,
        issueNumber,
        branch: null,
        status: 'done',
        endedAt
      })
    const { service } = setup({
      runner,
      projectIds: () => ['app'],
      now: () => clock.now,
      pairAgents: () => [pair('pair-1', 3, 2_500), pair('pair-2', 4, 500)],
      roleAgents: { store, roles: () => ({ roles: [] }), briefFile: () => '' }
    })
    return { runner, service, store, clock }
  }

  it('lists stopped chats and done pairs in one list, the one that finished last first (#170)', async () => {
    const folder = tempFolder('hecaton-done-')
    try {
      const { runner, service, store, clock } = doneSetup(folder.path)
      await store.load('app')
      await service.selectProject('app')
      const one = (await service.newChat('app')).sessionId ?? ''
      const two = (await service.newChat('app')).sessionId ?? ''
      // Stopped while the app was closed: no stop time, so its start orders it.
      runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-9', status: null, startedAt: 800 })
      await service.refresh()

      clock.now = 3_000
      await service.stopSession('app', two)
      clock.now = 2_000
      await service.stopSession('app', one)

      expect(service.view('app').done).toEqual([
        { kind: 'agent', sessionId: two },
        { kind: 'pair', pairId: 'pair-1' },
        { kind: 'agent', sessionId: one },
        { kind: 'agent', sessionId: 'aaaaaaa1' },
        { kind: 'pair', pairId: 'pair-2' }
      ])
      expect(Object.fromEntries(store.stopTimes('app'))).toEqual({ [one]: 2_000, [two]: 3_000 })
      // Written to agents/app.json, so no write comes after the folder is removed (#333).
      await vi.waitFor(() =>
        expect(
          JSON.parse(readFileSync(join(folder.path, 'agents', 'app.json'), 'utf8')).stopped
        ).toEqual([
          { sessionId: one, at: 2_000 },
          { sessionId: two, at: 3_000 }
        ])
      )
    } finally {
      folder.cleanup()
    }
  })

  it('keeps a stop time across a restart of the app, clears it on Restart and forgets it on Remove', async () => {
    const folder = tempFolder('hecaton-done-')
    try {
      const first = doneSetup(folder.path)
      await first.store.load('app')
      await first.service.selectProject('app')
      const one = (await first.service.newChat('app')).sessionId ?? ''
      const two = (await first.service.newChat('app')).sessionId ?? ''
      first.clock.now = 5_000
      await first.service.stopSession('app', one)
      await first.service.stopSession('app', two)
      // Written to agents/app.json.
      await vi.waitFor(() =>
        expect(
          JSON.parse(readFileSync(join(folder.path, 'agents', 'app.json'), 'utf8')).stopped
        ).toEqual([
          { sessionId: one, at: 5_000 },
          { sessionId: two, at: 5_000 }
        ])
      )

      // The app restarts: the same sessions, a new service and store.
      const again = doneSetup(folder.path, first.runner)
      await again.store.load('app')
      again.clock.now = 9_000
      await again.service.selectProject('app')
      await again.service.refresh()
      expect([...again.store.stopTimes('app')]).toEqual([
        [one, 5_000],
        [two, 5_000]
      ])

      // Restart: running again, so no longer done.
      await again.service.resumeSession('app', one)
      expect(again.store.stopTimes('app').has(one)).toBe(false)
      first.runner.update(one, { status: 'idle' })
      await again.service.refresh()
      expect(again.store.stopTimes('app').has(one)).toBe(false)
      // Stopped again: a new time.
      await again.service.stopSession('app', one)
      expect(again.store.stopTimes('app').get(one)).toBe(9_000)

      await again.service.removeSession('app', two)
      expect([...again.store.stopTimes('app')]).toEqual([[one, 9_000]])
      await vi.waitFor(() =>
        expect(
          JSON.parse(readFileSync(join(folder.path, 'agents', 'app.json'), 'utf8')).stopped
        ).toEqual([{ sessionId: one, at: 9_000 }])
      )
    } finally {
      folder.cleanup()
    }
  })

  it('reads the record of a project not loaded yet before it keeps a stop time', async () => {
    const folder = tempFolder('hecaton-done-')
    try {
      const { runner, service, store, clock } = doneSetup(folder.path)
      runner.add({ id: 'aaaaaaa1', name: 'hecaton-app-chat-1', status: 'idle' })
      await service.refresh()
      runner.update('aaaaaaa1', { status: null })
      clock.now = 4_000
      await service.refresh()
      await vi.waitFor(() => expect(store.stopTimes('app').get('aaaaaaa1')).toBe(4_000))
    } finally {
      folder.cleanup()
    }
  })
})
