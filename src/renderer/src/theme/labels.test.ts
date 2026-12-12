import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { LABEL_MEANINGS, LABEL_PALETTE, labelColour, textOn } from './labels'
import { TEXT_MINIMUM } from './palette'

const BLACK = '#000000'
const WHITE = '#ffffff'

const RED = { fill: '#e31a1c', text: WHITE }
const ORANGE = { fill: '#ff7f00', text: BLACK }
const YELLOW = { fill: '#ffff99', text: BLACK }
const LIGHT_RED = { fill: '#fb9a99', text: BLACK }
const LIGHT_ORANGE = { fill: '#fdbf6f', text: BLACK }

/** The colours kept for labels with a meaning, so no other label gets one. */
const WARM = [RED, ORANGE, YELLOW, LIGHT_RED, LIGHT_ORANGE].map(({ fill }) => fill)

describe('labelColour (#125)', () => {
  it.each(['bug', 'Bug', 'BUG', 'type:bug', 'Type:Bug', 'kind:bug', 'type/bug', 'kind/bug'])(
    '%s is a bug: red',
    (name) => {
      expect(labelColour(name)).toEqual(RED)
    }
  )

  it.each(['blocked', 'Blocked', 'status:blocked', 'Status:Blocked', 'state/blocked'])(
    '%s is blocked: orange',
    (name) => {
      expect(labelColour(name)).toEqual(ORANGE)
    }
  )

  it.each(['needs:jacob', 'Needs:Jacob', 'needs/review', 'needs-design', 'needs:'])(
    '%s waits on a person: yellow',
    (name) => {
      expect(labelColour(name)).toEqual(YELLOW)
    }
  )

  it.each([
    'p0',
    'P1',
    'priority:critical',
    'priority/urgent',
    'priority-highest',
    'Priority: High',
    'prio:high',
    'PRIO/MUST',
    'priority:must'
  ])('%s is high priority: light red', (name) => {
    expect(labelColour(name)).toEqual(LIGHT_RED)
  })

  it.each([
    'p2',
    'P2',
    'priority:medium',
    'Priority: Normal',
    'prio-should',
    'priority/should',
    'priority:should'
  ])('%s is medium priority: light orange', (name) => {
    expect(labelColour(name)).toEqual(LIGHT_ORANGE)
  })

  it.each([
    'p3',
    'P3',
    'priority:low',
    'Priority: Lowest',
    'prio/nice',
    'priority-could',
    'priority:nice'
  ])('%s is low priority: the grey outlined pill', (name) => {
    expect(labelColour(name)).toBeNull()
  })

  it('takes the first row that matches', () => {
    // Both blocked and waiting on a person; blocked comes first.
    expect(labelColour('needs:blocked')).toEqual(ORANGE)
    // `-` is not a prefix of "blocked", so this only waits on a person.
    expect(labelColour('needs-blocked')).toEqual(YELLOW)
  })

  it.each([
    'debug',
    'bugs',
    'bug-report',
    'area:bug',
    'type:bugfix',
    'unblocked',
    'blocked-by',
    'not-blocked',
    'status:unblocked',
    'needs',
    'needsjacob',
    'p10',
    'p4',
    'p1a',
    'priority',
    'priority:higher',
    'priority::high',
    'priority:  high',
    'priorityhigh',
    'mustache',
    'high'
  ])('%s only looks close, and is not matched', (name) => {
    const colour = labelColour(name)
    expect(colour).not.toBeNull()
    expect(LABEL_PALETTE).toContain(colour?.fill)
  })

  it('gives any other label a colour from the palette, never a warm one', () => {
    const names = [
      'area:ui',
      'area:api',
      'enhancement',
      'documentation',
      'good first issue',
      'help wanted',
      'question',
      'wontfix',
      'duplicate',
      'invalid',
      'security',
      'performance',
      'ux',
      'design',
      'refactor',
      'tests'
    ]
    for (const name of names) {
      const colour = labelColour(name)
      expect(LABEL_PALETTE, name).toContain(colour?.fill)
      expect(WARM, name).not.toContain(colour?.fill)
    }
    // The hash spreads names over the palette, not all onto one colour.
    expect(new Set(names.map((name) => labelColour(name)?.fill)).size).toBeGreaterThan(3)
  })

  it('gives the same name the same colour, whatever its case', () => {
    expect(labelColour('area:ui')).toEqual(labelColour('area:ui'))
    expect(labelColour('Area:UI')).toEqual(labelColour('area:ui'))
    expect(labelColour('ENHANCEMENT')).toEqual(labelColour('enhancement'))
  })

  it('keeps a colour across runs: the hash is fixed', () => {
    // These pin the hash, so a change to it, which would recolour every
    // label people already know, shows up here.
    expect(labelColour('area:ui')).toEqual({ fill: '#a6cee3', text: BLACK })
    expect(labelColour('help wanted')).toEqual({ fill: '#33a02c', text: BLACK })
    expect(labelColour('documentation')).toEqual({ fill: '#b15928', text: WHITE })
  })
})

describe('the label colours (#125)', () => {
  it('keep the warm colours for labels with a meaning', () => {
    for (const fill of LABEL_PALETTE) expect(WARM).not.toContain(fill)
    expect(LABEL_MEANINGS.map(({ fill }) => fill)).toEqual([...WARM, null])
  })

  it.each([...WARM, ...LABEL_PALETTE])('%s reaches 4.5:1 with its text colour', (fill) => {
    expect(contrastRatio(fill, textOn(fill))).toBeGreaterThanOrEqual(TEXT_MINIMUM)
  })

  it('give each fill the text colour that reads better on it', () => {
    expect(textOn('#e31a1c')).toBe(WHITE)
    expect(textOn('#ff7f00')).toBe(BLACK)
    expect(textOn('#1f78b4')).toBe(WHITE)
    expect(textOn('#a6cee3')).toBe(BLACK)
    expect(textOn('#000000')).toBe(WHITE)
    expect(textOn('#ffffff')).toBe(BLACK)
  })
})
