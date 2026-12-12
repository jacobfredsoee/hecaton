import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempFolder } from '../../../test/helpers/git'
import { parseRoleFile } from '../roles/format'
import { RoleAgentStore } from './role-agents'
import { describe, expect, it, vi } from 'vitest'
import { fakePtySpawner } from '../../../test/helpers/fake-pty'
import { FakeSessionRunner } from '../../../test/helpers/fake-runner'
import { UNLISTED_GRACE_MS } from '../pairs/describe'
import { AgentService, badgeFor, chatNumber } from './agents'
import { SESSION_ENV } from './runner'
import { TerminalManager } from './terminals'

describe('badgeFor', () => {
  it.each([
    [{ status: 'busy', state: 'working', waitingFor: null }, 'working'],
    [{ status: 'idle', state: 'done', waitingFor: null }, 'idle'],
    [{ status: 'waiting', state: 'blocked', waitingFor: 'permission prompt' }, 'permission prompt'],
    [{ status: 'waiting', state: 'blocked', waitingFor: 'input' }, 'waiting: input'],
    [{ status: null, state: 'done', waitingFor: null }, 'stopped'],
    [{ status: 'hibernating', state: 'deep', waitingFor: null }, 'hibernating: deep'],
    [{ status: 'odd', state: null, waitingFor: null }, 'odd']
  ])('shows %j as %j', (session, badge) => {
    expect(badgeFor(session)).toBe(badge)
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

function setup() {
  const runner = new FakeSessionRunner()
  const pty = fakePtySpawner()
  const exits: string[] = []
  const holder: { service?: AgentService } = {}
  const terminals = new TerminalManager(pty.spawn, {
    data: () => {},
    exit: (id) => {
      exits.push(id)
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
    checkEnvironment
  })
  holder.service = service
  return { runner, pty, terminals, service, onChange, checkEnvironment, exits }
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
    expect(view.agents.map(({ label, badge, stopped }) => ({ label, badge, stopped }))).toEqual([
      { label: 'Chat 1', badge: 'idle', stopped: false },
      { label: 'Chat 2', badge: 'idle', stopped: false }
    ])
    expect(view.agents.every((agent) => agent.terminalId !== null)).toBe(true)
    expect(pty.started.map((terminal) => terminal.options)).toMatchObject([
      {
        command: 'claude',
        args: ['attach', runner.sessions[0]?.id],
        cwd: '/code/app',
        env: SESSION_ENV
      },
      {
        command: 'claude',
        args: ['attach', runner.sessions[1]?.id],
        cwd: '/code/app',
        env: SESSION_ENV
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
    expect(service.view('app').agents[0]).toMatchObject({ label: 'Chat 4', badge: 'working' })
    await service.newChat('app')
    expect(runner.started.at(-1)?.name).toBe('hecaton-app-chat-5')
    service.stop()
  })

  it('shows a stopped chat without a terminal, and resumes it on request', async () => {
    const { runner, pty, service } = setup()
    await service.selectProject('app')
    const { sessionId } = await service.newChat('app')
    await service.stopSession('app', sessionId ?? '')

    expect(service.view('app').agents[0]).toMatchObject({
      badge: 'stopped',
      terminalId: null,
      stopped: true
    })
    expect(pty.started[0]?.killed).toBe(true)

    await service.resumeSession('app', sessionId ?? '')
    expect(service.view('app').agents[0]?.terminalId).not.toBeNull()
    expect(pty.started).toHaveLength(2)
    expect(runner.sessions[0]?.status).toBeNull()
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
      terminalId: result.trustTerminalId
    })
    expect(pty.started[0]?.options).toMatchObject({
      command: 'claude',
      args: [],
      cwd: '/code/app',
      env: SESSION_ENV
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
        'Claude Code still does not trust /code/app. Choose New agent, then Chat, to be asked again.'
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
      const onChange = vi.fn()
      const startedAt = Date.now()
      const service = new AgentService({
        runner: new FakeSessionRunner(),
        terminals: new TerminalManager(fakePtySpawner().spawn, { data: () => {}, exit: () => {} }),
        project: (id) => (id === 'app' ? { id: 'app', baseFolder: '/code/app' } : null),
        onChange,
        checkEnvironment: async () => [],
        pairAgents: () => [
          {
            pairId: 'pair-1',
            issueKey: 'o/app#3',
            repo: 'o/app',
            issueNumber: 3,
            title: 'X',
            branch: 'hecaton/3-x',
            status: 'running',
            agents: [
              {
                id: 'worker-1',
                role: 'worker',
                sessionId: 'bbbbbbb1',
                startedAt,
                approvalCounts: false
              }
            ],
            createdAt: startedAt,
            events: [],
            maxRounds: 3,
            attention: null,
            merge: null,
            autoMerge: false
          }
        ]
      })
      await service.selectProject('app')
      // Until the session list has loaded, a missing session is not known to be gone.
      await vi.advanceTimersByTimeAsync(UNLISTED_GRACE_MS + 100)
      expect(service.view('app').pairs[0]?.agents[0]?.badge).toBe('working')
      await service.refresh()
      expect(service.view('app').pairs[0]?.agents[0]?.badge).toBe('session gone')
      expect(onChange.mock.lastCall?.[0].pairs[0].agents[0].badge).toBe('session gone')
      service.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it("re-sends the view when a missing session's grace ends", async () => {
    vi.useFakeTimers()
    try {
      const onChange = vi.fn()
      const startedAt = Date.now()
      const service = new AgentService({
        runner: new FakeSessionRunner(),
        terminals: new TerminalManager(fakePtySpawner().spawn, { data: () => {}, exit: () => {} }),
        project: (id) => (id === 'app' ? { id: 'app', baseFolder: '/code/app' } : null),
        onChange,
        checkEnvironment: async () => [],
        pairAgents: () => [
          {
            pairId: 'pair-1',
            issueKey: 'o/app#3',
            repo: 'o/app',
            issueNumber: 3,
            title: 'X',
            branch: 'hecaton/3-x',
            status: 'running',
            agents: [
              {
                id: 'worker-1',
                role: 'worker',
                sessionId: 'bbbbbbb1',
                startedAt,
                approvalCounts: false
              }
            ],
            createdAt: startedAt,
            events: [],
            maxRounds: 3,
            attention: null,
            merge: null,
            autoMerge: false
          }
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
        agents: [{ badge: 'session gone', stopped: false }]
      })
      service.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  describe('typeWhenIdle', () => {
    function typing() {
      const runner = new FakeSessionRunner()
      const pty = fakePtySpawner()
      const terminals = new TerminalManager(pty.spawn, { data: () => {}, exit: () => {} })
      const service = new AgentService({
        runner,
        terminals,
        project: (id) => (id === 'app' ? { id: 'app', baseFolder: '/code/app' } : null),
        onChange: () => {},
        checkEnvironment: async () => [],
        typing: { gapMs: 1, settleMs: 5, readyMs: 200, lingerMs: 1 }
      })
      return { runner, pty, service }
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
belongs-to: project
started-by: you
edits-files: false
approval-counts: false
---

You plan for {{project}} in {{baseFolder}}. The repos are {{repos}}.
`

  function roleSetup() {
    const runner = new FakeSessionRunner()
    const folder = tempFolder('hecaton-role-agents-')
    const parsed = parseRoleFile(PLANNER, 'planner.md')
    if (!parsed.ok) throw new Error(parsed.error)
    const store = new RoleAgentStore(join(folder.path, 'agents'))
    const service = new AgentService({
      runner,
      terminals: new TerminalManager(fakePtySpawner().spawn, { data: () => {}, exit: () => {} }),
      project: (id) =>
        id === 'app'
          ? {
              id: 'app',
              name: 'App',
              baseFolder: '/code/app',
              repos: [{ owner: 'o', name: 'web', path: '/code/app/web' }]
            }
          : null,
      onChange: () => {},
      checkEnvironment: async () => [],
      roleAgents: {
        store,
        roles: () => ({
          roles: [{ ...parsed.role, source: 'yours', file: 'planner.md' }],
          invalid: [{ source: 'yours', file: 'chat.md', reason: 'chat.md: "chat" is reserved.' }]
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
      const { sessionId } = await service.newRoleAgent('app', 'planner')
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
      expect(service.view('app').roleChoices).toEqual({
        roles: [{ name: 'planner', title: 'Planner', description: 'Turns ideas into issues.' }],
        invalid: [{ file: 'chat.md', reason: 'chat.md: "chat" is reserved.' }]
      })
    } finally {
      folder.cleanup()
    }
  })

  it('stops and removes a role agent like a chat, and forgets it once removed', async () => {
    const { runner, service, store, folder } = roleSetup()
    try {
      await service.selectProject('app')
      const { sessionId } = await service.newRoleAgent('app', 'planner')
      await service.stopSession('app', sessionId)
      expect(runner.sessions[0]?.status).toBeNull()
      await service.removeSession('app', sessionId)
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

  it('refuses a role that is not one of your valid roles', async () => {
    const { service, folder } = roleSetup()
    try {
      await expect(service.newRoleAgent('app', 'chat')).rejects.toThrow('No role chat')
    } finally {
      folder.cleanup()
    }
  })
})
