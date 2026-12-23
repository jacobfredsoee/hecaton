import { describe, expect, it } from 'vitest'
import type { RoleSource } from '../../shared/projects'
import type { RoleFacts } from '../roles/format'
import {
  clarifyAssignment,
  clarifyRole,
  defaultAssignment,
  newTeamApprovers,
  pickable,
  pickedFor,
  questionRole,
  roleAssignment,
  startingRoles,
  startsOn,
  stepRole,
  teamApprovers,
  teamRoles,
  teamStepRole,
  withChoice,
  withPick
} from './assignment'

type Role = RoleFacts & { source: RoleSource }

function role(name: string, facts: Partial<Role> = {}): Role {
  return {
    name,
    title: name,
    description: name,
    step: null,
    editsFiles: false,
    readOnlyFromBar: false,
    approvalCounts: false,
    model: null,
    effort: null,
    skills: [],
    source: 'built-in',
    ...facts
  }
}

// Made-up names, so nothing passes by being called worker or reviewer.
const builder = role('zebra', { step: 'build', editsFiles: true })
const checker = role('aardvark', { step: 'review', approvalCounts: true })
const roles = [checker, builder, role('scout')]

const names = (team: readonly { name: string }[]): string[] => team.map(({ name }) => name)

describe('teamRoles (#198)', () => {
  it('takes the role at build, then the roles at review, when nothing is saved', () => {
    expect(names(teamRoles(roles, {}))).toEqual(['zebra', 'aardvark'])
  })

  it('leaves the role at review out when the project has it off', () => {
    expect(names(teamRoles(roles, { aardvark: false }))).toEqual(['zebra'])
  })

  it('keeps the role at build, whatever is saved', () => {
    expect(names(teamRoles(roles, { zebra: false, aardvark: false }))).toEqual(['zebra'])
  })

  it('takes a role at lead that is on first (#211), and leaves out a role at before, also when it is on', () => {
    const made = [
      ...roles,
      role('lookout', { step: 'lead' }),
      role('planner-ish', { step: 'before' })
    ]
    const on = { lookout: true, 'planner-ish': true }
    expect(names(teamRoles(made, on))).toEqual(['lookout', 'zebra', 'aardvark'])
    expect(names(teamRoles(made, { lookout: false, 'planner-ish': true }))).toEqual([
      'zebra',
      'aardvark'
    ])
  })

  it('takes a role at after that is on, last (#217)', () => {
    const made = [role('archivist', { step: 'after' }), ...roles]
    expect(names(teamRoles(made, { archivist: true }))).toEqual(['zebra', 'aardvark', 'archivist'])
    expect(names(teamRoles(made, { archivist: false }))).toEqual(['zebra', 'aardvark'])
    expect(names(teamRoles(made, { archivist: true, aardvark: false }))).toEqual([
      'zebra',
      'archivist'
    ])
  })

  it('leaves out a role with no step, also when it is on', () => {
    expect(names(teamRoles([...roles, role('helper')], { helper: true, scout: true }))).toEqual([
      'zebra',
      'aardvark'
    ])
  })

  it('reads the facts and never the names', () => {
    const made = [
      role('worker'),
      role('reviewer', { approvalCounts: true }),
      role('mole', { step: 'review', approvalCounts: true }),
      ...roles
    ]
    expect(names(teamRoles(made, {}))).toEqual(['zebra', 'aardvark', 'mole'])
    expect(names(teamRoles(made, { mole: false }))).toEqual(['zebra', 'aardvark'])
  })

  it('takes a role of yours at review only when it is switched on', () => {
    const yours = role('owl', { step: 'review', source: 'yours' })
    expect(names(teamRoles([builder, yours], {}))).toEqual(['zebra'])
    expect(names(teamRoles([builder, yours], { owl: true }))).toEqual(['zebra', 'owl'])
  })
})

