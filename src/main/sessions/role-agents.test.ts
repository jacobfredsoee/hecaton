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
  startedAt: 1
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
})
