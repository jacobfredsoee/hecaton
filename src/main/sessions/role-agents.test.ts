import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { RoleAgentStore } from './role-agents'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-role-store-')
})
afterEach(() => dir.cleanup())

const record = {
  sessionId: 'a1',
  name: 'hecaton-app-planner-1',
  role: 'planner',
  title: 'Planner',
  n: 1,
  startedAt: 1,
  model: null,
  effort: null
}

describe('RoleAgentStore', () => {
  it('keeps the role agents across a new store, as after a restart, and forgets removed ones', async () => {
    const agents = join(dir.path, 'agents')
    await new RoleAgentStore(agents).add('app', record)
    const again = new RoleAgentStore(agents)
    expect(await again.load('app')).toEqual([record])
    await again.remove('app', 'a1')
    expect(await new RoleAgentStore(agents).load('app')).toEqual([])
  })

  it('sets an unreadable file aside and says so', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    writeFileSync(join(agents, 'app.json'), '{ broken')
    const reports: string[] = []
    expect(
      await new RoleAgentStore(agents, (message) => reports.push(message)).load('app')
    ).toEqual([])
    expect(reports).toEqual([expect.stringMatching(/^app\.json could not be read/)])
    expect(readdirSync(agents).some((name) => name.includes('.broken-'))).toBe(true)
  })

  it('reads a file from before models and efforts as agents on your default (#39, #103)', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    const old = { ...record } as Partial<typeof record>
    delete old.model
    delete old.effort
    writeFileSync(
      join(agents, 'app.json'),
      JSON.stringify({ version: 1, agents: [old], chats: [{ sessionId: 'c1', model: 'opus' }] })
    )
    const store = new RoleAgentStore(agents)
    expect(await store.load('app')).toEqual([record])
    expect(store.chatChoice('app', 'c1')).toEqual({ model: 'opus', effort: null })
  })

  it('remembers the model and effort of a chat and of a role agent restarted on others', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.add('app', record)
    await store.setChatChoice('app', 'c1', { model: 'opus', effort: null })
    await store.setChatChoice('app', 'c2', { model: null, effort: 'high' })
    await store.replace('app', 'a1', 'a2', { model: 'sonnet', effort: 'low' })
    const again = new RoleAgentStore(agents)
    expect(await again.load('app')).toEqual([
      { ...record, sessionId: 'a2', model: 'sonnet', effort: 'low' }
    ])
    expect(again.chatChoice('app', 'c1')).toEqual({ model: 'opus', effort: null })
    expect(again.chatChoice('app', 'c2')).toEqual({ model: null, effort: 'high' })
    await again.setChatChoice('app', 'c1', { model: null, effort: null })
    expect(again.chatChoice('app', 'c1')).toEqual({ model: null, effort: null })
  })
})

