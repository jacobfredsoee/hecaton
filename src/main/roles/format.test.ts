import { describe, expect, it } from 'vitest'
import { parseProjectRoleFile, parseRoleFile, placeholdersOf } from './format'

const FACTS = {
  name: 'reviewer',
  title: 'Reviewer',
  description: 'Reviews the pull request and gives a verdict',
  step: 'review',
  'edits-files': 'false',
  'approval-counts': 'true',
  skills: '[]'
}

function file(
  facts: Record<string, string | undefined> = {},
  brief = 'You are the reviewer for {{issue}} in {{repo}}.'
): string {
  const lines = Object.entries({ ...FACTS, ...facts })
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n${brief}\n`
}

function error(text: string): string {
  const result = parseRoleFile(text, 'reviewer.md')
  if (result.ok) throw new Error('expected an error')
  return result.error
}

describe('parseRoleFile', () => {
  it('reads the facts and the brief, and lists the placeholders', () => {
    expect(parseRoleFile(file(), 'reviewer.md')).toEqual({
      ok: true,
      role: {
        name: 'reviewer',
        title: 'Reviewer',
        description: 'Reviews the pull request and gives a verdict',
        step: 'review',
        editsFiles: false,
        readOnlyFromBar: false,
        approvalCounts: true,
        skills: [],
        model: null,
        effort: null,
        brief: 'You are the reviewer for {{issue}} in {{repo}}.',
        placeholders: ['issue', 'repo']
      }
    })
  })

  it.each([
    ['step', 'lead', { step: 'lead' }],
    ['step', 'before', { step: 'before' }],
    ['step', 'build', { step: 'build' }],
    ['step', 'review', { step: 'review' }],
    ['step', 'after', { step: 'after' }],
    ['edits-files', 'true', { editsFiles: true }],
    ['edits-files', 'false', { editsFiles: false }],
    ['approval-counts', 'true', { approvalCounts: true }],
    ['approval-counts', 'false', { approvalCounts: false }],
    ['read-only-from-bar', 'true', { readOnlyFromBar: true }],
    ['read-only-from-bar', 'false', { readOnlyFromBar: false }]
  ])('accepts %s: %s', (key, value, expected) => {
    const result = parseRoleFile(file({ [key]: value }), 'r.md')
    expect(result).toMatchObject({ ok: true, role: expected })
  })

  it.each([
    ['step', 'merge', '"step" must be lead, before, build, review or after, not "merge".'],
    ['step', 'Build', '"step" must be lead, before, build, review or after, not "Build".'],
    ['step', '', '"step" needs a value. For a role with no step, leave the line out.'],
    ['step', '[build, review]', '"step" is one step, not a list.'],
    ['edits-files', 'yes', '"edits-files" must be true or false, not "yes".'],
    ['approval-counts', '1', '"approval-counts" must be true or false, not "1".'],
    ['read-only-from-bar', 'yes', '"read-only-from-bar" must be true or false, not "yes".'],
    ['read-only-from-bar', 'True', '"read-only-from-bar" must be true or false, not "True".'],
    ['read-only-from-bar', '', '"read-only-from-bar" needs a value.'],
    ['name', 'Reviewer', '"name" must be lower-case letters, digits and dashes, not "Reviewer".'],
    [
      'name',
      'code_review',
      '"name" must be lower-case letters, digits and dashes, not "code_review".'
    ],
    ['name', '-reviewer', '"name" must be lower-case letters, digits and dashes, not "-reviewer".'],
    ['title', '""', '"title" needs a value.'],
    ['skills', 'grill-me', '"skills" must be a list, for example [] or [grill-me].'],
    ['skills', '[grill-me, "bad skill"]', '"bad skill" is not a skill name.'],
    ['skills', '[grill-me', '"skills" opens a list with [ but does not close it with ].']
  ])('refuses %s: %s', (key, value, message) => {
    expect(error(file({ [key]: value }))).toBe(`reviewer.md: ${message}`)
  })

  it.each(['name', 'title', 'description', 'edits-files', 'approval-counts'])(
    'refuses a file without %s',
    (key) => {
      expect(error(file({ [key]: undefined }))).toBe(`reviewer.md: The fact "${key}" is missing.`)
    }
  )

  it('reads a file without read-only-from-bar as a role that is not read-only from the bar (#214)', () => {
    expect(parseRoleFile(file(), 'r.md')).toMatchObject({
      ok: true,
      role: { readOnlyFromBar: false }
    })
  })

  it("reads a file with no step as a role in no issue's path", () => {
    expect(parseRoleFile(file({ step: undefined }), 'r.md')).toMatchObject({
      ok: true,
      role: { step: null }
    })
  })

  it('catches a step given twice', () => {
    expect(error(file().replace('step: review\n', 'step: review\nstep: build\n'))).toBe(
      'reviewer.md: The fact "step" is given twice.'
    )
  })

  describe('the retired facts belongs-to and started-by (#194)', () => {
    it.each([
      ['issue', 'app'],
      ['project', 'you'],
      ['team', 'taskmaster'],
      ['[issue, project]', ''],
      ['"quoted"', '[]']
    ])('reads and ignores belongs-to: %s and started-by: %s', (belongsTo, startedBy) => {
      const parsed = parseRoleFile(
        file({ 'belongs-to': belongsTo, 'started-by': startedBy }),
        'r.md'
      )
      expect(parsed).toEqual(parseRoleFile(file(), 'r.md'))
    })

    it('ignores them in a role with no step too', () => {
      const parsed = parseRoleFile(
        file({ step: undefined, 'belongs-to': 'project', 'started-by': 'you' }),
        'r.md'
      )
      expect(parsed).toEqual(parseRoleFile(file({ step: undefined }), 'r.md'))
      expect(parsed).toMatchObject({ ok: true, role: { step: null } })
    })
  })

  it('treats skills as optional, and reads both list forms', () => {
    expect(parseRoleFile(file({ skills: undefined }), 'r.md')).toMatchObject({
      ok: true,
      role: { skills: [] }
    })
    expect(parseRoleFile(file({ skills: '[grill-me, "plugin:skill"]' }), 'r.md')).toMatchObject({
      ok: true,
      role: { skills: ['grill-me', 'plugin:skill'] }
    })
    const block = file({ skills: '' }).replace('skills: \n', 'skills:\n  - grill-me\n  - duo\n')
    expect(parseRoleFile(block, 'r.md')).toMatchObject({
      ok: true,
      role: { skills: ['grill-me', 'duo'] }
    })
  })

  it('catches an unknown fact, such as a typo', () => {
    expect(error(file({ 'approval-count': 'true' }))).toBe(
      'reviewer.md: Unknown fact "approval-count". The facts are: name, title, description, step, edits-files, read-only-from-bar, approval-counts, skills, model, effort.'
    )
  })

  it('catches a fact given twice', () => {
    expect(error(file().replace('title: Reviewer\n', 'title: Reviewer\ntitle: Again\n'))).toBe(
      'reviewer.md: The fact "title" is given twice.'
    )
  })

  it.each([
    ['no facts block', 'Just a brief.', 'A role file starts with a line of three dashes'],
    ['an unclosed facts block', '---\nname: x\n', 'The facts must end with a line of three dashes'],
    [
      'a line that is not a fact',
      file().replace('title: Reviewer', 'title Reviewer'),
      'Line 3: write each fact as "name: value".'
    ],
    [
      'a stray list item',
      file().replace('title: Reviewer', '  - item'),
      'a list item must follow a fact'
    ],
    ['an empty brief', file({}, ''), 'The brief, below the facts, is empty.']
  ])('explains %s', (_label, text, message) => {
    expect(error(text)).toContain(message)
  })

  it('reads quoted values, comments, a byte order mark and Windows line endings', () => {
    const text =
      `\uFEFF${file({ title: '"Code reviewer: strict"' }).replace('name: reviewer', '# the id\nname: reviewer')}`.replace(
        /\n/g,
        '\r\n'
      )
    expect(parseRoleFile(text, 'r.md')).toMatchObject({
      ok: true,
      role: { title: 'Code reviewer: strict' }
    })
  })

  describe('the model fact (#39)', () => {
    const withModel = (line: string) =>
      `---\nname: planner\ntitle: Planner\ndescription: Plans.\nedits-files: false\napproval-counts: false\n${line}\n---\n\nPlan.\n`

    it.each(['opus', 'sonnet', 'fable', 'claude-opus-5-5', 'claude-sonnet-5-5[1m]'])(
      'accepts %s',
      (model) => {
        const parsed = parseRoleFile(withModel(`model: ${model}`), 'planner.md')
        expect(parsed).toMatchObject({ ok: true, role: { model } })
      }
    )

    it('leaves the model out for your Claude Code default', () => {
      expect(parseRoleFile(withModel(''), 'planner.md')).toMatchObject({
        ok: true,
        role: { model: null }
      })
    })

    it.each([
      [
        'Opus 5',
        '"model" must be an alias such as opus or sonnet, or a full model name such as claude-opus-5-5, not "Opus 5".'
      ],
      [
        '--dangerously',
        '"model" must be an alias such as opus or sonnet, or a full model name such as claude-opus-5-5, not "--dangerously".'
      ],
      ['[opus, sonnet]', '"model" is one model, not a list.']
    ])('rejects %s', (model, error) => {
      expect(parseRoleFile(withModel(`model: ${model}`), 'planner.md')).toEqual({
        ok: false,
        error: `planner.md: ${error}`
      })
    })
  })

  describe('the effort fact (#103)', () => {
    const withEffort = (line: string) =>
      `---\nname: planner\ntitle: Planner\ndescription: Plans.\nedits-files: false\napproval-counts: false\nmodel: opus\n${line}\n---\n\nPlan.\n`

    it.each(['low', 'medium', 'high', 'xhigh', 'max'])('accepts %s', (effort) => {
      expect(parseRoleFile(withEffort(`effort: ${effort}`), 'planner.md')).toMatchObject({
        ok: true,
        role: { model: 'opus', effort }
      })
    })

    it('leaves the effort out for your Claude Code default', () => {
      expect(parseRoleFile(withEffort(''), 'planner.md')).toMatchObject({
        ok: true,
        role: { effort: null }
      })
    })

    it.each([
      ['huge', '"effort" must be low, medium, high, xhigh or max, not "huge".'],
      ['High', '"effort" must be low, medium, high, xhigh or max, not "High".'],
      ['[low, high]', '"effort" is one level, not a list.']
    ])('makes the role file invalid for %s', (effort, error) => {
      expect(parseRoleFile(withEffort(`effort: ${effort}`), 'planner.md')).toEqual({
        ok: false,
        error: `planner.md: ${error}`
      })
    })
  })
})

describe('parseProjectRoleFile (#533)', () => {
  const PROJECT_FACTS = {
    name: 'game-dev',
    title: 'Game dev',
    description: 'Builds gameplay in Godot, with game design and game feel in mind',
    step: 'build',
    skills: '[game-dev]'
  }

  function projectFile(facts: Record<string, string | undefined> = {}, brief = ''): string {
    const lines = Object.entries({ ...PROJECT_FACTS, ...facts })
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}: ${value}`)
    return `---\n${lines.join('\n')}\n---\n${brief}`
  }

  function projectError(text: string): string {
    const result = parseProjectRoleFile(text, 'game-dev.md')
    if (result.ok) throw new Error('expected an error')
    return result.error
  }

  it('reads its facts, with nothing after them', () => {
    expect(parseProjectRoleFile(projectFile(), 'game-dev.md')).toEqual({
      ok: true,
      role: {
        name: 'game-dev',
        title: 'Game dev',
        description: 'Builds gameplay in Godot, with game design and game feel in mind',
        step: 'build',
        skills: ['game-dev'],
        model: null,
        effort: null,
        brief: ''
      }
    })
  })

  it('reads a model and an effort, and no skills, as any role file does', () => {
    expect(
      parseProjectRoleFile(
        projectFile({ skills: undefined, model: 'sonnet', effort: 'high' }),
        'game-dev.md'
      )
    ).toMatchObject({ ok: true, role: { skills: [], model: 'sonnet', effort: 'high' } })
  })

  it.each(['before', 'build', 'review', 'after'])('accepts step: %s', (step) => {
    expect(parseProjectRoleFile(projectFile({ step }), 'game-dev.md')).toMatchObject({
      ok: true,
      role: { step }
    })
  })

  it('gives the text after its facts to the loader, which refuses it', () => {
    expect(
      parseProjectRoleFile(projectFile({}, '\nYou build games.\n'), 'game-dev.md')
    ).toMatchObject({ ok: true, role: { brief: 'You build games.' } })
  })

  it.each([
    [
      'step: lead',
      { step: 'lead' },
      'A project role cannot lead an issue: "step" must be before, build, review or after.'
    ],
    [
      'no step',
      { step: undefined },
      'A project role needs a "step": before, build, review or after. It is a variant of the built-in role at that step.'
    ],
    [
      'an empty step',
      { step: '' },
      'A project role needs a "step": before, build, review or after. It is a variant of the built-in role at that step.'
    ],
    [
      'a step that is not one',
      { step: 'biuld' },
      '"step" must be before, build, review or after, not "biuld".'
    ],
    ['two steps', { step: '[build, review]' }, '"step" is one step, not a list.'],
    [
      'edits-files',
      { 'edits-files': 'true' },
      'A project role takes "edits-files" from the built-in role at its step. Remove the line.'
    ],
    [
      'approval-counts',
      { 'approval-counts': 'false' },
      'A project role takes "approval-counts" from the built-in role at its step. Remove the line.'
    ],
    [
      'read-only-from-bar',
      { 'read-only-from-bar': 'false' },
      'A project role takes "read-only-from-bar" from the built-in role at its step. Remove the line.'
    ],
    ['no name', { name: undefined }, 'The fact "name" is missing.'],
    ['no title', { title: undefined }, 'The fact "title" is missing.'],
    ['no description', { description: undefined }, 'The fact "description" is missing.'],
    [
      'a name that is not one',
      { name: 'Game_dev' },
      '"name" must be lower-case letters, digits and dashes, not "Game_dev".'
    ],
    ['a skill that is not one', { skills: '["game dev"]' }, '"game dev" is not a skill name.'],
    ['an unknown fact', { brief: 'none' }, 'Unknown fact "brief".']
  ])('refuses a file with %s', (_label, facts, message) => {
    expect(projectError(projectFile(facts))).toContain(`game-dev.md: ${message}`)
  })

  it('refuses a file that is not a role file, as any role file', () => {
    expect(projectError('Just some text.')).toBe(
      'game-dev.md: A role file starts with a line of three dashes (---), then its facts.'
    )
  })
})

describe('placeholdersOf', () => {
  it('lists each placeholder once, in the order it first appears', () => {
    expect(placeholdersOf('{{issue}} and {{repo}}, then {{issue}} again')).toEqual([
      'issue',
      'repo'
    ])
  })

  it('skips text that is not a placeholder', () => {
    expect(placeholdersOf('{{ 1bad }} {{}} {single} plain')).toEqual([])
  })
})
