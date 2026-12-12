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
})
