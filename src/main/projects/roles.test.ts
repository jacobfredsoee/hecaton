import { describe, expect, it } from 'vitest'
import {
  ALWAYS_ON,
  barRoles,
  barStartRefusal,
  brokenPackRow,
  lockedRoles,
  offeredPack,
  ownSkills,
  projectRoles,
  roleIsOn,
  roleOnByDefault,
  withSwitchesBefore326,
  type LibraryRole
} from './roles'

function role(change: Partial<LibraryRole> & Pick<LibraryRole, 'name'>): LibraryRole {
  return {
    title: change.name[0]?.toUpperCase() + change.name.slice(1),
    description: `The ${change.name}`,
    step: null,
    model: null,
    effort: null,
    skills: [],
    approvalCounts: false,
    source: 'yours',
    ...change
  }
}

const worker = role({ name: 'worker', title: 'Worker', step: 'build', source: 'built-in' })
const reviewer = role({ name: 'reviewer', title: 'Reviewer', step: 'review', source: 'built-in' })
const researcher = role({ name: 'researcher', title: 'Researcher' })
const scribe = role({ name: 'scribe', title: 'A scribe' })
// Built-in roles that later issues add (#205, #211, #214).
const planner = role({ name: 'planner', title: 'Planner', step: 'before', source: 'built-in' })
const taskmaster = role({
  name: 'taskmaster',
  title: 'Taskmaster',
  step: 'lead',
  source: 'built-in'
})
const librarian = role({ name: 'librarian', title: 'Librarian', step: 'after', source: 'built-in' })

const summary = (roles: readonly LibraryRole[], rolesOn: Record<string, boolean> = {}) =>
  projectRoles(roles, rolesOn).map(({ name, on, locked }) => ({ name, on, locked }))