describe('defaultAssignment', () => {
  const assign = (rolesOn: Record<string, boolean> = {}) =>
    defaultAssignment({
      roles,
      rolesOn,
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })

  it('takes the role at build, then the roles at review, on the default model', () => {
    expect(assign()).toEqual({
      roles: [
        { role: 'zebra', model: null, effort: null },
        { role: 'aardvark', model: null, effort: null }
      ],
      checkout: 'worktree'
    })
  })

  it('is the role at build alone when the role at review is switched off (#198)', () => {
    expect(assign({ aardvark: false }).roles).toEqual([
      { role: 'zebra', model: null, effort: null }
    ])
  })

  it('uses the main checkout when the project allows it and no other team has it', () => {
    expect(
      defaultAssignment({
        roles,
        rolesOn: {},
        firstPairUsesMainCheckout: true,
        mainCheckoutInUse: false
      }).checkout
    ).toBe('main')
    expect(
      defaultAssignment({
        roles,
        rolesOn: {},
        firstPairUsesMainCheckout: true,
        mainCheckoutInUse: true
      }).checkout
    ).toBe('worktree')
  })

  it('has no roles when no role has the build or review step', () => {
    expect(
      defaultAssignment({
        roles: [role('worker', { editsFiles: true }), role('reviewer', { approvalCounts: true })],
        rolesOn: {},
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false
      }).roles
    ).toEqual([])
  })

  it("puts each role on the project's model for it, else the role file's, else the default (#39)", () => {
    const withFile = [
      role('aardvark', { step: 'review', approvalCounts: true, model: 'sonnet' }),
      role('zebra', { step: 'build', editsFiles: true })
    ]
    const assigned = (roleModels?: Record<string, string>) =>
      defaultAssignment({
        roles: withFile,
        rolesOn: {},
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false,
        ...(roleModels ? { roleModels } : {})
      }).roles
    expect(assigned()).toEqual([
      { role: 'zebra', model: null, effort: null },
      { role: 'aardvark', model: 'sonnet', effort: null }
    ])
    expect(assigned({ aardvark: 'opus', zebra: 'haiku' })).toEqual([
      { role: 'zebra', model: 'haiku', effort: null },
      { role: 'aardvark', model: 'opus', effort: null }
    ])
  })

  it("keeps one effort per role: the project's, else the role file's, else the default (#103)", () => {
    const withFile = [
      role('aardvark', { step: 'review', approvalCounts: true, effort: 'max' }),
      role('zebra', { step: 'build', editsFiles: true, model: 'opus' })
    ]
    const assigned = (roleEfforts?: Record<string, 'low' | 'high'>) =>
      defaultAssignment({
        roles: withFile,
        rolesOn: {},
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false,
        ...(roleEfforts ? { roleEfforts } : {})
      }).roles
    expect(assigned()).toEqual([
      { role: 'zebra', model: 'opus', effort: null },
      { role: 'aardvark', model: null, effort: 'max' }
    ])
    expect(assigned({ zebra: 'low', aardvark: 'high' })).toEqual([
      { role: 'zebra', model: 'opus', effort: 'low' },
      { role: 'aardvark', model: null, effort: 'high' }
    ])
  })
})

describe('startingRoles (#198)', () => {
  const facts = (made: readonly Role[]) => (name: string) =>
    made.find((candidate) => candidate.name === name)

  it('starts the roles at build, not the roles at review', () => {
    const assignment = defaultAssignment({
      roles,
      rolesOn: {},
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })
    expect(startingRoles(assignment, facts(roles))).toEqual(['zebra'])
  })

  it('starts only the role at lead in a team that has one, by its step (#211)', () => {
    const made = [...roles, role('lookout', { step: 'lead' })]
    const assignment = defaultAssignment({
      roles: made,
      rolesOn: { lookout: true },
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })
    expect(assignment.roles.map(({ role: name }) => name)).toEqual(['lookout', 'zebra', 'aardvark'])
    // The checkout is prepared at Start, as for any team.
    expect(assignment.checkout).toBe('worktree')
    expect(startingRoles(assignment, facts(made))).toEqual(['lookout'])
    // Switched off, Start starts the roles at build, as before.
    const off = defaultAssignment({
      roles: made,
      rolesOn: { lookout: false },
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })
    expect(startingRoles(off, facts(made))).toEqual(['zebra'])
  })

  it('picks by step, not by whether its approval counts', () => {
    const made = [builder, role('mole', { step: 'review' })]
    const assignment = defaultAssignment({
      roles: made,
      rolesOn: {},
      firstPairUsesMainCheckout: false,
      mainCheckoutInUse: false
    })
    expect(assignment.roles.map(({ role: name }) => name)).toEqual(['zebra', 'mole'])
    expect(startingRoles(assignment, facts(made))).toEqual(['zebra'])
  })
})

