import { describe, expect, it } from 'vitest'
import {
  EMBLEM_LINE_WIDTH,
  EMBLEM_SMALL_LINE_WIDTH,
  EMBLEM_VIEW_BOX,
  EMBLEMS,
  ROLE_EMBLEM_IDS,
  emblemAt,
  roleEmblem,
  titleLetter,
  type Emblem,
  type EmblemId
} from './emblems'

const IDS = Object.keys(EMBLEMS) as EmblemId[]

/** Every drawing, by its emblem and size. */
const DRAWINGS = IDS.flatMap((id) =>
  (['large', 'small'] as const).map((size) => [`${id}, ${size}`, EMBLEMS[id][size], size] as const)
)

/** The paints a drawing uses, its letter's included. */
function paints(emblem: Emblem): string[] {
  return [
    ...emblem.charge.flatMap((shape) => [shape.fill, shape.line?.paint]),
    emblem.letter?.paint
  ].filter((paint) => paint !== undefined)
}

describe('the emblems (#200)', () => {
  it("has Generalist's, one for each of the five roles, and the one your roles share", () => {
    expect(IDS).toEqual([
      'generalist',
      'taskmaster',
      'planner',
      'worker',
      'reviewer',
      'librarian',
      'yours'
    ])
    expect(ROLE_EMBLEM_IDS).toEqual(['taskmaster', 'planner', 'worker', 'reviewer', 'librarian'])
  })

  it('draws every emblem in a square', () => {
    const [x, y, width, height] = EMBLEM_VIEW_BOX.split(' ').map(Number)
    expect([x, y]).toEqual([0, 0])
    expect(width).toBe(height)
  })

  it.each(DRAWINGS)('draws %s in the square view box, with valid shapes', (_, emblem) => {
    expect(emblem.viewBox).toBe(EMBLEM_VIEW_BOX)
    // At least one thing is drawn.
    expect(emblem.charge.length).toBeGreaterThan(0)
    for (const shape of emblem.charge) {
      expect(shape.d).toMatch(/^M[\d.\s,A-Za-z-]+$/)
      expect(shape.fill ?? shape.line).toBeDefined()
      if (shape.line) expect(shape.line.width).toBeGreaterThan(0)
    }
  })

  it.each(DRAWINGS)(
    "draws %s as the others are: one picture with no arms, in the app icon's colours",
    (_, emblem) => {
      const keys = Object.keys(emblem).sort()
      expect(keys).toEqual(emblem.letter ? ['charge', 'letter', 'viewBox'] : ['charge', 'viewBox'])
      // The grey is the keep-awake cup's when it is off, not the app icon's.
      for (const paint of paints(emblem)) expect(['cream', 'gold', 'ink']).toContain(paint)
    }
  )

  it.each(DRAWINGS)(
    "draws %s in its size's line weight: a thin line, or a bold one twice as wide",
    (_, emblem, size) => {
      const thin = size === 'large' ? EMBLEM_LINE_WIDTH : EMBLEM_SMALL_LINE_WIDTH
      for (const shape of emblem.charge) {
        if (shape.line) expect([thin, thin * 2]).toContain(shape.line.width)
      }
    }
  )

  it('draws the small ones with heavier lines than the large ones, so they read at 16 px', () => {
    expect(EMBLEM_SMALL_LINE_WIDTH).toBeGreaterThan(EMBLEM_LINE_WIDTH * 2)
    // Drawn 16 px wide, a thin line is still more than a pixel.
    expect((EMBLEM_SMALL_LINE_WIDTH * 16) / 48).toBeGreaterThan(1)
  })

  it('keeps every emblem apart from the others, large and small', () => {
    for (const size of ['large', 'small'] as const) {
      const drawn = IDS.map((id) => JSON.stringify(EMBLEMS[id][size].charge))
      expect(new Set(drawn).size).toBe(IDS.length)
    }
  })

  it("keeps Generalist's large emblem as it was: a cream bubble with a gold rim and a purple plus", () => {
    const [bubble, plus] = EMBLEMS.generalist.large.charge
    expect(bubble).toMatchObject({
      d: 'M14 9h20a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-5.5L24 39l-4.5-6H14a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z',
      fill: 'cream',
      line: { paint: 'gold', width: EMBLEM_LINE_WIDTH }
    })
    expect(plus).toMatchObject({ d: 'M24 15v12M18 21h12', line: { paint: 'ink' } })
  })

  it('writes a letter on the shared emblem only: in the purple, on the cream shield, inside the square', () => {
    for (const size of ['large', 'small'] as const) {
      const { letter, charge } = EMBLEMS.yours[size]
      expect(letter).toMatchObject({ paint: 'ink' })
      expect(charge).toEqual([
        expect.objectContaining({ fill: 'cream', line: expect.objectContaining({ paint: 'gold' }) })
      ])
      const { x = 0, y = 0, size: height = 0 } = letter ?? {}
      expect(x).toBe(24)
      expect(y - height / 2).toBeGreaterThan(0)
      expect(y + height / 2).toBeLessThan(48)
      for (const id of IDS.filter((other) => other !== 'yours')) {
        expect(EMBLEMS[id][size].letter, id).toBeUndefined()
      }
    }
  })

  it('is plain data: no functions or components, so a copy is the same', () => {
    expect(structuredClone(EMBLEMS)).toEqual(EMBLEMS)
  })
})