describe('RoleAgentStore: the name you give a chat (#115)', () => {
  it('saves it trimmed, on one line, cut at 60 characters, and forgets it when saved empty', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.load('app')
    expect(store.chatName('app', 'c1')).toBeNull()

    expect(await store.setChatName('app', 'c1', '  Mirror figure  ')).toBe('Mirror figure')
    expect(store.chatName('app', 'c1')).toBe('Mirror figure')
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.chatName('app', 'c1')).toBe('Mirror figure')

    expect(await store.setChatName('app', 'c1', 'two\nlines\r\n\tand a tab')).toBe(
      'two lines and a tab'
    )
    const long = `${'a'.repeat(59)}bc`
    expect(await store.setChatName('app', 'c1', long)).toBe(`${'a'.repeat(59)}b`)
    // Characters as you see them: an emoji, even one joined from several, is never cut in half.
    expect(await store.setChatName('app', 'c1', `${'a'.repeat(59)}😀😀`)).toBe(
      `${'a'.repeat(59)}😀`
    )
    expect(await store.setChatName('app', 'c1', `${'a'.repeat(59)}👨‍👩‍👧😀`)).toBe(
      `${'a'.repeat(59)}👨‍👩‍👧`
    )

    expect(await store.setChatName('app', 'c1', '   ')).toBeNull()
    expect(store.chatName('app', 'c1')).toBeNull()
    const emptied = new RoleAgentStore(agents)
    await emptied.load('app')
    expect(emptied.chatName('app', 'c1')).toBeNull()
  })

  it('keeps the name, the model and the effort of a chat apart, and all across a model change', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    const none = { model: null, effort: null }
    await store.setChatName('app', 'c1', 'Mirror figure')
    await store.setChatChoice('app', 'c1', { model: 'opus', effort: 'high' })
    await store.setChatChoice('app', 'c1', none)
    expect(store.chatName('app', 'c1')).toBe('Mirror figure')
    await store.setChatChoice('app', 'c1', { model: 'opus', effort: 'high' })
    await store.setChatName('app', 'c1', '')
    expect(store.chatChoice('app', 'c1')).toEqual({ model: 'opus', effort: 'high' })

    await store.setChatName('app', 'c1', 'Mirror figure')
    // Restarted on another model and effort: a new session id, the same name.
    await store.replaceChat('app', 'c1', 'c2', { model: 'sonnet', effort: 'low' })
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.chatName('app', 'c2')).toBe('Mirror figure')
    expect(again.chatChoice('app', 'c2')).toEqual({ model: 'sonnet', effort: 'low' })
    expect(again.chatName('app', 'c1')).toBeNull()
    expect(again.chatChoice('app', 'c1')).toEqual(none)
  })

  it('forgets the name of a removed chat', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.setChatName('app', 'c1', 'Mirror figure')
    await store.setChatName('app', 'c2', 'Other')
    await store.remove('app', 'c1')
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.chatName('app', 'c1')).toBeNull()
    expect(again.chatName('app', 'c2')).toBe('Other')
  })

  it('reads a file from before chats named themselves (#144): no key and no name of their own', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    writeFileSync(
      join(agents, 'app.json'),
      JSON.stringify({ version: 1, agents: [], chats: [{ sessionId: 'c1', name: 'Mine' }] })
    )
    const store = new RoleAgentStore(agents)
    await store.load('app')
    expect(store.chatName('app', 'c1')).toBe('Mine')
    expect(store.nameKey('app', 'c1')).toBeNull()
    expect(store.ownName('app', 'c1')).toBeNull()
  })

  it('reads a file from before chat names and efforts, with the model of each chat', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    writeFileSync(
      join(agents, 'app.json'),
      JSON.stringify({ version: 1, agents: [], chats: [{ sessionId: 'c1', model: 'opus' }] })
    )
    const store = new RoleAgentStore(agents)
    await store.load('app')
    expect(store.chatChoice('app', 'c1')).toEqual({ model: 'opus', effort: null })
    expect(store.chatName('app', 'c1')).toBeNull()
  })

  describe('stop times (#150)', () => {
    const times = (entries: [string, number][]) => new Map(entries)

    it('keeps when chats and role agents stopped across a new store, as after a restart', async () => {
      const agents = join(dir.path, 'agents')
      const store = new RoleAgentStore(agents)
      expect(store.isLoaded('app')).toBe(false)
      expect(store.stopTimes('app').size).toBe(0)
      await store.add('app', record)
      await store.setStopTimes(
        'app',
        times([
          ['a1', 5],
          ['c1', 7]
        ])
      )
      const again = new RoleAgentStore(agents)
      await again.load('app')
      expect([...again.stopTimes('app')]).toEqual([
        ['a1', 5],
        ['c1', 7]
      ])
    })

    it('knows new times at once, before the file is written', async () => {
      const store = new RoleAgentStore(join(dir.path, 'agents'))
      await store.load('app')
      const written = store.setStopTimes('app', times([['c1', 7]]))
      expect(store.stopTimes('app').get('c1')).toBe(7)
      await written
    })

    it('refuses times for a project that is not loaded', async () => {
      const store = new RoleAgentStore(join(dir.path, 'agents'))
      await expect(store.setStopTimes('app', times([['c1', 7]]))).rejects.toThrow(/not loaded/)
    })

    it('forgets the time on Remove and on Restart', async () => {
      const agents = join(dir.path, 'agents')
      const store = new RoleAgentStore(agents)
      await store.add('app', record)
      await store.setStopTimes(
        'app',
        times([
          ['a1', 5],
          ['c1', 7],
          ['c2', 9]
        ])
      )
      await store.remove('app', 'a1')
      await store.forgetStop('app', 'c1')
      const again = new RoleAgentStore(agents)
      await again.load('app')
      expect([...again.stopTimes('app')]).toEqual([['c2', 9]])
    })

    it('forgets the old session’s time when one is restarted on another model', async () => {
      const store = new RoleAgentStore(join(dir.path, 'agents'))
      await store.add('app', record)
      await store.setStopTimes(
        'app',
        times([
          ['a1', 5],
          ['c1', 7]
        ])
      )
      await store.replace('app', 'a1', 'a2', { model: 'opus', effort: null })
      await store.replaceChat('app', 'c1', 'c2', { model: 'opus', effort: null })
      expect(store.stopTimes('app').size).toBe(0)
    })

    it('reads a project once when two loads overlap, so the second never undoes a change', async () => {
      const agents = join(dir.path, 'agents')
      await new RoleAgentStore(agents).add('app', record)
      const store = new RoleAgentStore(agents)
      const first = store.load('app')
      const second = store.load('app')
      expect(await first).toBe(await second)
      await store.setStopTimes('app', times([['a1', 5]]))
      await store.load('app')
      expect(store.stopTimes('app').get('a1')).toBe(5)
    })

    it('writes one at a time, so the file ends with the last change', async () => {
      const agents = join(dir.path, 'agents')
      const store = new RoleAgentStore(agents)
      await store.load('app')
      await Promise.all(
        Array.from({ length: 20 }, (_, i) => store.setStopTimes('app', times([['c1', i]])))
      )
      const again = new RoleAgentStore(agents)
      await again.load('app')
      expect(again.stopTimes('app').get('c1')).toBe(19)
    })

    it('reads a file from before stop times with none', async () => {
      const agents = join(dir.path, 'agents')
      mkdirSync(agents)
      writeFileSync(join(agents, 'app.json'), JSON.stringify({ version: 1, agents: [record] }))
      const store = new RoleAgentStore(agents)
      expect(await store.load('app')).toEqual([record])
      expect(store.stopTimes('app').size).toBe(0)
    })
  })
})

