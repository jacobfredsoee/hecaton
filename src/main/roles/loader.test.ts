import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { loadRoles, RoleLibrary, roleStep } from './loader'

let dir: { path: string; cleanup(): void }
let builtIn: string
let yours: string

beforeEach(() => {
  dir = tempFolder('hecaton-roles-')
  builtIn = join(dir.path, 'resources', 'roles')
  yours = join(dir.path, 'data', 'roles')
  mkdirSync(builtIn, { recursive: true })
  mkdirSync(yours, { recursive: true })
})
afterEach(() => dir.cleanup())

function role(facts: Record<string, string>): string {
  const all = {
    name: 'planner',
    title: 'Planner',
    description: 'Splits a feature into issues',
    'edits-files': 'false',
    'approval-counts': 'false',
    ...facts
  }
  return `---\n${Object.entries(all)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\nDo the job for {{project}}.\n`
}

const worker = role({ name: 'worker', title: 'Worker', step: 'build', 'edits-files': 'true' })
const reviewer = role({
  name: 'reviewer',
  title: 'Reviewer',
  step: 'review',
  'approval-counts': 'true'
})

describe('loadRoles', () => {
  it('loads the built-in roles and your own', async () => {
    writeFileSync(join(builtIn, 'worker.md'), worker)
    writeFileSync(join(builtIn, 'reviewer.md'), reviewer)
    writeFileSync(join(yours, 'planner.md'), role({}))
    writeFileSync(join(yours, 'notes.txt'), 'not a role')

    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(roles.map(({ name, source, file }) => ({ name, source, file }))).toEqual([
      { name: 'reviewer', source: 'built-in', file: 'reviewer.md' },
      { name: 'worker', source: 'built-in', file: 'worker.md' },
      { name: 'planner', source: 'yours', file: 'planner.md' }
    ])
    expect(invalid).toEqual([])
  })

  it.each([
    ...['lead', 'before', 'build', 'review', 'after'].map(
      (step): [Record<string, string>, string] => [
        { step },
        'Your own roles cannot have a step yet. Remove the "step" line. The role then starts from the agent bar.'
      ]
    ),
    [
      { 'approval-counts': 'true' },
      'In the beta your own roles must have "approval-counts: false".'
    ],
    [{ name: 'worker' }, '"worker" is the name of a built-in role. Choose another name.'],
    [{ name: 'chat' }, '"chat" is reserved. Choose another name.'],
    [{ name: 'talk' }, '"talk" is reserved. Choose another name.'],
    [{ name: 'explain' }, '"explain" is reserved. Choose another name.'],
    [{ 'read-only-from-bar': 'yes' }, '"read-only-from-bar" must be true or false, not "yes".']
  ])('lists your role with %j as invalid, with the reason', async (facts, reason) => {
    writeFileSync(join(builtIn, 'worker.md'), worker)
    writeFileSync(join(yours, 'mine.md'), role(facts))
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(roles.map((loaded) => loaded.name)).toEqual(['worker'])
    expect(invalid).toEqual([{ source: 'yours', file: 'mine.md', reason: `mine.md: ${reason}` }])
  })

  it.each([
    { 'belongs-to': 'project', 'started-by': 'you' },
    { 'belongs-to': 'issue', 'started-by': 'app' },
    { 'belongs-to': 'team', 'started-by': 'nobody' }
  ])('loads your role with the retired facts %j, as a role with no step', async (facts) => {
    writeFileSync(join(builtIn, 'worker.md'), worker)
    writeFileSync(join(yours, 'planner.md'), role(facts))
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(invalid).toEqual([])
    expect(roles).toMatchObject([
      { name: 'worker', step: 'build', source: 'built-in' },
      { name: 'planner', step: null, source: 'yours' }
    ])
  })

  it.each(['true', 'false'])(
    'loads your role with read-only-from-bar: %s (#214)',
    async (value) => {
      writeFileSync(join(builtIn, 'worker.md'), worker)
      writeFileSync(join(yours, 'planner.md'), role({ 'read-only-from-bar': value }))
      const { roles, invalid } = await loadRoles(builtIn, yours)
      expect(invalid).toEqual([])
      expect(roles).toMatchObject([
        { name: 'worker', readOnlyFromBar: false },
        { name: 'planner', readOnlyFromBar: value === 'true', source: 'yours' }
      ])
    }
  )

  it('lists a file that does not parse, and a second role with the same name', async () => {
    writeFileSync(join(yours, 'a.md'), role({}))
    writeFileSync(join(yours, 'b.md'), role({}))
    writeFileSync(join(yours, 'c.md'), role({ colour: 'blue' }))
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(roles.map((loaded) => loaded.file)).toEqual(['a.md'])
    expect(invalid).toEqual([
      { source: 'yours', file: 'b.md', reason: 'b.md: another of your roles is named "planner".' },
      {
        source: 'yours',
        file: 'c.md',
        reason: expect.stringContaining('c.md: Unknown fact "colour".')
      }
    ])
  })

  it('reports a broken built-in role too, instead of hiding it', async () => {
    writeFileSync(join(builtIn, 'worker.md'), '---\nname: worker\n---\nbrief')
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(roles).toEqual([])
    expect(invalid).toMatchObject([{ source: 'built-in', file: 'worker.md' }])
  })

  it('lists a role that names a skill the app does not ship as invalid, with the reason (#202)', async () => {
    const skills = join(dir.path, 'resources', 'skills')
    mkdirSync(join(skills, 'skill-check'), { recursive: true })
    writeFileSync(join(skills, 'skill-check', 'SKILL.md'), '---\nname: skill-check\n---\n')
    // Shipped skills next to your own, and a typo in a shipped one.
    writeFileSync(join(yours, 'a.md'), role({ skills: '[grill-me, hecaton:skill-check]' }))
    writeFileSync(join(yours, 'b.md'), role({ name: 'other', skills: '[hecaton:skil-check]' }))
    writeFileSync(join(builtIn, 'worker.md'), worker.replace('---\n', '---\nskills: [hecaton:x]\n'))
    const { roles, invalid } = await loadRoles(builtIn, yours, skills)
    expect(roles.map((loaded) => [loaded.file, loaded.skills])).toEqual([
      ['a.md', ['grill-me', 'hecaton:skill-check']]
    ])
    expect(invalid).toEqual([
      {
        source: 'built-in',
        file: 'worker.md',
        reason:
          'worker.md: "hecaton:x" is not a skill that ships with the app. The app\'s skills are: hecaton:skill-check.'
      },
      {
        source: 'yours',
        file: 'b.md',
        reason:
          'b.md: "hecaton:skil-check" is not a skill that ships with the app. The app\'s skills are: hecaton:skill-check.'
      }
    ])
    // Without the app's skills folder, the names are not checked.
    expect((await loadRoles(builtIn, yours)).invalid).toEqual([])
  })

  it('has no roles when the folders do not exist', async () => {
    expect(await loadRoles(join(dir.path, 'nope'), join(dir.path, 'nope2'))).toEqual({
      roles: [],
      invalid: []
    })
  })
})