describe('projectRoles', () => {
  it('has the built-in roles at build and review on and your own off by default', () => {
    expect(summary([worker, reviewer, researcher])).toEqual([
      { name: 'worker', on: true, locked: ALWAYS_ON },
      { name: 'reviewer', on: true, locked: null },
      { name: 'researcher', on: false, locked: null }
    ])
  })

  it('has the built-in roles at the other steps on by default too: the full suite (#326)', () => {
    expect(summary([planner, taskmaster, librarian])).toEqual([
      { name: 'taskmaster', on: true, locked: null },
      { name: 'planner', on: true, locked: null },
      { name: 'librarian', on: true, locked: null }
    ])
  })

  it('reads the facts, not the names', () => {
    const renamed = [
      role({ name: 'builder', title: 'Builder', step: 'build', source: 'built-in' }),
      role({ name: 'checker', title: 'Checker', step: 'review', source: 'built-in' }),
      // Your own role named like a built-in one is still yours.
      role({ name: 'worker', title: 'Worker' })
    ]
    expect(summary(renamed)).toEqual([
      { name: 'builder', on: true, locked: ALWAYS_ON },
      { name: 'checker', on: true, locked: null },
      { name: 'worker', on: false, locked: null }
    ])
  })

  it('takes a saved switch over the default', () => {
    expect(
      summary([worker, reviewer, researcher, planner], { researcher: true, planner: true })
    ).toEqual([
      { name: 'planner', on: true, locked: null },
      { name: 'worker', on: true, locked: ALWAYS_ON },
      { name: 'reviewer', on: true, locked: null },
      { name: 'researcher', on: true, locked: null }
    ])
    expect(summary([researcher], { researcher: false })).toEqual([
      { name: 'researcher', on: false, locked: null }
    ])
  })

  it('keeps the worker on whatever is saved, and switches the reviewer off (#198)', () => {
    expect(summary([worker, reviewer], { worker: false, reviewer: false })).toEqual([
      { name: 'worker', on: true, locked: ALWAYS_ON },
      { name: 'reviewer', on: false, locked: null }
    ])
  })

  it('says by step what is on with nothing saved and what is locked (#198)', () => {
    // Made-up names, so nothing passes by being called worker or reviewer.
    const made = [
      role({ name: 'zebra', title: 'Zebra', step: 'build', source: 'built-in' }),
      role({ name: 'aardvark', title: 'Aardvark', step: 'review', source: 'built-in' }),
      role({ name: 'lookout', title: 'Lookout', step: 'lead', source: 'built-in' }),
      role({ name: 'scout', title: 'Scout', step: 'before', source: 'built-in' }),
      role({ name: 'archivist', title: 'Archivist', step: 'after', source: 'built-in' }),
      role({ name: 'helper', title: 'Helper', source: 'built-in' })
    ]
    expect(summary(made)).toEqual([
      { name: 'lookout', on: true, locked: null },
      { name: 'scout', on: true, locked: null },
      { name: 'zebra', on: true, locked: ALWAYS_ON },
      { name: 'aardvark', on: true, locked: null },
      { name: 'archivist', on: true, locked: null },
      { name: 'helper', on: true, locked: null }
    ])
  })

  it('lists the roles of the path in the order they run, then yours by title', () => {
    const shuffled = [researcher, librarian, reviewer, scribe, worker, planner, taskmaster]
    expect(projectRoles(shuffled, {}).map(({ name }) => name)).toEqual([
      'taskmaster',
      'planner',
      'worker',
      'reviewer',
      'librarian',
      'scribe',
      'researcher'
    ])
  })

  it('lists built-in roles with no step before yours', () => {
    const helper = role({ name: 'helper', title: 'Zeta helper', source: 'built-in' })
    expect(projectRoles([researcher, helper], {}).map(({ name }) => name)).toEqual([
      'helper',
      'researcher'
    ])
  })

  it('gives a role that joins the library later its default, and leaves the saved ones as they are', () => {
    const rolesOn = { researcher: true }
    expect(summary([worker, reviewer, researcher], rolesOn)).toEqual([
      { name: 'worker', on: true, locked: ALWAYS_ON },
      { name: 'reviewer', on: true, locked: null },
      { name: 'researcher', on: true, locked: null }
    ])
    // A new file of yours and a built-in role from a later issue.
    expect(summary([worker, reviewer, researcher, scribe, planner], rolesOn)).toEqual([
      { name: 'planner', on: true, locked: null },
      { name: 'worker', on: true, locked: ALWAYS_ON },
      { name: 'reviewer', on: true, locked: null },
      { name: 'scribe', on: false, locked: null },
      { name: 'researcher', on: true, locked: null }
    ])
    expect(rolesOn).toEqual({ researcher: true })
  })

  it('draws a row with what the window shows', () => {
    const custom = role({
      name: 'researcher',
      title: 'Researcher',
      description: 'Looks something up',
      model: 'opus',
      effort: 'high',
      skills: ['grill-me']
    })
    expect(projectRoles([custom], { researcher: true })).toEqual([
      {
        name: 'researcher',
        title: 'Researcher',
        description: 'Looks something up',
        source: 'yours',
        from: null,
        iconFallback: null,
        on: true,
        locked: null,
        model: 'opus',
        effort: 'high',
        skills: ['grill-me'],
        pack: null,
        problem: null
      }
    ])
  })

  it('never reads a saved switch off the prototype', () => {
    const odd = role({ name: 'constructor', title: 'Constructor' })
    expect(summary([odd], {})).toEqual([{ name: 'constructor', on: false, locked: null }])
  })
})