describe('RoleAgentStore: the name a chat gives itself (#144)', () => {
  const KEY = '0123456789abcdef0123456789abcdef'

  it('stores it trimmed, on one line, cut at 60 characters, and ignores an empty one', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.load('app')
    await store.setChatKey('app', 'c1', KEY)
    expect(store.ownName('app', 'c1')).toBeNull()

    expect(await store.setOwnName('app', 'c1', '  Queue\nrelease test  ')).toBe(
      'Queue release test'
    )
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.ownName('app', 'c1')).toBe('Queue release test')
    expect(again.nameKey('app', 'c1')).toBe(KEY)

    expect(await store.setOwnName('app', 'c1', `${'b'.repeat(59)}cd`)).toBe(`${'b'.repeat(59)}c`)
    // An empty name is ignored: the one it had stays.
    expect(await store.setOwnName('app', 'c1', ' \n ')).toBe(`${'b'.repeat(59)}c`)
    expect(store.ownName('app', 'c1')).toBe(`${'b'.repeat(59)}c`)
  })

  it('keeps it apart from the name you give: neither changes the other', async () => {
    const store = new RoleAgentStore(join(dir.path, 'agents'))
    await store.setChatKey('app', 'c1', KEY)
    await store.setChatName('app', 'c1', 'Mine')
    await store.setOwnName('app', 'c1', 'Its own')
    expect(store.chatName('app', 'c1')).toBe('Mine')
    expect(store.ownName('app', 'c1')).toBe('Its own')
    // Saved empty, yours is gone and its own is still there.
    await store.setChatName('app', 'c1', '')
    expect(store.chatName('app', 'c1')).toBeNull()
    expect(store.ownName('app', 'c1')).toBe('Its own')
  })

  it('finds a chat by the key of its name file, in any loaded project', async () => {
    const store = new RoleAgentStore(join(dir.path, 'agents'))
    await store.setChatKey('app', 'c1', KEY)
    await store.setChatKey('web', 'w1', 'fedcba9876543210fedcba9876543210')
    expect(store.withKey(KEY)).toEqual({ projectId: 'app', sessionId: 'c1' })
    expect(store.withKey('fedcba9876543210fedcba9876543210')).toEqual({
      projectId: 'web',
      sessionId: 'w1'
    })
    expect(store.withKey('00000000000000000000000000000000')).toBeNull()
    await expect(store.setChatKey('app', 'c2', '../x')).rejects.toThrow('Not a chat key')
  })

  it('keeps it and the key across a model change, and forgets both on remove', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.setChatKey('app', 'c1', KEY)
    await store.setOwnName('app', 'c1', 'Queue release test')
    await store.replaceChat('app', 'c1', 'c2', { model: 'sonnet', effort: null })
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.ownName('app', 'c2')).toBe('Queue release test')
    expect(again.nameKey('app', 'c2')).toBe(KEY)
    expect(again.withKey(KEY)).toEqual({ projectId: 'app', sessionId: 'c2' })
    expect(again.ownName('app', 'c1')).toBeNull()

    await again.remove('app', 'c2')
    const removed = new RoleAgentStore(agents)
    await removed.load('app')
    expect(removed.ownName('app', 'c2')).toBeNull()
    expect(removed.nameKey('app', 'c2')).toBeNull()
    expect(removed.withKey(KEY)).toBeNull()
  })
})

