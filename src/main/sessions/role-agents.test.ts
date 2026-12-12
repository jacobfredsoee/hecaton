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
