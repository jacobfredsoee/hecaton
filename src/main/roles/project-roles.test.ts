import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { readDrawing, type DrawingRead } from './drawing'
import { parseProjectRoleFile } from './format'
import { loadRoles, type LoadedRole } from './loader'
import {
  homeShown,
  packRolesFrom,
  PROJECT_ROLES_FOLDER,
  ProjectRoleLibrary,
  projectRolesFrom,
  roleSkillsRepo,
  skillsFolderAbove,
  type PackText,
  type ProjectRoleText
} from './project-roles'

const ROLES = resolve(__dirname, '..', '..', '..', 'resources', 'roles')

/** The built-in roles, as the app ships them. */
let builtIn: LoadedRole[]
beforeAll(async () => {
  builtIn = (await loadRoles(ROLES, '/nonexistent')).roles
})

function projectRole(facts: Record<string, string | undefined> = {}, brief = ''): string {
  const all = {
    name: 'game-dev',
    title: 'Game dev',
    description: 'Builds gameplay in Godot',
    step: 'build',
    skills: '[game-dev]',
    ...facts
  }
  const lines = Object.entries(all)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n${brief}`
}

/** A file in a repo's `.hecaton/roles/`, parsed as the library parses it, with no drawing next to it. */
function text(
  name: string,
  contents: string,
  folder = 'godot',
  drawing: DrawingRead = readDrawing(null, name.replace(/\.md$/, '.svg'))
): ProjectRoleText {
  const file = `${PROJECT_ROLES_FOLDER}/${name}`
  return { file, parsed: parseProjectRoleFile(contents, `${file} in ${folder}`), drawing }
}

/** A drawing of a project role's icon: a gold disc in a cream ring. */
const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="18" fill="none" stroke="#f3eee3" stroke-width="3"/>
  <circle cx="24" cy="24" r="8" fill="#f2b544"/>
</svg>
`

/** The shapes kept of `DRAWING`. */
const DRAWN = {
  viewBox: '0 0 48 48',
  charge: [
    { d: 'M6 24a18 18 0 1 0 36 0a18 18 0 1 0 -36 0z', line: { paint: 'cream', width: 3 } },
    { d: 'M16 24a8 8 0 1 0 16 0a8 8 0 1 0 -16 0z', fill: 'gold' }
  ]
}

/** A role of yours in the library. */
const researcher: LoadedRole = {
  name: 'researcher',
  title: 'Researcher',
  description: 'Looks something up',
  step: null,
  editsFiles: false,
  readOnlyFromBar: false,
  approvalCounts: false,
  skills: [],
  model: null,
  effort: null,
  brief: 'Look it up.',
  placeholders: [],
  source: 'yours',
  file: 'researcher.md'
}

describe('projectRolesFrom', () => {
  it('loads a project role as a variant of the built-in role at its step, with its skills after that role', () => {
    const worker = builtIn.find((role) => role.name === 'worker')
    const { roles, invalid } = projectRolesFrom(
      [{ folder: 'godot', files: [text('game-dev.md', projectRole({ model: 'sonnet' }))] }],
      builtIn,
      null
    )
    expect(invalid).toEqual([])
    expect(roles).toEqual([
      {
        name: 'game-dev',
        title: 'Game dev',
        description: 'Builds gameplay in Godot',
        step: 'build',
        editsFiles: true,
        readOnlyFromBar: false,
        approvalCounts: false,
        skills: ['hecaton:implementing', 'game-dev'],
        model: 'sonnet',
        effort: null,
        brief: worker?.brief,
        placeholders: worker?.placeholders,
        source: 'project',
        file: '.hecaton/roles/game-dev.md',
        repo: 'godot',
        // No drawing next to it: it shows its letter.
        icon: { ok: false, reason: 'There is no game-dev.svg, so the role shows its letter.' }
      }
    ])
  })

  it('gives a project role the drawing next to its file as its icon, and keeps a role whose drawing cannot be read valid (#534)', () => {
    const drawn = readDrawing(new TextEncoder().encode(DRAWING), 'game-dev.svg')
    const small = readDrawing(
      new TextEncoder().encode(DRAWING.replace('0 0 48 48', '0 0 24 24')),
      'tester.svg'
    )
    const { roles, invalid } = projectRolesFrom(
      [
        {
          folder: 'godot',
          files: [
            text('game-dev.md', projectRole(), 'godot', drawn),
            text('tester.md', projectRole({ name: 'tester', step: 'review' }), 'godot', small)
          ]
        }
      ],
      builtIn,
      null
    )
    expect(invalid).toEqual([])
    expect(roles.map(({ name, icon }) => ({ name, icon }))).toEqual([
      { name: 'game-dev', icon: { ok: true, drawing: DRAWN } },
      {
        name: 'tester',
        icon: { ok: false, reason: 'tester.svg is not 48 by 48, so the role shows its letter.' }
      }
    ])
  })

  it.each([
    ['before', { editsFiles: false, approvalCounts: false, readOnlyFromBar: false }],
    ['review', { editsFiles: false, approvalCounts: true, readOnlyFromBar: false }],
    ['after', { editsFiles: true, approvalCounts: false, readOnlyFromBar: true }]
  ])(
    'takes whether it changes files, its approval counts and it is read-only from the bar from the built-in role at %s',
    (step, facts) => {
      const { roles } = projectRolesFrom(
        [{ folder: 'godot', files: [text('variant.md', projectRole({ name: 'variant', step }))] }],
        builtIn,
        null
      )
      expect(roles).toMatchObject([{ name: 'variant', step, ...facts }])
    }
  )

  it('gives a project role its own skill once when the built-in role names it too', () => {
    const { roles } = projectRolesFrom(
      [
        {
          folder: 'godot',
          files: [text('g.md', projectRole({ skills: '[hecaton:implementing]' }))]
        }
      ],
      builtIn,
      null
    )
    expect(roles[0]?.skills).toEqual(['hecaton:implementing'])
  })

  it.each([
    [
      'text after its facts',
      projectRole({}, 'You build games.\n'),
      ".hecaton/roles/game-dev.md in godot: A project role has no brief of its own. It runs on the Worker's. Put what it knows in a skill."
    ],
    [
      'text after its facts, at review',
      projectRole({ step: 'review' }, 'Review it.\n'),
      ".hecaton/roles/game-dev.md in godot: A project role has no brief of its own. It runs on the Reviewer's. Put what it knows in a skill."
    ],
    [
      'the name of a built-in role',
      projectRole({ name: 'worker' }),
      '.hecaton/roles/game-dev.md in godot: "worker" is the name of a built-in role. Choose another name.'
    ],
    [
      'a reserved name',
      projectRole({ name: 'talk' }),
      '.hecaton/roles/game-dev.md in godot: "talk" is reserved. Choose another name.'
    ],
    [
      'the name of a role in your roles folder',
      projectRole({ name: 'researcher' }),
      '.hecaton/roles/game-dev.md in godot: "researcher" is the name of a role in your roles folder. Choose another name.'
    ],
    [
      'step: lead',
      projectRole({ step: 'lead' }),
      '.hecaton/roles/game-dev.md in godot: A project role cannot lead an issue: "step" must be before, build, review or after.'
    ],
    [
      'no step',
      projectRole({ step: undefined }),
      '.hecaton/roles/game-dev.md in godot: A project role needs a "step": before, build, review or after. It is a variant of the built-in role at that step.'
    ],
    [
      'edits-files',
      projectRole({ 'edits-files': 'true' }),
      '.hecaton/roles/game-dev.md in godot: A project role takes "edits-files" from the built-in role at its step. Remove the line.'
    ],
    [
      'approval-counts',
      projectRole({ 'approval-counts': 'true' }),
      '.hecaton/roles/game-dev.md in godot: A project role takes "approval-counts" from the built-in role at its step. Remove the line.'
    ],
    [
      'read-only-from-bar',
      projectRole({ 'read-only-from-bar': 'true' }),
      '.hecaton/roles/game-dev.md in godot: A project role takes "read-only-from-bar" from the built-in role at its step. Remove the line.'
    ]
  ])('lists a file with %s as invalid, with the reason', (_label, contents, reason) => {
    const { roles, invalid } = projectRolesFrom(
      [{ folder: 'godot', files: [text('game-dev.md', contents)] }],
      [...builtIn, researcher],
      null
    )
    expect(roles).toEqual([])
    expect(invalid).toEqual([{ source: 'project', file: '.hecaton/roles/game-dev.md', reason }])
  })

  it('lists the second project role of a name as invalid, in another repo of the project too', () => {
    const { roles, invalid } = projectRolesFrom(
      [
        { folder: 'godot', files: [text('game-dev.md', projectRole())] },
        { folder: 'assets', files: [text('dev.md', projectRole(), 'assets')] }
      ],
      builtIn,
      null
    )
    expect(roles.map((role) => [role.repo, role.name])).toEqual([['godot', 'game-dev']])
    expect(invalid).toEqual([
      {
        source: 'project',
        file: '.hecaton/roles/dev.md',
        reason:
          '.hecaton/roles/dev.md in assets: Another project role of this project is named "game-dev".'
      }
    ])
  })

  it('lists a project role that names a skill the app does not ship as invalid', () => {
    const shipped = new Set(['implementing', 'reviewing'])
    const { invalid } = projectRolesFrom(
      [
        {
          folder: 'godot',
          files: [text('game-dev.md', projectRole({ skills: '[hecaton:gamedev]' }))]
        }
      ],
      builtIn,
      shipped
    )
    expect(invalid[0]?.reason).toBe(
      '.hecaton/roles/game-dev.md in godot: "hecaton:gamedev" is not a skill that ships with the app. The app\'s skills are: hecaton:implementing, hecaton:reviewing.'
    )
    // Unchecked without the app's skills.
    expect(
      projectRolesFrom(
        [{ folder: 'godot', files: [text('g.md', projectRole({ skills: '[hecaton:gamedev]' }))] }],
        builtIn,
        null
      ).invalid
    ).toEqual([])
  })

  it('lists a project role as invalid when no built-in role at its step is loaded', () => {
    const { invalid } = projectRolesFrom(
      [{ folder: 'godot', files: [text('game-dev.md', projectRole())] }],
      builtIn.filter((role) => role.step !== 'build'),
      null
    )
    expect(invalid[0]?.reason).toBe(
      '.hecaton/roles/game-dev.md in godot: No built-in role at the build step is loaded for it to be a variant of.'
    )
  })

  it('keeps the order of the repos, then of the files', () => {
    const { roles } = projectRolesFrom(
      [
        {
          folder: 'godot',
          files: [
            text('a.md', projectRole({ name: 'zeta', step: 'review' })),
            text('b.md', projectRole({ name: 'alpha' }))
          ]
        },
        { folder: 'assets', files: [text('c.md', projectRole({ name: 'artist' }), 'assets')] }
      ],
      builtIn,
      null
    )
    expect(roles.map((role) => role.name)).toEqual(['zeta', 'alpha', 'artist'])
  })
})

describe('packRolesFrom (#600)', () => {
  /** A role file a project loaded, read as the library reads it, with no drawing next to it. */
  function pack(
    path: string,
    contents: string | null,
    skillsFolder: string | null = null
  ): PackText {
    const name = path.slice(path.lastIndexOf('/') + 1)
    return {
      parsed: contents === null ? null : parseProjectRoleFile(contents, name),
      drawing: readDrawing(null, name.replace(/\.md$/, '.svg')),
      shown: path.replace('/Users/someone', '~'),
      skillsFolder
    }
  }
  const TESTER = '/Users/someone/notes/roles/tester.md'
  const GAME_DEV = '/Users/someone/notes/roles/game-dev.md'
  const tester = projectRole({ name: 'tester', title: 'Tester', step: 'review' })

  it('gives each file loaded as a variant of the built-in role at its step, with its icon, where it comes from and its skills, in the order loaded, and leaves out one not read yet', () => {
    const { roles, broken } = packRolesFrom(
      [{ path: TESTER }, { path: '/code/later.md' }, { path: GAME_DEV }],
      new Map([
        [GAME_DEV, pack(GAME_DEV, projectRole())],
        [TESTER, pack(TESTER, tester, '/Users/someone/notes')]
      ]),
      builtIn,
      [],
      null
    )
    expect(broken).toEqual([])
    expect(roles.map((role) => role.name)).toEqual(['tester', 'game-dev'])
    expect(roles[0]).toEqual({
      ...projectRolesFrom(
        [{ folder: 'notes', files: [text('tester.md', tester, 'notes')] }],
        builtIn,
        null
      ).roles[0],
      file: TESTER,
      repo: undefined,
      icon: { ok: false, reason: 'There is no tester.svg, so the role shows its letter.' },
      pack: { shown: '~/notes/roles/tester.md', skillsFolder: '/Users/someone/notes' }
    })
    expect(roles[0]).not.toHaveProperty('repo')
    expect(roles[0]).toMatchObject({
      source: 'project',
      step: 'review',
      skills: ['hecaton:reviewing', 'game-dev']
    })
    expect(roles[1]?.pack).toEqual({ shown: '~/notes/roles/game-dev.md', skillsFolder: null })
  })

  it('cannot run a file that is gone or not a valid project role, or whose name the project has, and says why', () => {
    const files: [string, string | null][] = [
      ['/code/gone.md', null],
      ['/code/broken.md', '# Not a role'],
      ['/code/briefed.md', projectRole({ name: 'briefed' }, 'Build it.')],
      ['/code/worker.md', projectRole({ name: 'worker' })],
      ['/code/researcher.md', projectRole({ name: 'researcher' })],
      ['/code/skilled.md', projectRole({ name: 'skilled', skills: '[hecaton:nope]' })],
      ['/code/game-dev.md', projectRole()],
      ['/code/tester.md', tester],
      ['/code/other/tester.md', tester]
    ]
    const { roles, broken } = packRolesFrom(
      files.map(([path]) => ({ path })),
      new Map(files.map(([path, contents]) => [path, pack(path, contents)])),
      [...builtIn, researcher],
      [{ name: 'game-dev' }],
      new Set(['reviewing'])
    )
    expect(roles.map((role) => role.file)).toEqual(['/code/tester.md'])
    expect(broken.map(({ path, reason }) => [path, reason])).toEqual([
      ['/code/gone.md', 'The file is gone, or cannot be read.'],
      ['/code/broken.md', expect.stringMatching(/^broken\.md: /)],
      [
        '/code/briefed.md',
        "A project role has no brief of its own. It runs on the Worker's. Put what it knows in a skill."
      ],
      ['/code/worker.md', '"worker" is the name of a built-in role. Choose another name.'],
      [
        '/code/researcher.md',
        '"researcher" is the name of a role in your roles folder. Choose another name.'
      ],
      ['/code/skilled.md', expect.stringContaining('hecaton:nope')],
      ['/code/game-dev.md', 'This project has a project role of its own named "game-dev".'],
      ['/code/other/tester.md', 'Another role this project loaded is named "tester".']
    ])
    expect(broken[0]).toEqual({
      path: '/code/gone.md',
      shown: '/code/gone.md',
      reason: 'The file is gone, or cannot be read.'
    })
  })
})

describe('skillsFolderAbove (#600)', () => {
  let home: { path: string; cleanup(): void }
  beforeEach(() => {
    home = tempFolder('hecaton-pack-skills-')
  })
  afterEach(() => home.cleanup())

  const skills = (folder: string) =>
    mkdirSync(join(folder, '.claude', 'skills'), { recursive: true })

  it('gives the nearest folder above the file with a .claude/skills, in a git repo or not', async () => {
    const notes = join(home.path, 'workspace', 'gamedev-notes')
    mkdirSync(join(notes, 'roles', 'testers'), { recursive: true })
    skills(notes)
    skills(join(home.path, 'workspace'))
    expect(await skillsFolderAbove(join(notes, 'roles', 'tester.md'), home.path)).toBe(notes)
    expect(await skillsFolderAbove(join(notes, 'roles', 'testers', 'a.md'), home.path)).toBe(notes)
    skills(join(notes, 'roles'))
    expect(await skillsFolderAbove(join(notes, 'roles', 'tester.md'), home.path)).toBe(
      join(notes, 'roles')
    )
    // No repo here: the folder above is found all the same.
    expect(await skillsFolderAbove(join(home.path, 'workspace', 'loose.md'), home.path)).toBe(
      join(home.path, 'workspace')
    )
  })

  it('stops before the home folder, whose skills reach every session already, and gives none with none', async () => {
    skills(home.path)
    mkdirSync(join(home.path, 'roles'))
    expect(await skillsFolderAbove(join(home.path, 'roles', 'tester.md'), home.path)).toBeNull()
    expect(await skillsFolderAbove(join(home.path, 'tester.md'), home.path)).toBeNull()
    // Outside the home folder, up to the root.
    expect(await skillsFolderAbove('/nonexistent/roles/tester.md', home.path)).toBeNull()
  })
})

describe('homeShown (#600)', () => {
  it('shows the home folder as ~, and any other path as it is', () => {
    expect(homeShown('/Users/someone/notes/roles/tester.md', '/Users/someone')).toBe(
      '~/notes/roles/tester.md'
    )
    expect(homeShown('/Users/someone', '/Users/someone')).toBe('~')
    expect(homeShown('/Users/someone-else/tester.md', '/Users/someone')).toBe(
      '/Users/someone-else/tester.md'
    )
    expect(homeShown('/code/tester.md', '/Users/someone')).toBe('/code/tester.md')
  })
})

describe('roleSkillsRepo (#538)', () => {
  const twoRepos = {
    baseFolder: '/code/game',
    repos: [
      { folder: 'godot', path: '/code/game/godot' },
      { folder: 'assets', path: '/code/game/assets' }
    ]
  }
  const gameDev = (folder: string) => {
    const { roles } = projectRolesFrom(
      [{ folder, files: [text('game-dev.md', projectRole(), folder)] }],
      builtIn,
      null
    )
    return roles[0]
  }

  it('gives a project role from a repo below the base folder that repo, by its folder, from the project', () => {
    expect(roleSkillsRepo(gameDev('godot'), twoRepos)).toBe('/code/game/godot')
    expect(roleSkillsRepo(gameDev('assets'), twoRepos)).toBe('/code/game/assets')
  })

  it('gives a role pack the folder found above its file, and none with none (#600)', () => {
    const pack = (skillsFolder: string | null) => ({
      ...gameDev('godot'),
      repo: undefined,
      pack: { shown: '~/notes/roles/game-dev.md', skillsFolder }
    })
    expect(roleSkillsRepo(pack('/code/notes'), twoRepos)).toBe('/code/notes')
    expect(roleSkillsRepo(pack(null), twoRepos)).toBeNull()
    // The base folder the session starts in: Claude Code finds its skills.
    expect(roleSkillsRepo(pack('/code/game'), twoRepos)).toBeNull()
  })

  it('gives none where the repo is the base folder, whose skills Claude Code finds itself', () => {
    expect(
      roleSkillsRepo(gameDev('game'), {
        baseFolder: '/code/game',
        repos: [{ folder: 'game', path: '/code/game' }]
      })
    ).toBeNull()
  })

  it('gives none to a role that is not a project role, and for a repo the project no longer has', () => {
    for (const role of builtIn) expect(roleSkillsRepo(role, twoRepos)).toBeNull()
    expect(roleSkillsRepo(undefined, twoRepos)).toBeNull()
    expect(roleSkillsRepo(gameDev('shop'), twoRepos)).toBeNull()
    expect(roleSkillsRepo(gameDev('godot'), { baseFolder: '/code/game' })).toBeNull()
  })
})

describe('ProjectRoleLibrary', () => {
  let dir: { path: string; cleanup(): void }
  let godot: string
  let shop: string
  let library: ProjectRoleLibrary | undefined

  beforeEach(() => {
    dir = tempFolder('hecaton-project-roles-')
    godot = join(dir.path, 'godot')
    shop = join(dir.path, 'shop')
    mkdirSync(join(godot, '.hecaton', 'roles'), { recursive: true })
    mkdirSync(shop)
  })
  afterEach(() => {
    library?.stop()
    library = undefined
    dir.cleanup()
  })

  function start(onChange = vi.fn()): ProjectRoleLibrary {
    library = new ProjectRoleLibrary({
      library: () => ({ roles: [...builtIn, researcher], invalid: [] }),
      onChange,
      debounceMs: 20,
      pollMs: 200,
      homeDir: dir.path
    })
    library.watch(projects())
    return library
  }

  /** The two projects, with the role files each loaded (#600). */
  function projects(packs: { godot?: string[]; shop?: string[] } = {}) {
    return [
      { id: 'godot', repos: [{ folder: 'godot', path: godot }], packs: packs.godot ?? [] },
      { id: 'shop', repos: [{ folder: 'shop', path: shop }], packs: packs.shop ?? [] }
    ]
  }

  const own = (roles: LoadedRole[]) =>
    roles.filter((role) => role.source === 'project').map((role) => role.title)

  it("gives a project its library's roles and its own, and no other project's", async () => {
    writeFileSync(join(godot, '.hecaton', 'roles', 'game-dev.md'), projectRole())
    writeFileSync(join(godot, '.hecaton', 'roles', 'notes.txt'), 'not a role')
    const roles = start()
    await vi.waitFor(() => expect(own(roles.rolesOf('godot').roles)).toEqual(['Game dev']))
    expect(roles.rolesOf('godot').roles.map((role) => role.name)).toEqual([
      ...builtIn.map((role) => role.name),
      'researcher',
      'game-dev'
    ])
    expect(own(roles.rolesOf('shop').roles)).toEqual([])
    expect(own(roles.rolesOf('nope').roles)).toEqual([])
  })

  it('picks up a changed, an added and a removed file within a few seconds, and lists an invalid one', async () => {
    const folder = join(godot, '.hecaton', 'roles')
    writeFileSync(join(folder, 'game-dev.md'), projectRole())
    const onChange = vi.fn()
    const roles = start(onChange)
    await vi.waitFor(() => expect(own(roles.rolesOf('godot').roles)).toEqual(['Game dev']))
    expect(onChange).toHaveBeenCalled()

    writeFileSync(join(folder, 'game-dev.md'), projectRole({ title: 'Gameplay dev' }))
    await vi.waitFor(() => expect(own(roles.rolesOf('godot').roles)).toEqual(['Gameplay dev']), {
      timeout: 5_000
    })

    writeFileSync(join(folder, 'tester.md'), projectRole({ name: 'tester' }, 'Test it.'))
    await vi.waitFor(
      () =>
        expect(roles.rolesOf('godot').invalid).toEqual([
          {
            source: 'project',
            file: '.hecaton/roles/tester.md',
            reason:
              ".hecaton/roles/tester.md in godot: A project role has no brief of its own. It runs on the Worker's. Put what it knows in a skill."
          }
        ]),
      { timeout: 5_000 }
    )
    expect(roles.rolesOf('shop').invalid).toEqual([])

    rmSync(join(folder, 'game-dev.md'))
    rmSync(join(folder, 'tester.md'))
    await vi.waitFor(() => expect(own(roles.rolesOf('godot').roles)).toEqual([]), {
      timeout: 5_000
    })
    expect(roles.rolesOf('godot').invalid).toEqual([])
  })

  it('reads the drawing next to a role file with it, again after a change (#534)', async () => {
    const folder = join(godot, '.hecaton', 'roles')
    writeFileSync(join(folder, 'game-dev.md'), projectRole())
    const roles = start()
    const icon = () => roles.rolesOf('godot').roles.find((role) => role.name === 'game-dev')?.icon
    await vi.waitFor(() =>
      expect(icon()).toEqual({
        ok: false,
        reason: 'There is no game-dev.svg, so the role shows its letter.'
      })
    )

    writeFileSync(join(folder, 'game-dev.svg'), DRAWING)
    await vi.waitFor(() => expect(icon()).toEqual({ ok: true, drawing: DRAWN }), {
      timeout: 5_000
    })

    writeFileSync(join(folder, 'game-dev.svg'), DRAWING.replace('<circle', '<script>'))
    await vi.waitFor(
      () =>
        expect(icon()).toEqual({
          ok: false,
          reason:
            'game-dev.svg cannot be read: <script> is closed by </svg>. The role shows its letter.'
        }),
      { timeout: 5_000 }
    )
    // The role stays valid.
    expect(roles.rolesOf('godot').invalid).toEqual([])
  })

  it('reads a roles folder made after it started following the repo', async () => {
    const roles = start()
    mkdirSync(join(shop, '.hecaton', 'roles'), { recursive: true })
    writeFileSync(
      join(shop, '.hecaton', 'roles', 'tester.md'),
      projectRole({ name: 'tester', title: 'Tester', step: 'review' })
    )
    await vi.waitFor(() => expect(own(roles.rolesOf('shop').roles)).toEqual(['Tester']), {
      timeout: 5_000
    })
  })

  describe('role packs (#600)', () => {
    let notes: string
    let tester: string
    beforeEach(() => {
      // A repo of notes that keeps roles for other projects outside .hecaton/roles/.
      notes = join(dir.path, 'gamedev-notes')
      mkdirSync(join(notes, 'roles'), { recursive: true })
      mkdirSync(join(notes, '.claude', 'skills', 'game-feel'), { recursive: true })
      tester = join(notes, 'roles', 'tester.md')
      writeFileSync(tester, projectRole({ name: 'tester', title: 'Tester', step: 'review' }))
      writeFileSync(join(notes, 'roles', 'game-dev.md'), projectRole())
    })

    const loaded = (roles: LoadedRole[]) =>
      roles.filter((role) => role.pack !== undefined).map((role) => role.title)
    const TESTER = () => [{ path: tester }]

    it('gives two projects that loaded a file its role, with its icon and its skills, a change to it reaches both within a few seconds, and no other project has it', async () => {
      writeFileSync(join(notes, 'roles', 'tester.svg'), DRAWING)
      const roles = start()
      roles.watch([
        ...projects({ godot: [tester], shop: [tester] }),
        { id: 'notes', repos: [{ folder: 'gamedev-notes', path: notes }] },
        { id: 'web', repos: [] }
      ])
      await vi.waitFor(() =>
        expect(loaded(roles.rolesOf('godot', TESTER()).roles)).toEqual(['Tester'])
      )
      expect(loaded(roles.rolesOf('shop', TESTER()).roles)).toEqual(['Tester'])
      expect(roles.rolesOf('godot', TESTER()).roles.at(-1)).toMatchObject({
        name: 'tester',
        file: tester,
        icon: { ok: true, drawing: DRAWN },
        pack: { shown: '~/gamedev-notes/roles/tester.md', skillsFolder: notes }
      })
      // The one file, not the other in its folder; a project that loaded none has none.
      expect(roles.rolesOf('godot', TESTER()).roles.map((role) => role.name)).not.toContain(
        'game-dev'
      )
      expect(loaded(roles.rolesOf('web').roles)).toEqual([])
      // Outside .hecaton/roles/, the repo that holds them does not have them as its own.
      expect(own(roles.rolesOf('notes').roles)).toEqual([])

      writeFileSync(tester, projectRole({ name: 'tester', title: 'Game tester', step: 'review' }))
      await vi.waitFor(
        () => {
          expect(loaded(roles.rolesOf('godot', TESTER()).roles)).toEqual(['Game tester'])
          expect(loaded(roles.rolesOf('shop', TESTER()).roles)).toEqual(['Game tester'])
        },
        { timeout: 5_000 }
      )
    })

    it('keeps a file that is gone or turns invalid as a pack that cannot run, with the reason, and gives it back with its file', async () => {
      const roles = start()
      roles.watch(projects({ godot: [tester] }))
      await vi.waitFor(() =>
        expect(loaded(roles.rolesOf('godot', TESTER()).roles)).toEqual(['Tester'])
      )
      expect(roles.rolesOf('godot', TESTER()).brokenPacks).toEqual([])

      rmSync(tester)
      await vi.waitFor(
        () =>
          expect(roles.rolesOf('godot', TESTER()).brokenPacks).toEqual([
            {
              path: tester,
              shown: '~/gamedev-notes/roles/tester.md',
              reason: 'The file is gone, or cannot be read.'
            }
          ]),
        { timeout: 5_000 }
      )
      expect(loaded(roles.rolesOf('godot', TESTER()).roles)).toEqual([])

      writeFileSync(
        tester,
        projectRole({ name: 'tester', title: 'Tester', step: 'review' }, 'Play.')
      )
      await vi.waitFor(
        () =>
          expect(roles.rolesOf('godot', TESTER()).brokenPacks).toEqual([
            expect.objectContaining({ reason: expect.stringContaining('has no brief of its own') })
          ]),
        { timeout: 5_000 }
      )

      writeFileSync(tester, projectRole({ name: 'tester', title: 'Tester', step: 'review' }))
      await vi.waitFor(
        () => expect(loaded(roles.rolesOf('godot', TESTER()).roles)).toEqual(['Tester']),
        { timeout: 5_000 }
      )
    })

    it('reads a file picked in the settings and not saved yet, outside any repo too, and lets a file go when no project has it', async () => {
      const loose = join(dir.path, 'loose', 'roles')
      mkdirSync(loose, { recursive: true })
      mkdirSync(join(dir.path, 'loose', '.claude', 'skills'), { recursive: true })
      const artist = join(loose, 'artist.md')
      writeFileSync(artist, projectRole({ name: 'artist', title: 'Artist' }))
      const onChange = vi.fn()
      const roles = start(onChange)
      const picked = [{ path: artist }]
      expect(loaded(roles.rolesOf('shop', picked).roles)).toEqual([])
      await roles.load([artist])
      expect(roles.rolesOf('shop', picked).roles.at(-1)).toMatchObject({
        title: 'Artist',
        pack: { shown: '~/loose/roles/artist.md', skillsFolder: join(dir.path, 'loose') }
      })

      // Saved, it is followed; dropped, let go.
      roles.watch(projects({ shop: [artist] }))
      writeFileSync(artist, projectRole({ name: 'artist', title: 'Painter' }))
      await vi.waitFor(
        () => expect(loaded(roles.rolesOf('shop', picked).roles)).toEqual(['Painter']),
        {
          timeout: 5_000
        }
      )
      onChange.mockClear()
      roles.watch(projects())
      writeFileSync(artist, projectRole({ name: 'artist', title: 'Sculptor' }))
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(onChange).not.toHaveBeenCalled()
    })
  })

  it('lets a repo go when its project no longer has it, and says so', async () => {
    writeFileSync(join(godot, '.hecaton', 'roles', 'game-dev.md'), projectRole())
    const onChange = vi.fn()
    const roles = start(onChange)
    await vi.waitFor(() => expect(own(roles.rolesOf('godot').roles)).toEqual(['Game dev']))
    onChange.mockClear()

    // The same projects again: nothing changed.
    roles.watch(projects())
    expect(onChange).not.toHaveBeenCalled()

    roles.watch([{ id: 'shop', repos: [{ folder: 'shop', path: shop }] }])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(own(roles.rolesOf('godot').roles)).toEqual([])
  })
})