describe('RoleAgentStore: the name every other agent gives itself (#532)', () => {
  const KEYS = [
    '0123456789abcdef0123456789abcdef',
    'fedcba9876543210fedcba9876543210',
    'aaaaaaaabbbbbbbbccccccccdddddddd'
  ]
  const talk = {
    sessionId: 't1',
    name: 'hecaton-app-12-talk',
    issueKey: 'o/app#12',
    startedAt: 1,
    model: null,
    effort: null
  }
  const explainer = {
    sessionId: 'e1',
    name: 'hecaton-app-3-explain',
    pairId: 'pair-1',
    issueKey: 'o/app#3',
    startedAt: 1,
    model: null,
    effort: null
  }

  it('keeps the key and own name of an agent from the bar, a talk and an explainer with each record', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.add('app', { ...record, key: KEYS[0] })
    await store.addTalk('app', { ...talk, key: KEYS[1] })
    await store.addExplainer('app', { ...explainer, key: KEYS[2] })
    expect(store.withKey(KEYS[1] ?? '')).toEqual({ projectId: 'app', sessionId: 't1' })

    expect(await store.setOwnName('app', 'a1', '  Plan the\nqueue  ')).toBe('Plan the queue')
    expect(await store.setOwnName('app', 't1', 'Retry design')).toBe('Retry design')
    expect(await store.setOwnName('app', 'e1', 'Where it stands')).toBe('Where it stands')
    // An empty one is ignored.
    expect(await store.setOwnName('app', 't1', '   ')).toBe('Retry design')

    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.list('app')).toEqual([{ ...record, key: KEYS[0], ownName: 'Plan the queue' }])
    expect(again.talks('app')).toEqual([{ ...talk, key: KEYS[1], ownName: 'Retry design' }])
    expect(again.explainers('app')).toEqual([
      { ...explainer, key: KEYS[2], ownName: 'Where it stands' }
    ])
    expect(again.nameKey('app', 'e1')).toBe(KEYS[2])
    expect(again.ownName('app', 'a1')).toBe('Plan the queue')
  })

  it('carries both across a model change, and forgets both on remove', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.add('app', { ...record, key: KEYS[0], ownName: 'Plan the queue' })
    await store.addTalk('app', { ...talk, key: KEYS[1], ownName: 'Retry design' })
    await store.addExplainer('app', { ...explainer, key: KEYS[2], ownName: 'Where it stands' })
    await store.replace('app', 'a1', 'a2', { model: 'opus', effort: null })
    await store.replaceTalk('app', 't1', 't2', { model: 'opus', effort: null })
    await store.replaceExplainer('app', 'e1', 'e2', { model: 'opus', effort: null })
    expect(['a2', 't2', 'e2'].map((id) => store.ownName('app', id))).toEqual([
      'Plan the queue',
      'Retry design',
      'Where it stands'
    ])
    expect(store.withKey(KEYS[1] ?? '')).toEqual({ projectId: 'app', sessionId: 't2' })

    for (const id of ['a2', 't2', 'e2']) await store.remove('app', id)
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(KEYS.map((key) => again.withKey(key))).toEqual([null, null, null])
  })

  it('reads records from before agents named themselves: no key and no name of their own', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    writeFileSync(
      join(agents, 'app.json'),
      JSON.stringify({ version: 1, agents: [record], talks: [talk], explainers: [explainer] })
    )
    const store = new RoleAgentStore(agents)
    await store.load('app')
    expect(['a1', 't1', 'e1'].map((id) => store.nameKey('app', id))).toEqual([null, null, null])
    expect(['a1', 't1', 'e1'].map((id) => store.ownName('app', id))).toEqual([null, null, null])
  })
})