describe('RoleLibrary', () => {
  it('picks up a changed, an added and a removed file in your roles folder', async () => {
    writeFileSync(join(builtIn, 'worker.md'), worker)
    writeFileSync(join(yours, 'planner.md'), role({}))
    const onChange = vi.fn()
    const library = new RoleLibrary({
      builtInDir: builtIn,
      userDir: yours,
      onChange,
      debounceMs: 20,
      pollMs: 200
    })
    await library.start()
    expect(library.role('planner')?.title).toBe('Planner')

    writeFileSync(join(yours, 'planner.md'), role({ title: 'Feature planner' }))
    await vi.waitFor(() => expect(library.role('planner')?.title).toBe('Feature planner'), {
      timeout: 5_000
    })

    writeFileSync(join(yours, 'broken.md'), 'no facts here')
    await vi.waitFor(() => expect(library.roles.invalid).toMatchObject([{ file: 'broken.md' }]), {
      timeout: 5_000
    })
    expect(onChange).toHaveBeenCalled()

    rmSync(join(yours, 'planner.md'))
    rmSync(join(yours, 'broken.md'))
    await vi.waitFor(() => expect(library.role('planner')).toBeUndefined(), { timeout: 5_000 })
    await vi.waitFor(() => expect(library.roles.invalid).toEqual([]), { timeout: 5_000 })
    expect(library.roles.roles.map((loaded) => loaded.name)).toEqual(['worker'])
    library.stop()
  })

  it('reloads on demand', async () => {
    const library = new RoleLibrary({ builtInDir: builtIn, userDir: yours })
    expect((await library.reload()).roles).toEqual([])
    writeFileSync(join(builtIn, 'worker.md'), worker)
    expect((await library.reload()).roles.map((loaded) => loaded.name)).toEqual(['worker'])
  })
})

describe('roleStep', () => {
  it("finds a role's step by its name, and null for a name no role has", async () => {
    writeFileSync(join(builtIn, 'worker.md'), worker)
    writeFileSync(join(yours, 'planner.md'), role({}))
    const { roles } = await loadRoles(builtIn, yours)

    expect(roleStep(roles, 'worker')).toBe('build')
    expect(roleStep(roles, 'planner')).toBeNull()
    expect(roleStep(roles, 'nobody')).toBeNull()
  })
})
