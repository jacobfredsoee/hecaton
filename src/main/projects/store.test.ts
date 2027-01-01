import { mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import { ALL_GATES_ON } from '../../shared/projects'
import type { Discovery } from './discovery'
import { barRoles, projectRoles, type LibraryRole } from './roles'
import { ProjectIndexError, ProjectStore, UnknownProjectError } from './store'

let dir: { path: string; cleanup(): void }
let file: string
beforeEach(() => {
  dir = tempFolder('hecaton-store-')
  file = join(dir.path, 'projects.json')
})
afterEach(() => dir.cleanup())

function discovery(owner: string, name: string): Discovery {
  return {
    repos: [{ path: `/code/${name}`, folder: name, owner, name, defaultBranch: 'main' }],
    unusable: []
  }
}

/** The facts of a library role that the switches do not read. */
const facts = {
  description: 'A role',
  model: null,
  effort: null,
  approvalCounts: false,
  skills: [] as string[]
}

function store(
  options: {
    discover?: (folder: string) => Promise<Discovery>
    library?: () => readonly LibraryRole[]
  } = {}
) {
  const onChange = vi.fn()
  const log = vi.fn()
  const { library } = options
  const projects = new ProjectStore(file, {
    discover: options.discover ?? (async (folder) => discovery('o', basename(folder))),
    ...(library
      ? { barRoles: (project) => barRoles(library(), project.settings.rolesOn), roles: library }
      : {}),
    onChange,
    log
  })
  return { projects, onChange, log }
}

describe('ProjectStore', () => {
  it('starts empty without a file', async () => {
    const { projects } = store()
    await projects.load()
    expect(projects.state()).toEqual({ selectedProjectId: null, projects: [] })
  })

  it('adds a project with its repos and the default settings, selects it and saves', async () => {
    const { projects, onChange } = store()
    const added = await projects.add('/code/memini/')
    expect(added).toEqual({
      id: 'memini',
      name: 'memini',
      baseFolder: resolve('/code/memini'),
      ...discovery('o', 'memini'),
      // With no role library, the bar has Generalist alone (#201).
      barRoles: [],
      // A new project starts on Default and Default in the agent bar (#113).
      agentChoices: { general: { model: null, effort: null } }
    })
    expect(projects.state().selectedProjectId).toBe('memini')
    expect(projects.project('memini').settings).toEqual({
      pairsAtOnce: 1,
      autoMerge: false,
      mergeMethod: 'squash',
      firstPairUsesMainCheckout: false,
      // A team's agents edit only inside the team's checkout (#300).
      keepInCheckout: true,
      hiddenLabels: [],
      maxRounds: 3,
      roleModels: {},
      roleEfforts: {},
      // The taskmaster picks no model or effort (#432).
      leadChoosesModels: false,
      // Nothing saved per role: every built-in role is on by default (#195, #326).
      rolesOn: {},
      // No more skills for any role (#196).
      roleSkills: {},
      // Every merge gate on (#197).
      gates: { approved: true, checks: true, blockers: true, mainHealthy: true },
      // Each repo's wiki in the default folder (#214).
      wikiFolder: 'docs/wiki',
      // Auto queue off, leaving ideas and issues that wait on a person alone (#430, #552).
      autoQueue: false,
      autoQueueLeaveAlone: ['idea', 'needs:human'],
      // No role file loaded (#600).
      rolePacks: []
    })
    expect(onChange).toHaveBeenLastCalledWith(projects.state())

    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved).toMatchObject({ version: 1, selectedProjectId: 'memini' })
    expectMode(file, 0o600)
  })

  it('gives each project a unique, file-safe id', async () => {
    const { projects } = store()
    await projects.add('/a/app')
    await projects.add('/b/app')
    await projects.add('/c/Fredsøe Økonomi')
    await projects.add('/d/Café')
    expect(projects.state().projects.map((project) => project.id)).toEqual([
      'app',
      'app-2',
      'fredsoe-okonomi',
      'cafe'
    ])
  })

  it('selects a folder that was already added instead of adding it twice', async () => {
    const { projects } = store()
    await projects.add('/code/one')
    await projects.add('/code/two')
    await projects.add('/code/one')
    expect(projects.state()).toMatchObject({
      selectedProjectId: 'one',
      projects: [{ id: 'one' }, { id: 'two' }]
    })
  })

  // On Windows a link needs an administrator or developer mode.
  it.skipIf(process.platform === 'win32')(
    'treats a folder reached through a symlink as the same project',
    async () => {
      const real = join(dir.path, 'real')
      const link = join(dir.path, 'link')
      mkdirSync(real)
      symlinkSync(real, link)
      const { projects } = store()
      await projects.add(real)
      await projects.add(link)
      expect(projects.state().projects.map((project) => project.baseFolder)).toEqual([real])
    }
  )

  it('keeps the labels a new project leaves alone across a restart (#552)', async () => {
    await store().projects.add('/code/memini')
    const again = store().projects
    await again.load()
    expect(again.project('memini').settings.autoQueueLeaveAlone).toEqual(['idea', 'needs:human'])
  })

  it('keeps everything across a restart', async () => {
    const first = store().projects
    await first.add('/code/one')
    await first.add('/code/two')
    await first.select('one')

    const second = store().projects
    await second.load()
    expect(second.state()).toEqual(first.state())
  })

  it('removes a project and selects another', async () => {
    const { projects } = store()
    await projects.add('/code/one')
    await projects.add('/code/two')
    await projects.remove('two')
    expect(projects.state()).toMatchObject({ selectedProjectId: 'one', projects: [{ id: 'one' }] })
    await projects.remove('one')
    expect(projects.state()).toEqual({ selectedProjectId: null, projects: [] })
  })

  it('moves a project in the tab order, keeps that across a restart, and leaves the selection (#183)', async () => {
    const { projects: first, onChange } = store()
    for (const name of ['one', 'two', 'three', 'four']) await first.add(`/code/${name}`)
    await first.select('two')
    onChange.mockClear()
    const ids = (projects: ProjectStore) => projects.state().projects.map((project) => project.id)

    // The last to the front.
    await first.move('four', 0)
    expect(ids(first)).toEqual(['four', 'one', 'two', 'three'])
    expect(first.state().selectedProjectId).toBe('two')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith(first.state())
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved.projects.map((project: { id: string }) => project.id)).toEqual([
      'four',
      'one',
      'two',
      'three'
    ])

    // To the end, and one place to the right.
    await first.move('four', 3)
    expect(ids(first)).toEqual(['one', 'two', 'three', 'four'])
    await first.move('one', 1)
    expect(ids(first)).toEqual(['two', 'one', 'three', 'four'])
    // Back in place changes nothing and writes nothing.
    onChange.mockClear()
    await first.move('three', 2)
    expect(ids(first)).toEqual(['two', 'one', 'three', 'four'])
    expect(onChange).not.toHaveBeenCalled()

    const second = store().projects
    await second.load()
    expect(ids(second)).toEqual(['two', 'one', 'three', 'four'])

    // A new project lands at the end, and removing one leaves the others in their order.
    await second.add('/code/five')
    expect(ids(second)).toEqual(['two', 'one', 'three', 'four', 'five'])
    await second.remove('one')
    expect(ids(second)).toEqual(['two', 'three', 'four', 'five'])
  })

  it('refuses to move an unknown project or to a place out of range (#183)', async () => {
    const { projects, onChange } = store()
    await projects.add('/code/one')
    await projects.add('/code/two')
    onChange.mockClear()
    await expect(projects.move('nope', 0)).rejects.toThrow(UnknownProjectError)
    await expect(projects.move('one', 2)).rejects.toThrow(ProjectIndexError)
    await expect(projects.move('one', 2)).rejects.toThrow(
      'Place 2 is out of range: there are 2 projects.'
    )
    await expect(projects.move('one', -1)).rejects.toThrow(ProjectIndexError)
    await expect(projects.move('one', 0.5)).rejects.toThrow(ProjectIndexError)
    expect(projects.state().projects.map((project) => project.id)).toEqual(['one', 'two'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('updates repos on rescan', async () => {
    let owner = 'before'
    const { projects } = store({ discover: async () => discovery(owner, 'app') })
    await projects.add('/code/app')
    owner = 'after'
    await projects.rescan('app')
    expect(projects.state().projects[0]?.repos[0]?.owner).toBe('after')
  })

  it('refuses an unknown id', async () => {
    const { projects } = store()
    await expect(projects.select('nope')).rejects.toThrow(UnknownProjectError)
    await expect(projects.remove('nope')).rejects.toThrow('No project nope')
    await expect(projects.rescan('nope')).rejects.toThrow(UnknownProjectError)
  })

  it('fills in settings added after the file was written', async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [
          { id: 'old', name: 'old', baseFolder: '/code/old', settings: { autoMerge: true } }
        ]
      })
    )
    const { projects } = store()
    await projects.load()
    expect(projects.project('old').settings).toMatchObject({ autoMerge: true, maxRounds: 3 })
    expect(projects.project('old').labelFilter).toEqual({ only: [], hide: [] })
  })

  it('loads a project saved before the role switches with every role at its default (#195)', async () => {
    const stored = {
      pairsAtOnce: 1,
      autoMerge: false,
      mergeMethod: 'squash',
      firstPairUsesMainCheckout: false,
      hiddenLabels: [],
      maxRounds: 3,
      roleModels: { reviewer: 'opus' },
      roleEfforts: {}
    }
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: stored }]
      })
    )
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    const { settings } = projects.project('old')
    expect(settings).toEqual({
      ...stored,
      keepInCheckout: true,
      leadChoosesModels: false,
      rolesOn: {},
      roleSkills: {},
      gates: ALL_GATES_ON,
      wikiFolder: 'docs/wiki',
      autoQueue: false,
      autoQueueLeaveAlone: ['idea', 'needs:human'],
      rolePacks: []
    })
    const library: LibraryRole[] = [
      { ...facts, name: 'worker', title: 'Worker', step: 'build', source: 'built-in', skills: [] },
      {
        ...facts,
        name: 'reviewer',
        title: 'Reviewer',
        step: 'review',
        source: 'built-in',
        skills: []
      },
      { ...facts, name: 'researcher', title: 'Researcher', step: null, source: 'yours', skills: [] }
    ]
    expect(projectRoles(library, settings.rolesOn).map(({ name, on }) => ({ name, on }))).toEqual([
      { name: 'worker', on: true },
      { name: 'reviewer', on: true },
      { name: 'researcher', on: false }
    ])
  })

  it('loads a project saved before the gate switches with every gate on (#197)', async () => {
    const stored = {
      pairsAtOnce: 1,
      autoMerge: true,
      mergeMethod: 'squash',
      firstPairUsesMainCheckout: false,
      hiddenLabels: [],
      maxRounds: 3,
      roleModels: {},
      roleEfforts: {},
      rolesOn: {}
    }
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: stored }]
      })
    )
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.project('old').settings).toEqual({
      ...stored,
      keepInCheckout: true,
      leadChoosesModels: false,
      roleSkills: {},
      gates: { approved: true, checks: true, blockers: true, mainHealthy: true },
      wikiFolder: 'docs/wiki',
      autoQueue: false,
      autoQueueLeaveAlone: ['idea', 'needs:human'],
      rolePacks: []
    })
  })

  it("loads a project saved before the taskmaster's choice of models with it off, without changing its file (#432)", async () => {
    const text = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [
        {
          id: 'old',
          name: 'old',
          baseFolder: '/code/old',
          settings: { roleModels: { worker: 'opus' } }
        }
      ]
    })
    writeFileSync(file, text)
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.project('old').settings.leadChoosesModels).toBe(false)
    expect(projects.project('old').settings.roleModels).toEqual({ worker: 'opus' })
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it('loads a project saved before the guard with its agents kept in their checkout, without changing its file (#300)', async () => {
    const text = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: { maxRounds: 4 } }]
    })
    writeFileSync(file, text)
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.project('old').settings.keepInCheckout).toBe(true)
    expect(projects.project('old').settings.maxRounds).toBe(4)
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it('loads a project saved before auto queue with it off and the default labels left alone, without changing its file (#430)', async () => {
    const text = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: { maxRounds: 4 } }]
    })
    writeFileSync(file, text)
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.project('old').settings).toMatchObject({
      maxRounds: 4,
      autoQueue: false,
      autoQueueLeaveAlone: ['idea', 'needs:human']
    })
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it('turns auto queue on and off from the switch on the issue list, and keeps it across a restart (#430)', async () => {
    const { projects, onChange } = store()
    await projects.add('/code/app')
    await projects.setAutoQueue('app', true)
    expect(projects.project('app').settings.autoQueue).toBe(true)
    expect(onChange).toHaveBeenLastCalledWith(projects.state())

    const again = store()
    await again.projects.load()
    expect(again.projects.project('app').settings.autoQueue).toBe(true)
    await again.projects.setAutoQueue('app', false)
    expect(again.projects.project('app').settings.autoQueue).toBe(false)
    await expect(again.projects.setAutoQueue('gone', true)).rejects.toThrow(UnknownProjectError)
  })

  it('gives a project saved before the wiki folder the default, without changing its file (#214)', async () => {
    const text = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: { maxRounds: 4 } }]
    })
    writeFileSync(file, text)
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.project('old').settings.wikiFolder).toBe('docs/wiki')
    expect(projects.project('old').settings.maxRounds).toBe(4)
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it('fills in a gate missing from a saved project as on (#197)', async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [
          {
            id: 'old',
            name: 'old',
            baseFolder: '/code/old',
            settings: { gates: { checks: false } }
          }
        ]
      })
    )
    const { projects } = store()
    await projects.load()
    expect(projects.project('old').settings.gates).toEqual({
      approved: true,
      checks: false,
      blockers: true,
      mainHealthy: true
    })
  })

  it('keeps the gate switches per project across a restart (#197)', async () => {
    const { projects: first } = store()
    await first.add('/code/one')
    await first.add('/code/two')
    const settings = first.project('one').settings
    const gates = { approved: false, checks: false, blockers: true, mainHealthy: false }
    await first.updateSettings('one', { ...settings, gates })

    const second = store().projects
    await second.load()
    expect(second.project('one').settings.gates).toEqual(gates)
    expect(second.project('two').settings.gates).toEqual(ALL_GATES_ON)
  })

  it('keeps the role switches per project across a restart (#195)', async () => {
    const { projects: first } = store()
    await first.add('/code/one')
    await first.add('/code/two')
    const settings = first.project('one').settings
    await first.updateSettings('one', { ...settings, rolesOn: { researcher: true } })

    const second = store().projects
    await second.load()
    expect(second.project('one').settings.rolesOn).toEqual({ researcher: true })
    expect(second.project('two').settings.rolesOn).toEqual({})
  })

  it('keeps more skills per role per project across a restart, and has none in a new project (#196)', async () => {
    const { projects: first } = store()
    await first.add('/code/one')
    await first.add('/code/two')
    const settings = first.project('one').settings
    await first.updateSettings('one', {
      ...settings,
      roleSkills: { worker: ['ui-components-preference'] }
    })

    const second = store().projects
    await second.load()
    expect(second.project('one').settings.roleSkills).toEqual({
      worker: ['ui-components-preference']
    })
    expect(second.project('two').settings.roleSkills).toEqual({})
  })

  it('keeps the role files each project loaded across a restart, and loads a project saved before them, or with an empty list, with none, without changing its file (#577, #600)', async () => {
    const text = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [
        { id: 'old', name: 'old', baseFolder: '/code/old', settings: { maxRounds: 4 } },
        { id: 'none', name: 'none', baseFolder: '/code/none', settings: { rolePacks: [] } }
      ],
      roleSwitchesSaved: true,
      needsJacobReplaced: true
    })
    writeFileSync(file, text)
    const { projects: first } = store()
    await first.load()
    expect(first.project('old').settings.rolePacks).toEqual([])
    expect(first.project('none').settings.rolePacks).toEqual([])
    expect(readFileSync(file, 'utf8')).toBe(text)

    await first.add('/code/game')
    const packs = [
      { path: '/code/gamedev-notes/roles/game-tester.md' },
      { path: '/code/gamedev-notes/roles/game-dev.md' }
    ]
    await first.updateSettings('game', { ...first.project('game').settings, rolePacks: packs })

    const second = store().projects
    await second.load()
    expect(second.project('game').settings.rolePacks).toEqual(packs)
    expect(second.project('old').settings.rolePacks).toEqual([])
  })

  it("loads a project saved with #577's role packs, by project and name, with none of them, and keeps the rest of the file (#600)", async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'game',
        projects: [
          {
            id: 'game',
            name: 'game',
            baseFolder: '/code/game',
            settings: {
              maxRounds: 4,
              rolePacks: [
                { project: 'godot', role: 'game-tester' },
                { path: '/code/gamedev-notes/roles/game-dev.md' }
              ]
            }
          },
          { id: 'shop', name: 'shop', baseFolder: '/code/shop' }
        ],
        roleSwitchesSaved: true,
        needsJacobReplaced: true
      })
    )
    const { projects } = store()
    await projects.load()
    expect(projects.state().projects.map((project) => project.id)).toEqual(['game', 'shop'])
    expect(projects.project('game').settings).toMatchObject({
      maxRounds: 4,
      rolePacks: [{ path: '/code/gamedev-notes/roles/game-dev.md' }]
    })
  })

  it("keeps a project's label filter across a restart (#76)", async () => {
    const { projects: first, onChange } = store()
    await first.add('/code/one')
    expect(first.project('one').labelFilter).toEqual({ only: [], hide: [] })
    onChange.mockClear()
    await first.setLabelFilter('one', { only: ['priority:must'], hide: ['blocked'] })
    expect(onChange).toHaveBeenCalledTimes(1)

    const second = store().projects
    await second.load()
    expect(second.project('one').labelFilter).toEqual({
      only: ['priority:must'],
      hide: ['blocked']
    })
    await expect(second.setLabelFilter('nope', { only: [], hide: [] })).rejects.toThrow(
      UnknownProjectError
    )
  })

  it("keeps the agent bar's choices per project and agent type across a restart (#113)", async () => {
    const { projects: first, onChange } = store()
    await first.add('/code/one')
    await first.add('/code/two')
    onChange.mockClear()
    await first.setAgentChoice('one', 'general', { model: 'opus', effort: 'high' })
    await first.setAgentChoice('two', 'general', { model: null, effort: 'low' })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith(first.state())

    const second = store().projects
    await second.load()
    expect(second.state().projects.map((project) => project.agentChoices)).toEqual([
      { general: { model: 'opus', effort: 'high' } },
      { general: { model: null, effort: 'low' } }
    ])
    await expect(
      second.setAgentChoice('nope', 'general', { model: null, effort: null })
    ).rejects.toThrow(UnknownProjectError)
  })

  it("sends each project's agent bar: the roles it has on, and a choice under each (#201)", async () => {
    const worker: LibraryRole = {
      ...facts,
      name: 'worker',
      title: 'Worker',
      step: 'build',
      source: 'built-in'
    }
    const reviewer: LibraryRole = {
      ...facts,
      name: 'reviewer',
      title: 'Reviewer',
      step: 'review',
      source: 'built-in'
    }
    const triage: LibraryRole = {
      ...facts,
      name: 'triage',
      title: 'Triage',
      step: null,
      source: 'yours'
    }
    let library = [worker, reviewer]
    const { projects: first, onChange } = store({ library: () => library })
    await first.add('/code/one')
    await first.add('/code/two')
    const bar = (state = first.state()) =>
      state.projects.map((project) => project.barRoles.map((role) => role.name))
    expect(bar()).toEqual([
      ['worker', 'reviewer'],
      ['worker', 'reviewer']
    ])

    // A model and an effort chosen under Reviewer, in one project only.
    await first.setAgentChoice('one', 'role:reviewer', { model: 'sonnet', effort: 'low' })
    expect(first.state().projects.map((project) => project.agentChoices)).toEqual([
      {
        general: { model: null, effort: null },
        'role:worker': { model: null, effort: null },
        'role:reviewer': { model: 'sonnet', effort: 'low' }
      },
      {
        general: { model: null, effort: null },
        'role:worker': { model: null, effort: null },
        'role:reviewer': { model: null, effort: null }
      }
    ])

    // A role file added: it is announced at once, with nothing written.
    library = [worker, reviewer, triage]
    onChange.mockClear()
    const written = readFileSync(file, 'utf8')
    first.notify()
    expect(onChange).toHaveBeenCalledWith(first.state())
    expect(readFileSync(file, 'utf8')).toBe(written)
    // Off until it is switched on, in that project alone.
    expect(bar()).toEqual([
      ['worker', 'reviewer'],
      ['worker', 'reviewer']
    ])
    await first.updateSettings('two', {
      ...first.project('two').settings,
      rolesOn: { triage: true }
    })
    expect(bar()).toEqual([
      ['worker', 'reviewer'],
      ['worker', 'reviewer', 'triage']
    ])
    expect(first.state().projects[1]?.barRoles[2]).toEqual({
      name: 'triage',
      title: 'Triage',
      description: 'A role',
      emblem: { id: 'yours', letter: 'T', title: 'Triage' }
    })

    // After a restart, the choice is still under Reviewer, in that project only.
    const second = store({ library: () => library }).projects
    await second.load()
    expect(second.state().projects.map((project) => project.agentChoices['role:reviewer'])).toEqual(
      [
        { model: 'sonnet', effort: 'low' },
        { model: null, effort: null }
      ]
    )
  })

  it('reads a stored agent bar choice it does not know as Default, and keeps the file (#113)', async () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [
          { id: 'old', name: 'old', baseFolder: '/code/old' },
          {
            id: 'odd',
            name: 'odd',
            baseFolder: '/code/odd',
            agentChoices: {
              general: { model: 'Opus 5', effort: 'huge' },
              worker: { effort: 'max' }
            }
          },
          { id: 'bad', name: 'bad', baseFolder: '/code/bad', agentChoices: 'opus' }
        ]
      })
    )
    const { projects, log } = store()
    await projects.load()
    expect(log).not.toHaveBeenCalled()
    expect(projects.state().projects.map((project) => project.agentChoices)).toEqual([
      { general: { model: null, effort: null } },
      { general: { model: null, effort: null } },
      { general: { model: null, effort: null } }
    ])

    // A type this version does not know is kept for the version that does.
    await projects.setAgentChoice('odd', 'general', { model: 'sonnet', effort: null })
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved.projects[1].agentChoices).toEqual({
      general: { model: 'sonnet' },
      worker: { effort: 'max' }
    })
  })

  it('keeps the stored settings of an existing project when a default changes', async () => {
    // Saved while its label, now needs:human (#552), was hidden by default (#77). The app does not
    // change it on its own.
    const stored = {
      pairsAtOnce: 1,
      autoMerge: false,
      mergeMethod: 'squash',
      firstPairUsesMainCheckout: false,
      keepInCheckout: false,
      hiddenLabels: ['needs:human'],
      maxRounds: 3,
      roleModels: {},
      roleEfforts: {},
      leadChoosesModels: true,
      rolesOn: { researcher: true },
      roleSkills: { worker: ['ui-components-preference'] },
      gates: { approved: true, checks: false, blockers: true, mainHealthy: true },
      wikiFolder: 'notes/wiki',
      autoQueue: true,
      autoQueueLeaveAlone: ['later'],
      rolePacks: [{ path: '/code/gamedev-notes/roles/tester.md' }]
    }
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [{ id: 'old', name: 'old', baseFolder: '/code/old', settings: stored }]
      })
    )
    const { projects } = store()
    await projects.load()
    expect(projects.project('old').settings).toEqual(stored)

    // Other changes write the file again, with the stored settings as they were.
    await projects.add('/code/new')
    await projects.rescan('old')
    await projects.select('old')
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved.projects[0].settings).toEqual(stored)
    expect(saved.projects[1].settings.hiddenLabels).toEqual([])
  })

  it.each([
    ['not JSON', '{ broken'],
    ['the wrong shape', JSON.stringify({ version: 99 })]
  ])('sets aside a file that is %s and starts empty', async (_label, text) => {
    writeFileSync(file, text)
    const { projects, log } = store()
    await projects.load()
    expect(projects.state()).toEqual({ selectedProjectId: null, projects: [] })
    expect(readdirSync(dir.path)).toEqual([expect.stringMatching(/^projects\.json\.broken-\d+$/)])
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be read'))
  })

  describe('the role switches of the projects added before #326', () => {
    const builtIn = (name: string, step: LibraryRole['step']): LibraryRole => ({
      ...facts,
      name,
      title: name,
      step,
      source: 'built-in'
    })
    const fullSuite = [
      builtIn('taskmaster', 'lead'),
      builtIn('planner', 'before'),
      builtIn('worker', 'build'),
      builtIn('reviewer', 'review'),
      builtIn('librarian', 'after'),
      { ...facts, name: 'researcher', title: 'researcher', step: null, source: 'yours' as const }
    ]
    const suite = ['taskmaster', 'planner', 'worker', 'reviewer', 'librarian']
    const on = (projects: ProjectStore, id: string) =>
      projectRoles(fullSuite, projects.project(id).settings.rolesOn)
        .filter((row) => row.on)
        .map((row) => row.name)
    // Written before #326: nothing says the switches are saved.
    const before = JSON.stringify({
      version: 1,
      selectedProjectId: 'old',
      projects: [
        { id: 'old', name: 'old', baseFolder: '/code/old', settings: {} },
        {
          id: 'chosen',
          name: 'chosen',
          baseFolder: '/code/chosen',
          settings: { rolesOn: { librarian: true, reviewer: false, researcher: true } }
        }
      ]
    })

    it('keeps the switches each one had, also those it never saved, after the first restart', async () => {
      writeFileSync(file, before)
      const { projects, onChange, log } = store({ library: () => fullSuite })
      await projects.load()
      expect(on(projects, 'old')).toEqual(['worker', 'reviewer'])
      expect(on(projects, 'chosen')).toEqual(['worker', 'librarian', 'researcher'])

      // Saved in the file, as a switch per built-in role, and not announced, as a load is not.
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      expect(saved.roleSwitchesSaved).toBe(true)
      expect(saved.projects[0].settings.rolesOn).toEqual({
        taskmaster: false,
        planner: false,
        worker: true,
        reviewer: true,
        librarian: false
      })
      expect(saved.projects[1].settings.rolesOn).toEqual({
        taskmaster: false,
        planner: false,
        worker: true,
        reviewer: false,
        librarian: true,
        researcher: true
      })
      expect(onChange).not.toHaveBeenCalled()
      expect(log).not.toHaveBeenCalled()
    })

    it('saves them once: a project added later starts with the full suite and keeps it across a restart', async () => {
      writeFileSync(file, before)
      const first = store({ library: () => fullSuite }).projects
      await first.load()
      await first.add('/code/new')
      expect(first.project('new').settings.rolesOn).toEqual({})
      expect(on(first, 'new')).toEqual(suite)
      // Saved after: only the taskmaster's switch, so its others have the default of now.
      await first.updateSettings('old', {
        ...first.project('old').settings,
        rolesOn: { taskmaster: true }
      })

      const written = readFileSync(file, 'utf8')
      const second = store({ library: () => fullSuite }).projects
      await second.load()
      expect(readFileSync(file, 'utf8')).toBe(written)
      expect(on(second, 'new')).toEqual(suite)
      expect(on(second, 'old')).toEqual(suite)
      expect(on(second, 'chosen')).toEqual(['worker', 'librarian', 'researcher'])
    })

    it('has nothing to save without a file: the first project starts with the full suite', async () => {
      const first = store({ library: () => fullSuite }).projects
      await first.load()
      await first.add('/code/new')
      expect(JSON.parse(readFileSync(file, 'utf8')).roleSwitchesSaved).toBe(true)

      const second = store({ library: () => fullSuite }).projects
      await second.load()
      expect(second.project('new').settings.rolesOn).toEqual({})
      expect(on(second, 'new')).toEqual(suite)
    })

    it('saves nothing while the library has no built-in role, and saves them on a later load', async () => {
      writeFileSync(file, before)
      const researcherOnly = fullSuite.filter((role) => role.source === 'yours')
      const first = store({ library: () => researcherOnly }).projects
      await first.load()
      expect(first.project('old').settings.rolesOn).toEqual({})
      expect(readFileSync(file, 'utf8')).toBe(before)

      const second = store({ library: () => fullSuite }).projects
      await second.load()
      expect(on(second, 'old')).toEqual(['worker', 'reviewer'])
      expect(JSON.parse(readFileSync(file, 'utf8')).roleSwitchesSaved).toBe(true)
    })
  })

  describe('needs:jacob replaced with needs:human in the projects saved before #552', () => {
    // Written before #552: nothing says needs:jacob was replaced.
    const before = JSON.stringify({
      version: 1,
      selectedProjectId: 'one',
      projects: [
        {
          id: 'one',
          name: 'one',
          baseFolder: '/code/one',
          settings: {
            autoQueueLeaveAlone: ['idea', 'needs:jacob', 'later'],
            hiddenLabels: ['wontfix', 'needs:jacob']
          }
        },
        {
          id: 'two',
          name: 'two',
          baseFolder: '/code/two',
          settings: {
            autoQueueLeaveAlone: ['needs:human', 'needs:jacob'],
            hiddenLabels: ['wontfix']
          }
        },
        // Saved before auto queue (#430): it leaves the default alone.
        { id: 'three', name: 'three', baseFolder: '/code/three', settings: {} }
      ]
    })
    const labels = (settings: { autoQueueLeaveAlone: string[]; hiddenLabels: string[] }) => ({
      autoQueueLeaveAlone: settings.autoQueueLeaveAlone,
      hiddenLabels: settings.hiddenLabels
    })
    const replaced = [
      {
        autoQueueLeaveAlone: ['idea', 'needs:human', 'later'],
        hiddenLabels: ['wontfix', 'needs:human']
      },
      // Once, though it had both.
      { autoQueueLeaveAlone: ['needs:human'], hiddenLabels: ['wontfix'] },
      { autoQueueLeaveAlone: ['idea', 'needs:human'], hiddenLabels: [] }
    ]

    it('replaces it in the labels auto queue leaves alone and the hidden labels, each other label in its place, and saves that', async () => {
      writeFileSync(file, before)
      const { projects, onChange, log } = store()
      await projects.load()
      expect(['one', 'two', 'three'].map((id) => labels(projects.project(id).settings))).toEqual(
        replaced
      )

      // Saved in the file, and not announced, as a load is not.
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      expect(saved.needsJacobReplaced).toBe(true)
      expect(
        saved.projects.map((project: { settings: Parameters<typeof labels>[0] }) =>
          labels(project.settings)
        )
      ).toEqual(replaced)
      expect(onChange).not.toHaveBeenCalled()
      expect(log).not.toHaveBeenCalled()
    })

    it('replaces it once: a needs:jacob added later stays across a restart', async () => {
      writeFileSync(file, before)
      const first = store().projects
      await first.load()
      await first.updateSettings('one', {
        ...first.project('one').settings,
        hiddenLabels: ['needs:jacob']
      })

      const written = readFileSync(file, 'utf8')
      const second = store().projects
      await second.load()
      expect(readFileSync(file, 'utf8')).toBe(written)
      expect(second.project('one').settings.hiddenLabels).toEqual(['needs:jacob'])
    })

    it('writes nothing with nothing to replace, and keeps a needs:jacob added later', async () => {
      const text = JSON.stringify({
        version: 1,
        selectedProjectId: 'old',
        projects: [
          {
            id: 'old',
            name: 'old',
            baseFolder: '/code/old',
            settings: { hiddenLabels: ['wontfix'] }
          }
        ]
      })
      writeFileSync(file, text)
      const first = store().projects
      await first.load()
      expect(readFileSync(file, 'utf8')).toBe(text)
      await first.updateSettings('old', {
        ...first.project('old').settings,
        autoQueueLeaveAlone: ['needs:jacob']
      })

      const second = store().projects
      await second.load()
      expect(second.project('old').settings.autoQueueLeaveAlone).toEqual(['needs:jacob'])
    })

    it('has nothing to replace without a file: a needs:jacob saved in a new project stays', async () => {
      const first = store().projects
      await first.load()
      await first.add('/code/new')
      await first.updateSettings('new', {
        ...first.project('new').settings,
        hiddenLabels: ['needs:jacob']
      })
      expect(JSON.parse(readFileSync(file, 'utf8')).needsJacobReplaced).toBe(true)

      const second = store().projects
      await second.load()
      expect(second.project('new').settings.hiddenLabels).toEqual(['needs:jacob'])
    })
  })

  it('saves the final state when changes overlap', async () => {
    const { projects } = store()
    await Promise.all([projects.add('/code/a'), projects.add('/code/b'), projects.add('/code/c')])
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    expect(saved.projects.map((project: { id: string }) => project.id).sort()).toEqual([
      'a',
      'b',
      'c'
    ])
    expect(saved.selectedProjectId).toBe(projects.state().selectedProjectId)
  })
})