describe('RoleAgentStore: the explainers of teams (#305)', () => {
  const explainer = {
    sessionId: 'e1',
    name: 'hecaton-app-3-explain',
    pairId: 'pair-1',
    issueKey: 'o/app#3',
    startedAt: 1,
    model: null,
    effort: null
  }

  it('keeps one per team across a new store, as after a restart', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.addExplainer('app', explainer)
    await store.addExplainer('app', { ...explainer, sessionId: 'e2', pairId: 'pair-2' })
    // A new one for the same team takes the old one's place.
    await store.addExplainer('app', { ...explainer, sessionId: 'e3' })
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.explainers('app').map((record) => [record.pairId, record.sessionId])).toEqual([
      ['pair-2', 'e2'],
      ['pair-1', 'e3']
    ])
  })

  it('forgets one on Remove or when its session is gone, and leaves every other record alone', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.add('app', record)
    await store.addTalk('app', { ...explainer, sessionId: 't1', name: 'hecaton-app-3-talk' })
    await store.addExplainer('app', explainer)
    await store.addExplainer('app', { ...explainer, sessionId: 'e2', pairId: 'pair-2' })
    await store.remove('app', 'e1')
    expect(store.explainers('app').map((one) => one.sessionId)).toEqual(['e2'])
    await store.forgetExplainer('app', 'pair-2')
    expect(store.explainers('app')).toEqual([])
    const again = new RoleAgentStore(agents)
    expect(await again.load('app')).toEqual([record])
    expect(again.talks('app').map((talk) => talk.sessionId)).toEqual(['t1'])
    expect(again.explainers('app')).toEqual([])
  })

  it('follows one restarted on another model, and forgets the old session’s stop time', async () => {
    const agents = join(dir.path, 'agents')
    const store = new RoleAgentStore(agents)
    await store.addExplainer('app', explainer)
    await store.setStopTimes('app', new Map([['e1', 5]]))
    await store.replaceExplainer('app', 'e1', 'e2', { model: 'opus', effort: 'high' })
    const again = new RoleAgentStore(agents)
    await again.load('app')
    expect(again.explainers('app')).toEqual([
      { ...explainer, sessionId: 'e2', model: 'opus', effort: 'high' }
    ])
    expect(again.stopTimes('app').size).toBe(0)
  })

  it('reads a file from before explainers with none', async () => {
    const agents = join(dir.path, 'agents')
    mkdirSync(agents)
    writeFileSync(join(agents, 'app.json'), JSON.stringify({ version: 1, agents: [record] }))
    const store = new RoleAgentStore(agents)
    expect(await store.load('app')).toEqual([record])
    expect(store.explainers('app')).toEqual([])
  })
})
