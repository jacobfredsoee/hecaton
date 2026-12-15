import { describe, expect, it } from 'vitest'
import {
  ALWAYS_ON,
  barRoles,
  barStartRefusal,
  lockedRoles,
  ownSkills,
  projectRoles,
  roleIsOn,
  stepIsOn,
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

  it('has the built-in roles at the other steps off by default', () => {
    expect(summary([planner, taskmaster, librarian])).toEqual([
      { name: 'taskmaster', on: false, locked: null },
      { name: 'planner', on: false, locked: null },
      { name: 'librarian', on: false, locked: null }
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
      { name: 'lookout', on: false, locked: null },
      { name: 'scout', on: false, locked: null },
      { name: 'zebra', on: true, locked: ALWAYS_ON },
      { name: 'aardvark', on: true, locked: null },
      { name: 'archivist', on: false, locked: null },
      { name: 'helper', on: false, locked: null }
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
      { name: 'planner', on: false, locked: null },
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
        on: true,
        locked: null,
        model: 'opus',
        effort: 'high',
        skills: ['grill-me']
      }
    ])
  })

  it('never reads a saved switch off the prototype', () => {
    const odd = role({ name: 'constructor', title: 'Constructor' })
    expect(summary([odd], {})).toEqual([{ name: 'constructor', on: false, locked: null }])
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

describe('stepIsOn (#215)', () => {
  it('says whether a role at the step is on, as the switches say', () => {
    const roles = [worker, reviewer, librarian]
    expect(stepIsOn(roles, {}, 'after')).toBe(false)
    expect(stepIsOn(roles, { librarian: true }, 'after')).toBe(true)
    expect(stepIsOn(roles, { librarian: false }, 'after')).toBe(false)
    expect(stepIsOn(roles, {}, 'review')).toBe(true)
    expect(stepIsOn(roles, { reviewer: false }, 'review')).toBe(false)
    expect(stepIsOn([worker, reviewer], { librarian: true }, 'after')).toBe(false)
  })

  it('reads the facts, not the names', () => {
    const keeper = role({ name: 'keeper', title: 'Keeper', step: 'after', source: 'built-in' })
    const named = role({ name: 'librarian', title: 'Librarian', step: null, source: 'built-in' })
    expect(stepIsOn([worker, keeper], { keeper: true }, 'after')).toBe(true)
    expect(stepIsOn([worker, named], { librarian: true }, 'after')).toBe(false)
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

  it('has the worker and the reviewer in a new project, the roles that are on by default', () => {
    expect(names([researcher, reviewer, worker])).toEqual(['worker', 'reviewer'])
  })

  it('has only the roles that are on, in the order of the Roles part', () => {
    const library = [scribe, librarian, researcher, reviewer, planner, worker, taskmaster]
    const rolesOn = { librarian: true, researcher: true, scribe: true, taskmaster: true }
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