describe('roleEmblem (#200)', () => {
  it.each(ROLE_EMBLEM_IDS)('gives the built-in role %s its own emblem, with no letter', (name) => {
    const title = name.charAt(0).toUpperCase() + name.slice(1)
    expect(roleEmblem({ name, title, builtIn: true })).toEqual({ id: name, letter: null, title })
  })

  it("gives a role of yours the shared emblem, with its title's first letter in upper case", () => {
    expect(roleEmblem({ name: 'planner', title: 'Planner', builtIn: false })).toEqual({
      id: 'yours',
      letter: 'P',
      title: 'Planner'
    })
    expect(roleEmblem({ name: 'scout', title: 'scout of issues', builtIn: false })).toEqual({
      id: 'yours',
      letter: 'S',
      title: 'scout of issues'
    })
  })

  it('matches a picture by the name, not the title', () => {
    expect(roleEmblem({ name: 'worker', title: 'Builder', builtIn: true })).toEqual({
      id: 'worker',
      letter: null,
      title: 'Builder'
    })
    expect(roleEmblem({ name: 'builder', title: 'Worker', builtIn: false })).toMatchObject({
      id: 'yours',
      letter: 'W'
    })
  })

  it('gives a built-in role with no picture of its own the shared emblem', () => {
    expect(roleEmblem({ name: 'triager', title: 'Triager', builtIn: true })).toEqual({
      id: 'yours',
      letter: 'T',
      title: 'Triager'
    })
  })

  it('keeps an emoji at the start of a title whole', () => {
    expect(roleEmblem({ name: 'lab', title: '👩🏽‍🔬 Lab', builtIn: false }).letter).toBe('👩🏽‍🔬')
    expect(roleEmblem({ name: 'dk', title: '🇩🇰 Dansk', builtIn: false }).letter).toBe('🇩🇰')
  })

  /** A project role's own drawing, as the main process keeps it (#534). */
  const drawing: Emblem = {
    viewBox: '0 0 48 48',
    charge: [{ d: 'M24 4l20 40H4z', fill: 'gold', line: { paint: 'cream', width: 2 } }]
  }

  it('gives a project role with a drawing its drawing, with no letter (#534)', () => {
    expect(roleEmblem({ name: 'game-dev', title: 'Game dev', builtIn: false, drawing })).toEqual({
      id: 'yours',
      letter: null,
      title: 'Game dev',
      drawing
    })
    // With none, the shared emblem and its letter.
    expect(roleEmblem({ name: 'game-dev', title: 'Game dev', builtIn: false })).toEqual({
      id: 'yours',
      letter: 'G',
      title: 'Game dev'
    })
  })

  it("keeps a built-in role's own picture, whatever drawing it is given", () => {
    expect(roleEmblem({ name: 'worker', title: 'Worker', builtIn: true, drawing })).toEqual({
      id: 'worker',
      letter: null,
      title: 'Worker'
    })
  })

  it('draws a drawing at both sizes, and every other emblem at the size asked', () => {
    const own = roleEmblem({ name: 'game-dev', title: 'Game dev', builtIn: false, drawing })
    expect(emblemAt(own, 'large')).toBe(drawing)
    expect(emblemAt(own, 'small')).toBe(drawing)
    const worker = roleEmblem({ name: 'worker', title: 'Worker', builtIn: true })
    expect(emblemAt(worker, 'large')).toBe(EMBLEMS.worker.large)
    expect(emblemAt(worker, 'small')).toBe(EMBLEMS.worker.small)
  })

  it('falls back on the name for a title with nothing in it', () => {
    expect(roleEmblem({ name: 'scout', title: '  ', builtIn: false })).toEqual({
      id: 'yours',
      letter: 'S',
      title: 'scout'
    })
  })
})

describe('titleLetter (#200)', () => {
  it.each([
    ['Planner', 'P'],
    ['planner', 'P'],
    ['  planner', 'P'],
    // A letter with its accent stays whole, written either way.
    ['élan', 'É'],
    ['élan', 'É'],
    ['øresund', 'Ø'],
    // A digit is shown as it is.
    ['2nd opinion', '2'],
    // An upper case of two letters would be two characters: the letter stays as it is.
    ['ßeta', 'ß'],
    ['Ω reviewer', 'Ω'],
    ['', null],
    ['   ', null]
  ])('gives %j the letter %j', (title, letter) => {
    expect(titleLetter(title)).toBe(letter)
  })
})