describe('a project role (#533)', () => {
  const gameDev = role({
    name: 'game-dev',
    title: 'Game dev',
    step: 'build',
    source: 'project',
    file: '.hecaton/roles/game-dev.md',
    repo: 'godot',
    skills: ['hecaton:implementing', 'game-dev']
  })
  const tester = role({
    name: 'tester',
    title: 'Tester',
    step: 'review',
    source: 'project',
    file: '.hecaton/roles/tester.md',
    repo: 'godot'
  })

  it('is on once it is in a repo of the project, and can be switched off', () => {
    expect(roleOnByDefault(gameDev)).toBe(true)
    expect(roleIsOn(gameDev, {})).toBe(true)
    expect(roleIsOn(gameDev, { 'game-dev': false })).toBe(false)
  })

  it('is never locked, also at build: only the built-in role at build is', () => {
    expect(projectRoles([worker, gameDev], {})).toMatchObject([
      { name: 'worker', locked: ALWAYS_ON },
      { name: 'game-dev', locked: null }
    ])
    expect(lockedRoles([worker, gameDev])).toEqual(new Map([['worker', ALWAYS_ON]]))
  })

  it('has a row that says where it comes from, after the built-in role at its step', () => {
    expect(projectRoles([tester, researcher, reviewer, gameDev, worker], {})).toEqual([
      expect.objectContaining({ name: 'worker', source: 'built-in', from: null }),
      {
        name: 'game-dev',
        title: 'Game dev',
        description: 'The game-dev',
        source: 'project',
        from: 'From godot: .hecaton/roles/game-dev.md',
        iconFallback: null,
        on: true,
        locked: null,
        model: null,
        effort: null,
        skills: ['hecaton:implementing', 'game-dev'],
        pack: null,
        problem: null
      },
      expect.objectContaining({ name: 'reviewer', from: null }),
      expect.objectContaining({ name: 'tester', from: 'From godot: .hecaton/roles/tester.md' }),
      expect.objectContaining({ name: 'researcher', source: 'yours', from: null })
    ])
  })

  it('is in the agent bar while it is on, with the letter of its title', () => {
    expect(barRoles([worker, gameDev], {})).toEqual([
      expect.objectContaining({ name: 'worker' }),
      {
        name: 'game-dev',
        title: 'Game dev',
        description: 'The game-dev',
        emblem: { id: 'yours', letter: 'G', title: 'Game dev' }
      }
    ])
    expect(barRoles([worker, gameDev], { 'game-dev': false }).map((bar) => bar.name)).toEqual([
      'worker'
    ])
    expect(barStartRefusal(gameDev, 'game-dev', { 'game-dev': false })).toBe(
      'The Game dev is switched off in this project.'
    )
    expect(barStartRefusal(gameDev, 'game-dev', {})).toBeNull()
  })

  const drawing = {
    viewBox: '0 0 48 48',
    charge: [{ d: 'M4 4h40v40h-40z', fill: 'gold' as const }]
  }

  it('is in the agent bar with its own drawing, when it has one it can read (#534)', () => {
    expect(barRoles([{ ...gameDev, icon: { ok: true, drawing } }], {})).toEqual([
      {
        name: 'game-dev',
        title: 'Game dev',
        description: 'The game-dev',
        emblem: { id: 'yours', letter: null, title: 'Game dev', drawing }
      }
    ])
  })

  it('says on its row why it shows its letter, and nothing when it has its drawing (#534)', () => {
    const reason = 'game-dev.svg is not 48 by 48, so the role shows its letter.'
    const fallback = { ...gameDev, icon: { ok: false as const, reason } }
    expect(barRoles([fallback], {})[0]?.emblem).toEqual({
      id: 'yours',
      letter: 'G',
      title: 'Game dev'
    })
    expect(projectRoles([fallback], {})[0]?.iconFallback).toBe(reason)
    expect(projectRoles([{ ...gameDev, icon: { ok: true, drawing } }], {})[0]?.iconFallback).toBe(
      null
    )
    expect(projectRoles([worker], {})[0]?.iconFallback).toBe(null)
  })

  it('is left alone by the one-time save of the switches before #326', () => {
    expect(withSwitchesBefore326([worker, gameDev], {})).toEqual({ worker: true })
  })
})