describe('newTeamApprovers (#197)', () => {
  it('counts the roles of a new team whose approval counts', () => {
    expect(newTeamApprovers(roles, {})).toBe(1)
    expect(
      newTeamApprovers([...roles, role('second', { step: 'review', approvalCounts: true })], {})
    ).toBe(2)
  })

  it('is none for a team with nobody whose approval counts', () => {
    expect(newTeamApprovers([builder, role('planner')], {})).toBe(0)
  })

  it('is none once the role at review is switched off (#198)', () => {
    expect(newTeamApprovers(roles, { aardvark: false })).toBe(0)
  })

  it('leaves out a role whose approval counts but that is in no team', () => {
    expect(newTeamApprovers([builder, role('judge', { approvalCounts: true })], {})).toBe(0)
  })
})

describe('teamApprovers (#245)', () => {
  it("counts the team's agents whose role's approval counts", () => {
    expect(teamApprovers(roles, ['zebra', 'aardvark'])).toBe(1)
  })

  it('counts each agent, also two of the same role', () => {
    expect(teamApprovers(roles, ['zebra', 'aardvark', 'aardvark'])).toBe(2)
  })

  it("goes by the role's approval alone, whatever its step", () => {
    const judge = role('judge', { approvalCounts: true })
    expect(teamApprovers([...roles, judge], ['judge', 'scout'])).toBe(1)
  })

  it('is none for a team with nobody whose approval counts', () => {
    expect(teamApprovers(roles, ['zebra', 'scout'])).toBe(0)
    expect(teamApprovers(roles, [])).toBe(0)
  })

  it('does not count an agent whose role is not loaded', () => {
    expect(teamApprovers(roles, ['zebra', 'heron'])).toBe(0)
  })
})

describe('clarifyRole (#206)', () => {
  // Made up, so nothing passes by being called planner.
  const asker = role('heron', { step: 'before' })

  it('is the role at the before step, once the project has it on', () => {
    expect(clarifyRole([...roles, asker], { heron: true })?.name).toBe('heron')
  })

  it('is the built-in role at before with nothing saved, as it is on by default (#326)', () => {
    expect(clarifyRole([...roles, asker], {})?.name).toBe('heron')
  })

  it('is none while the role at before is switched off', () => {
    expect(clarifyRole([...roles, asker], { heron: false })).toBeNull()
  })

  it('reads the step and never the name', () => {
    const named = role('planner', { step: 'build' })
    expect(clarifyRole([named], { planner: true })).toBeNull()
  })

  it('takes the first by name when several at before are on', () => {
    const second = role('egret', { step: 'before' })
    expect(clarifyRole([asker, second], { heron: true, egret: true })?.name).toBe('egret')
  })
})

describe('clarifyAssignment (#206)', () => {
  const asker = role('heron', { step: 'before', model: 'opus', effort: 'high' })

  it('is the role at before alone, with no checkout', () => {
    expect(clarifyAssignment({ roles: [...roles, asker], rolesOn: { heron: true } })).toEqual({
      roles: [{ role: 'heron', model: 'opus', effort: 'high' }],
      checkout: 'none'
    })
  })

  it("puts it on the project's model and effort for the role", () => {
    expect(
      clarifyAssignment({
        roles: [asker],
        rolesOn: { heron: true },
        roleModels: { heron: 'sonnet' },
        roleEfforts: { heron: 'low' }
      })?.roles
    ).toEqual([{ role: 'heron', model: 'sonnet', effort: 'low' }])
  })

  it('is none when the project has no role at before on', () => {
    expect(clarifyAssignment({ roles: [...roles, asker], rolesOn: { heron: false } })).toBeNull()
  })
})

describe('stepRole (#208)', () => {
  const made = [
    ...roles,
    role('lookout', { step: 'lead' }),
    role('planner-ish', { step: 'before' }),
    role('archivist', { step: 'after' })
  ]

  it('is the role the project has on at the step, by its step and never its name', () => {
    const on = { 'planner-ish': true, archivist: true }
    expect(stepRole(made, on, 'before')?.name).toBe('planner-ish')
    expect(stepRole(made, on, 'build')?.name).toBe('zebra')
    expect(stepRole(made, on, 'review')?.name).toBe('aardvark')
    expect(stepRole(made, on, 'after')?.name).toBe('archivist')
  })

  it('is none at a step whose role is off', () => {
    expect(stepRole(made, { 'planner-ish': false }, 'before')).toBeNull()
    expect(stepRole(made, { archivist: false }, 'after')).toBeNull()
    expect(stepRole(made, { aardvark: false }, 'review')).toBeNull()
  })
})

