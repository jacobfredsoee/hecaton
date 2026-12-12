import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { ensureExample, EXAMPLE_FILE } from './example'
import { loadRoles } from './loader'

let dir: { path: string; cleanup(): void }
let builtIn: string
let yours: string

beforeEach(() => {
  dir = tempFolder('hecaton-example-')
  builtIn = join(dir.path, 'resources', 'roles')
  yours = join(dir.path, 'data', 'roles')
  mkdirSync(builtIn, { recursive: true })
})
afterEach(() => dir.cleanup())

describe('ensureExample', () => {
  it('puts the example in the roles folder, where it is not loaded as a role', async () => {
    await ensureExample(yours)
    const example = readFileSync(join(yours, EXAMPLE_FILE), 'utf8')
    expect(example).toContain('It is not loaded, because its name does not')
    // Not a role, and not an invalid role file either: it is not listed at all.
    expect(await loadRoles(builtIn, yours)).toEqual({ roles: [], invalid: [] })
  })

  it('keeps an example that is already there', async () => {
    mkdirSync(yours, { recursive: true })
    writeFileSync(join(yours, EXAMPLE_FILE), 'my notes')
    await ensureExample(yours)
    expect(readFileSync(join(yours, EXAMPLE_FILE), 'utf8')).toBe('my notes')
  })

  it('is a valid role once copied to a name that ends in .md', async () => {
    await ensureExample(yours)
    copyFileSync(join(yours, EXAMPLE_FILE), join(yours, 'planner.md'))
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(invalid).toEqual([])
    expect(roles).toMatchObject([{ name: 'planner', title: 'Planner', source: 'yours' }])
  })
})