describe('a role pack (#577)', () => {
  const tester = {
    ...role({
      name: 'tester',
      title: 'Game tester',
      description: 'Plays the game',
      step: 'review',
      source: 'project',
      file: '.hecaton/roles/tester.md',
      repo: 'gamedev-notes',
      skills: ['hecaton:reviewing', 'game-feel']
    }),
    addedFrom: { id: 'godot', name: 'godot' }
  }

  it('has a row like a project role, on, with the project and file it comes from and the pack to remove', () => {
    expect(projectRoles([reviewer, tester, researcher], {})).toEqual([
      expect.objectContaining({ name: 'reviewer', pack: null, problem: null }),
      {
        name: 'tester',
        title: 'Game tester',
        description: 'Plays the game',
        source: 'project',
        from: 'From the project godot: .hecaton/roles/tester.md in gamedev-notes',
        iconFallback: null,
        on: true,
        locked: null,
        model: null,
        effort: null,
        skills: ['hecaton:reviewing', 'game-feel'],
        pack: { project: 'godot', role: 'tester' },
        problem: null
      },
      expect.objectContaining({ name: 'researcher', pack: null })
    ])
    expect(barRoles([tester], {}).map((bar) => bar.title)).toEqual(['Game tester'])
    expect(barRoles([tester], { tester: false })).toEqual([])
  })

  it('keeps a row by its name, with the reason and nothing to switch, when it cannot run', () => {
    expect(
      brokenPackRow({ project: 'godot', role: 'tester', reason: 'tester is no longer in godot.' })
    ).toEqual({
      name: 'tester',
      title: 'tester',
      description: '',
      source: 'project',
      from: null,
      iconFallback: null,
      on: false,
      locked: null,
      model: null,
      effort: null,
      skills: [],
      pack: { project: 'godot', role: 'tester' },
      problem: 'tester is no longer in godot.'
    })
  })

  it('is offered with its title, its description and where it comes from', () => {
    expect(offeredPack(tester)).toEqual({
      project: 'godot',
      role: 'tester',
      title: 'Game tester',
      description: 'Plays the game',
      from: 'From the project godot: .hecaton/roles/tester.md in gamedev-notes'
    })
  })
})

describe('roleOnByDefault (#326)', () => {
  it('is on for a built-in role at every step, and with no step', () => {
    // Made-up names, so nothing passes by being called after a built-in role.
    for (const step of ['lead', 'before', 'build', 'review', 'after', null] as const) {
      expect(roleOnByDefault({ name: 'heron', step, source: 'built-in' })).toBe(true)
    }
  })

  it('is off for a role of yours, also one named like a built-in role', () => {
    expect(roleOnByDefault({ name: 'researcher', step: null, source: 'yours' })).toBe(false)
    expect(roleOnByDefault({ name: 'worker', step: null, source: 'yours' })).toBe(false)
  })
})

describe('withSwitchesBefore326 (#326)', () => {
  const library = [taskmaster, planner, worker, reviewer, librarian, researcher]
  const on = (rolesOn: Record<string, boolean>) =>
    library.map((candidate) => [candidate.name, roleIsOn(candidate, rolesOn)])

  it('writes the switch of each built-in role with nothing saved, as it was by default then', () => {
    expect(withSwitchesBefore326(library, {})).toEqual({
      taskmaster: false,
      planner: false,
      worker: true,
      reviewer: true,
      librarian: false
    })
  })

  it('keeps what is saved, also for roles of yours and roles whose file is gone', () => {
    const rolesOn = { librarian: true, reviewer: false, researcher: true, gone: true }
    expect(withSwitchesBefore326(library, rolesOn)).toEqual({
      taskmaster: false,
      planner: false,
      worker: true,
      reviewer: false,
      librarian: true,
      researcher: true,
      gone: true
    })
    expect(rolesOn).toEqual({ librarian: true, reviewer: false, researcher: true, gone: true })
  })

  it('leaves the team the project had: the switches it had then are on, with the default of now', () => {
    const before = [
      ['taskmaster', false],
      ['planner', false],
      ['worker', true],
      ['reviewer', true],
      ['librarian', false],
      ['researcher', false]
    ]
    expect(on(withSwitchesBefore326(library, {}))).toEqual(before)
    expect(on(withSwitchesBefore326(library, { planner: true, researcher: true }))).toEqual([
      ['taskmaster', false],
      ['planner', true],
      ['worker', true],
      ['reviewer', true],
      ['librarian', false],
      ['researcher', true]
    ])
  })

  it('reads the facts, not the names', () => {
    const made = [
      role({ name: 'lookout', title: 'Lookout', step: 'lead', source: 'built-in' }),
      role({ name: 'aardvark', title: 'Aardvark', step: 'review', source: 'built-in' }),
      role({ name: 'worker', title: 'Worker' })
    ]
    expect(withSwitchesBefore326(made, {})).toEqual({ lookout: false, aardvark: true })
  })
})

describe('roleIsOn', () => {
  it('agrees with the rows', () => {
    const rolesOn = { researcher: true, reviewer: false }
    for (const candidate of [worker, reviewer, researcher, scribe, planner]) {
      const row = projectRoles([candidate], rolesOn)[0]
      expect(roleIsOn(candidate, rolesOn)).toBe(row?.on)
    }
  })
})