describe('roleAssignment', () => {
  const worker = role('worker', { model: 'sonnet', effort: 'low' })

  it("takes the project's setting for the role, then the role file, else null", () => {
    expect(
      roleAssignment(worker, { roleModels: { worker: 'opus' }, roleEfforts: { worker: 'max' } })
    ).toEqual({
      role: 'worker',
      model: 'opus',
      effort: 'max'
    })
    expect(roleAssignment(worker, { roleModels: {}, roleEfforts: {} })).toEqual({
      role: 'worker',
      model: 'sonnet',
      effort: 'low'
    })
    expect(roleAssignment(role('worker'), {})).toEqual({
      role: 'worker',
      model: null,
      effort: null
    })
  })

  it('never reads a role name off the prototype (#377)', () => {
    expect(roleAssignment(role('constructor'), { roleModels: {}, roleEfforts: {} })).toEqual({
      role: 'constructor',
      model: null,
      effort: null
    })
  })

  // #432: what the role that leads the issue chose.
  it("takes the lead's choice over the role file, and the project's setting over it", () => {
    const chosen = { model: 'haiku', effort: 'high' } as const
    expect(roleAssignment(worker, {}, chosen)).toEqual({
      role: 'worker',
      model: 'haiku',
      effort: 'high'
    })
    expect(roleAssignment(worker, { roleModels: { worker: 'opus' } }, chosen)).toEqual({
      role: 'worker',
      model: 'opus',
      effort: 'high'
    })
    // A part it did not choose comes from the role file.
    expect(roleAssignment(worker, {}, { effort: 'max' })).toEqual({
      role: 'worker',
      model: 'sonnet',
      effort: 'max'
    })
  })
})

// #432: a choice of the role that leads the issue, kept in the team's assignment.
describe('withChoice', () => {
  const team = {
    roles: [
      { role: 'taskmaster', model: null, effort: null },
      { role: 'worker', model: 'opus', effort: null }
    ],
    checkout: 'worktree' as const
  }

  it("keeps it on the role's entry, which runs on it", () => {
    expect(withChoice(team, role('worker'), {}, { model: 'sonnet', effort: 'high' })).toEqual({
      roles: [
        { role: 'taskmaster', model: null, effort: null },
        {
          role: 'worker',
          model: 'sonnet',
          effort: 'high',
          chosen: { model: 'sonnet', effort: 'high' }
        }
      ],
      checkout: 'worktree'
    })
  })

  it('adds to what it chose before, a later choice of the same part winning', () => {
    const once = withChoice(team, role('worker'), {}, { model: 'sonnet' })
    const twice = withChoice(once, role('worker'), {}, { effort: 'low' })
    expect(twice.roles[1]).toEqual({
      role: 'worker',
      model: 'sonnet',
      effort: 'low',
      chosen: { model: 'sonnet', effort: 'low' }
    })
    expect(withChoice(twice, role('worker'), {}, { model: 'haiku' }).roles[1]?.chosen).toEqual({
      model: 'haiku',
      effort: 'low'
    })
  })

  it('keeps that the lead picked the role (#222)', () => {
    const picked = {
      ...team,
      roles: [{ role: 'worker', model: null, effort: null, picked: true as const }]
    }
    expect(withChoice(picked, role('worker'), {}, { effort: 'low' }).roles).toEqual([
      { role: 'worker', model: null, effort: 'low', chosen: { effort: 'low' }, picked: true }
    ])
  })

  it('adds a role the team does not list yet, such as the role at before', () => {
    const planner = role('planner', { step: 'before', effort: 'max' })
    expect(withChoice(team, planner, {}, { model: 'haiku' }).roles).toEqual([
      ...team.roles,
      { role: 'planner', model: 'haiku', effort: 'max', chosen: { model: 'haiku' } }
    ])
  })
})

