import { describe, expect, it } from 'vitest'
import { conflictSide, isDoc } from './conflicts'

describe('isDoc (#218)', () => {
  it('counts a file in the wiki folder, in docs/, or Markdown in the top folder as a doc', () => {
    expect(isDoc('docs/wiki/pairs.md', 'docs/wiki')).toBe(true)
    expect(isDoc('docs/design.md', 'docs/wiki')).toBe(true)
    expect(isDoc('docs/images/flow.png', 'docs/wiki')).toBe(true)
    expect(isDoc('README.md', 'docs/wiki')).toBe(true)
    expect(isDoc('CLAUDE.md', 'docs/wiki')).toBe(true)
  })

  it('counts everything else as code, also Markdown in other folders', () => {
    expect(isDoc('resources/roles/worker.md', 'docs/wiki')).toBe(false)
    expect(isDoc('resources/skills/implementing/SKILL.md', 'docs/wiki')).toBe(false)
    expect(isDoc('src/main/pairs/team.ts', 'docs/wiki')).toBe(false)
    expect(isDoc('package.json', 'docs/wiki')).toBe(false)
    // A folder whose name only starts like docs.
    expect(isDoc('docsite/index.md', 'docs/wiki')).toBe(false)
  })

  it('follows the wiki folder to wherever the project keeps it', () => {
    expect(isDoc('handbook/wiki/pairs.md', 'handbook/wiki')).toBe(true)
    expect(isDoc('handbook/wiki/pairs.md', 'docs/wiki')).toBe(false)
    expect(isDoc('handbook/other.md', 'handbook/wiki')).toBe(false)
    // docs/ stays a doc folder when the wiki is elsewhere.
    expect(isDoc('docs/design.md', 'handbook/wiki')).toBe(true)
  })
})

describe('conflictSide (#218)', () => {
  const wiki = 'handbook/wiki'

  it('sorts a list into docs only, code only or both', () => {
    expect(conflictSide(['handbook/wiki/pairs.md', 'docs/design.md', 'README.md'], wiki)).toBe(
      'docs'
    )
    expect(conflictSide(['src/main/pairs/team.ts', 'resources/roles/worker.md'], wiki)).toBe('code')
    expect(conflictSide(['handbook/wiki/pairs.md', 'src/main/pairs/team.ts'], wiki)).toBe('both')
    expect(conflictSide(['README.md', 'resources/roles/worker.md'], wiki)).toBe('both')
  })

  it('has no side for no files', () => {
    expect(conflictSide([], wiki)).toBeNull()
  })
})