describe('lockedRoles', () => {
  it('names the locked roles with the reason', () => {
    expect([...lockedRoles([researcher, reviewer, worker, planner])]).toEqual([
      ['worker', ALWAYS_ON]
    ])
  })
})

describe('barRoles (#201)', () => {
  const names = (roles: readonly LibraryRole[], rolesOn: Record<string, boolean> = {}) =>
    barRoles(roles, rolesOn).map((bar) => bar.name)

  it('has every built-in role in a new project, the roles that are on by default, and none of yours (#326)', () => {
    expect(names([researcher, librarian, reviewer, planner, worker, taskmaster])).toEqual([
      'taskmaster',
      'planner',
      'worker',
      'reviewer',
      'librarian'
    ])
  })

  it('has only the roles that are on, in the order of the Roles part', () => {
    const library = [scribe, librarian, researcher, reviewer, planner, worker, taskmaster]
    const rolesOn = { planner: false, researcher: true, scribe: true, taskmaster: true }
    expect(names(library, rolesOn)).toEqual(
      projectRoles(library, rolesOn)
        .filter((row) => row.on)
        .map((row) => row.name)
    )
    expect(names(library, rolesOn)).toEqual([
      'taskmaster',
      'worker',
      'reviewer',
      'librarian',
      'scribe',
      'researcher'
    ])
  })

  it('shows a role of yours while it is switched on, and not once it is off', () => {
    const library = [worker, reviewer, researcher]
    expect(names(library, { researcher: true })).toEqual(['worker', 'reviewer', 'researcher'])
    expect(names(library, { researcher: false })).toEqual(['worker', 'reviewer'])
    // A switch saved for a role whose file is gone shows nothing.
    expect(names([worker, reviewer], { researcher: true })).toEqual(['worker', 'reviewer'])
  })

  it('keeps the worker whatever is saved, and reads the facts, not the names', () => {
    const builder = role({ name: 'builder', title: 'Builder', step: 'build', source: 'built-in' })
    const yoursNamedWorker = role({ name: 'worker', title: 'Worker' })
    expect(names([builder, yoursNamedWorker], { builder: false })).toEqual(['builder'])
  })

  it("gives each its title, description and emblem: a built-in role's own, the shared one with a letter for yours", () => {
    expect(barRoles([reviewer, researcher], { researcher: true })).toEqual([
      {
        name: 'reviewer',
        title: 'Reviewer',
        description: 'The reviewer',
        emblem: { id: 'reviewer', letter: null, title: 'Reviewer' }
      },
      {
        name: 'researcher',
        title: 'Researcher',
        description: 'The researcher',
        emblem: { id: 'yours', letter: 'R', title: 'Researcher' }
      }
    ])
  })
})

describe('barStartRefusal (#201)', () => {
  it('lets a role that is on start', () => {
    expect(barStartRefusal(worker, 'worker', {})).toBeNull()
    expect(barStartRefusal(researcher, 'researcher', { researcher: true })).toBeNull()
  })

  it('refuses a role that is off in the project, with its title', () => {
    expect(barStartRefusal(researcher, 'researcher', {})).toBe(
      'The Researcher is switched off in this project.'
    )
    expect(barStartRefusal(planner, 'planner', { planner: false })).toBe(
      'The Planner is switched off in this project.'
    )
  })

  it('refuses a role that is not in the library', () => {
    expect(barStartRefusal(undefined, 'ghost', { ghost: true })).toBe(
      'There is no role "ghost" in the library.'
    )
  })
})

describe('the skills of a role (#196)', () => {
  const skilled = role({ name: 'planner', title: 'Planner', skills: ['grill-me', 'tdd'] })

  it("shows each row with its role file's own skills", () => {
    expect(
      projectRoles([worker, skilled], {}).map(({ name, skills }) => ({ name, skills }))
    ).toEqual([
      { name: 'worker', skills: [] },
      { name: 'planner', skills: ['grill-me', 'tdd'] }
    ])
  })

  it("gives each role's own skills by name, for the settings check", () => {
    expect([...ownSkills([worker, skilled])]).toEqual([
      ['worker', []],
      ['planner', ['grill-me', 'tdd']]
    ])
  })
})