// #432: an agent runs on the lead's choice from its first start, and keeps what it ran on.
describe('startsOn', () => {
  const chosen = {
    roles: [
      { role: 'worker', model: 'sonnet', effort: 'high' as const, chosen: { model: 'sonnet' } }
    ]
  }
  const agent = {
    role: 'worker',
    model: null,
    effort: null,
    sessionId: null
  }
  const worker = role('worker', { effort: 'high' })

  it("starts an agent never started on its role's choice", () => {
    expect(startsOn(agent, chosen, worker, {})).toEqual({ model: 'sonnet', effort: 'high' })
  })

  it("lets the project's setting made since the choice win", () => {
    expect(startsOn(agent, chosen, worker, { roleModels: { worker: 'opus' } })).toEqual({
      model: 'opus',
      effort: 'high'
    })
  })

  it('keeps what its record gives with no choice, once started, and for a question', () => {
    const own = { model: 'opus', effort: 'low' as const }
    expect(startsOn({ ...agent, ...own }, { roles: [] }, worker, {})).toEqual(own)
    expect(startsOn({ ...agent, ...own, sessionId: 's1' }, chosen, worker, {})).toEqual(own)
    expect(startsOn({ ...agent, ...own, question: '001-x.md' }, chosen, worker, {})).toEqual(own)
  })
})

describe('a project role (#533)', () => {
  // The built-in roles at each step, and a project role at each, made to come
  // first by name, all on: the project's are never taken unless the lead
  // picks one (#222).
  const lead = role('lookout', { step: 'lead' })
  const before = role('scribe', { step: 'before' })
  const after = role('keeper', { step: 'after', editsFiles: true, readOnlyFromBar: true })
  const library = [lead, before, builder, checker, after]
  const variants = (['before', 'build', 'review', 'after'] as const).map((step) =>
    role(`a-${step}`, {
      step,
      source: 'project',
      approvalCounts: step === 'review',
      readOnlyFromBar: step === 'after'
    })
  )
  const withVariants = [...variants, ...library]
  const allOn = Object.fromEntries(withVariants.map((candidate) => [candidate.name, true]))

  it('is in no team, even while it is on: each step takes the built-in role', () => {
    expect(names(teamRoles(withVariants, allOn))).toEqual([
      'lookout',
      'zebra',
      'aardvark',
      'keeper'
    ])
    expect(names(teamRoles(withVariants, {}))).toEqual(['lookout', 'zebra', 'aardvark', 'keeper'])
    expect(
      defaultAssignment({
        roles: withVariants,
        rolesOn: allOn,
        firstPairUsesMainCheckout: false,
        mainCheckoutInUse: false
      }).roles.map((entry) => entry.role)
    ).toEqual(['lookout', 'zebra', 'aardvark', 'keeper'])
  })

  it('never clarifies an issue: Clarify takes the built-in role at before', () => {
    expect(clarifyRole(withVariants, allOn)?.name).toBe('scribe')
    expect(clarifyAssignment({ roles: withVariants, rolesOn: allOn })?.roles).toEqual([
      { role: 'scribe', model: null, effort: null }
    ])
    // With the built-in role off, there is no Clarify, whatever project role is on.
    expect(clarifyRole(withVariants, { ...allOn, scribe: false })).toBeNull()
  })

  it('is never the role at a step, such as for a planning round or a step the lead starts', () => {
    expect(stepRole(withVariants, allOn, 'before')?.name).toBe('scribe')
    expect(stepRole(withVariants, allOn, 'build')?.name).toBe('zebra')
    expect(stepRole(withVariants, allOn, 'review')?.name).toBe('aardvark')
    expect(stepRole(withVariants, allOn, 'after')?.name).toBe('keeper')
    expect(stepRole(withVariants, { ...allOn, keeper: false }, 'after')).toBeNull()
  })

  it('is never asked a question, also when it is read-only from the bar', () => {
    expect(questionRole(withVariants, allOn)?.name).toBe('keeper')
    expect(questionRole(withVariants, { ...allOn, keeper: false })).toBeNull()
  })

  it('gives no approval to a new team, as it joins none', () => {
    expect(newTeamApprovers(withVariants, allOn)).toBe(1)
    expect(newTeamApprovers(withVariants, { ...allOn, aardvark: false })).toBe(0)
  })
})

