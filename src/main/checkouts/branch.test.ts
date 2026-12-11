import { describe, expect, it } from 'vitest'
import { branchSlug, issueBranch } from './branch'

describe('branchSlug', () => {
  it.each([
    ['Mirror figure', 'mirror-figure'],
    ['Økonomi: vis årets tal på forsiden', 'okonomi-vis-arets-tal-pa-forsiden'],
    ['Fix Æblegrød & søde sager', 'fix-aeblegrod-sode-sager'],
    ['Support a/b paths and ../escapes', 'support-a-b-paths-and-escapes'],
    [`Handle "quotes" and 'apostrophes'`, 'handle-quotes-and-apostrophes'],
    ['Run `rm -rf /` safely; $(whoami)', 'run-rm-rf-safely-whoami'],
    ['!!! ??? ###', 'issue'],
    ['🙂🙃', 'issue'],
    ['', 'issue'],
    ['--leading and trailing--', 'leading-and-trailing']
  ])('makes %j into %j', (title, slug) => {
    expect(branchSlug(title)).toBe(slug)
  })

  it('keeps a 300-character title to 40 characters, never ending in a dash', () => {
    const slug = branchSlug(`${'word '.repeat(60)}`)
    expect(slug.length).toBeLessThanOrEqual(40)
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('gives only letters, digits and single dashes for any title', () => {
    for (const title of [
      'a\u0000b',
      'tab\there',
      'new\nline',
      'C:\\windows\\path',
      'x'.repeat(300)
    ]) {
      expect(branchSlug(title)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })
})

describe('issueBranch', () => {
  it('names the branch after the issue', () => {
    expect(issueBranch(12, 'Mirror figure')).toBe('hecaton/12-mirror-figure')
  })

  it.each([0, -1, 1.5, Number.NaN])('refuses %s as an issue number', (number) => {
    expect(() => issueBranch(number, 'x')).toThrow('Not an issue number')
  })
})