// #222: the role that leads the issue picks the role that runs a step.
describe('withPick', () => {
  const lead = role('lookout', { step: 'lead' })
  const variant = role('game-dev', { step: 'build', source: 'project', model: 'opus' })
  const library = [lead, builder, checker, variant]
  const facts = (name: string) => library.find((candidate) => candidate.name === name)
  const team = {
    roles: [
      { role: 'lookout', model: null, effort: null },
      { role: 'zebra', model: null, effort: null, chosen: { effort: 'low' as const } },
      { role: 'aardvark', model: null, effort: null }
    ],
    checkout: 'worktree' as const
  }

  it("takes the place of the role at its step, where it was, keeping the lead's choice there", () => {
    expect(withPick(team, variant, {}, facts)).toEqual({
      roles: [
        { role: 'lookout', model: null, effort: null },
        {
          role: 'game-dev',
          model: 'opus',
          effort: 'low',
          chosen: { effort: 'low' },
          picked: true
        },
        { role: 'aardvark', model: null, effort: null }
      ],
      checkout: 'worktree'
    })
  })

  it("runs on the project's setting for the picked role, over its role file", () => {
    const picked = withPick(team, variant, { roleModels: { 'game-dev': 'sonnet' } }, facts)
    expect(picked.roles[1]).toMatchObject({ role: 'game-dev', model: 'sonnet' })
  })

  it('never leaves two roles at one step: a second pick takes the place of the first', () => {
    const once = withPick(team, variant, {}, facts)
    const back = withPick(once, builder, {}, facts)
    expect(back.roles.map((entry) => entry.role)).toEqual(['lookout', 'zebra', 'aardvark'])
    expect(back.roles[1]).toEqual({
      role: 'zebra',
      model: null,
      effort: 'low',
      chosen: { effort: 'low' },
      picked: true
    })
  })

  it('adds the role at a step the team lists no role at yet, such as the role at before', () => {
    const planner = role('planner-ish', { step: 'before', source: 'project' })
    const picked = withPick(team, planner, {}, (name) =>
      name === 'planner-ish' ? planner : facts(name)
    )
    expect(picked.roles).toEqual([
      ...team.roles,
      { role: 'planner-ish', model: null, effort: null, picked: true }
    ])
  })
})

describe('pickedFor and teamStepRole', () => {
  const before = role('scribe', { step: 'before' })
  const variant = role('game-scribe', { step: 'before', source: 'project' })
  const library = [before, builder, checker, variant]
  const facts = (name: string) => library.find((candidate) => candidate.name === name)
  const none = { roles: [] }
  const picked = {
    roles: [{ role: 'game-scribe', model: null, effort: null, picked: true as const }]
  }

  it('is the role the lead picked for the step, by its facts', () => {
    expect(pickedFor(picked, 'before', facts)).toBe('game-scribe')
    expect(pickedFor(picked, 'build', facts)).toBeNull()
    expect(pickedFor(none, 'before', facts)).toBeNull()
    // An entry the lead did not pick, such as one a choice added, is no pick.
    const chosen = { roles: [{ role: 'game-scribe', model: null, effort: null }] }
    expect(pickedFor(chosen, 'before', facts)).toBeNull()
  })

  it('adds the picked role at its step while it is on, else the role the project has on there', () => {
    expect(teamStepRole(library, {}, picked, 'before')?.name).toBe('game-scribe')
    expect(teamStepRole(library, {}, picked, 'build')?.name).toBe('zebra')
    expect(teamStepRole(library, {}, none, 'before')?.name).toBe('scribe')
    // Switched off since, or no longer loaded: the built-in role.
    expect(teamStepRole(library, { 'game-scribe': false }, picked, 'before')?.name).toBe('scribe')
    expect(teamStepRole([before, builder], {}, picked, 'before')?.name).toBe('scribe')
  })
})

describe('pickable', () => {
  const before = role('scribe', { step: 'before' })
  const after = role('keeper', { step: 'after' })
  const library = [
    role('lookout', { step: 'lead' }),
    before,
    builder,
    checker,
    after,
    role('game-dev', { step: 'build', source: 'project' }),
    role('level-dev', { step: 'build', source: 'project' }),
    role('tester', { step: 'review', source: 'project' }),
    role('helper', { source: 'yours' })
  ]

  it('lists each step with a project role on, its built-in role first, in the order of the path', () => {
    expect(
      pickable(library, {}).map(({ step, builtIn, variants }) => [
        step,
        builtIn.name,
        names(variants)
      ])
    ).toEqual([
      ['build', 'zebra', ['game-dev', 'level-dev']],
      ['review', 'aardvark', ['tester']]
    ])
  })

  it('leaves out a project role that is off, and a step whose built-in role is off', () => {
    const off = { 'level-dev': false, aardvark: false }
    expect(pickable(library, off).map(({ step, variants }) => [step, names(variants)])).toEqual([
      ['build', ['game-dev']]
    ])
  })

  it('is empty with no project role on', () => {
    expect(pickable([before, builder, checker, after], {})).toEqual([])
    expect(pickable(library, { 'game-dev': false, 'level-dev': false, tester: false })).toEqual([])
  })
})
