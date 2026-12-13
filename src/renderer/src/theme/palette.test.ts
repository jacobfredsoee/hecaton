import { describe, expect, it } from 'vitest'
import appIcon from '../../../../build/icon.svg?raw'
import { AGENT_TYPES } from '../../../shared/agent-types'
import { KEEP_AWAKE_CUP_PAINT, KEEP_AWAKE_EMBLEMS } from '../../../shared/keep-awake'
import styles from '../styles.css?raw'
import { contrastRatio } from './contrast'
import {
  CONTRAST_RULES,
  EMBLEM_CUP,
  EMBLEM_MAIN,
  EMBLEM_NAME,
  EMBLEM_TILE,
  LINE_COLOURS,
  LINE_MINIMUM,
  TEXT_MINIMUM,
  coloursOutsideVariables,
  contrastFailures,
  rootVariables,
  undeclaredVariables
} from './palette'

// The window's own stylesheet, as the window loads it.
const variables = rootVariables(styles)

describe("the window's colours (#83)", () => {
  it('are read from the variables of the stylesheet', () => {
    expect(variables.size).toBeGreaterThan(10)
    for (const { foreground, background } of CONTRAST_RULES) {
      expect(variables.has(foreground), foreground).toBe(true)
      expect(variables.has(background), background).toBe(true)
    }
  })

  it('reach every contrast limit', () => {
    expect(contrastFailures(variables)).toEqual([])
  })

  it('come only from variables: no colour is written in a rule', () => {
    expect(coloursOutsideVariables(styles)).toEqual([])
  })

  it('use no variable that is not declared', () => {
    expect(undeclaredVariables(styles)).toEqual([])
  })

  // The values the window had before #83 that were too faint.
  it.each([
    ['--border', '#2b2f3a'],
    ['--text-muted', '#8b91a0']
  ])('fail when %s is set back to %s', (name, value) => {
    const before = new Map([...variables, [name, value]])
    expect(contrastFailures(before)).not.toEqual([])
  })

  it('keep the window dark, and the terminal pane the colour of the terminal', () => {
    // The terminal draws its own colours (`terminals/registry.ts`); its pane
    // has the same background, so there is no seam around it.
    expect(variables.get('--bg')).toBe('#16181d')
    expect(variables.get('--text')).toBe('#e3e5ea')
    expect(variables.get('--bg-pane')).toBe('#1c1f26')
    expect(variables.get('--bg-bar')).toBe('#121419')
  })
})

describe("the agent types' emblems (#131)", () => {
  const colour = (name: string): string => {
    const value = variables.get(name)
    if (value === undefined) throw new Error(`${name} is not set`)
    return value
  }

  it.each(EMBLEM_TILE)(
    "draw their main colour, the charge's cream, at 3:1 or more on the button's background, %s",
    (tile) => {
      expect(contrastRatio(colour(EMBLEM_MAIN), colour(tile))).toBeGreaterThanOrEqual(LINE_MINIMUM)
    }
  )

  // #141: the name under the emblem, inside the button, is text.
  it.each(EMBLEM_TILE)(
    "write their name at 4.5:1 or more on the button's background, %s",
    (tile) => {
      expect(contrastRatio(colour(EMBLEM_NAME), colour(tile))).toBeGreaterThanOrEqual(TEXT_MINIMUM)
    }
  )

  // #154: the keep-awake cup is grey when off and gold when on. Either way it
  // is the toggle's picture, so it must be seen on the tile.
  it.each(
    (['off', 'on'] as const).flatMap((state) => EMBLEM_TILE.map((tile) => [state, tile] as const))
  )(
    "draw the keep-awake cup, when %s, at 3:1 or more on the button's background, %s",
    (state, tile) => {
      const cup = `--emblem-${KEEP_AWAKE_CUP_PAINT[state]}`
      expect(cup).toBe(EMBLEM_CUP[state])
      expect(contrastRatio(colour(cup), colour(tile))).toBeGreaterThanOrEqual(LINE_MINIMUM)
    }
  )

  it('draw the off cup in a grey of its own, not the cream or the gold', () => {
    const grey = colour(EMBLEM_CUP.off).toLowerCase()
    expect(grey).not.toBe(colour(EMBLEM_MAIN).toLowerCase())
    expect(grey).not.toBe(colour(EMBLEM_CUP.on).toLowerCase())
  })

  it("outline a toggle that is on in a line colour, at 3:1 or more on the agent bar's background", () => {
    // The on outline is --accent, which every surface is already checked for.
    const outline = '--accent'
    expect(LINE_COLOURS).toContain(outline)
    expect(contrastRatio(colour(outline), colour('--bg-bar'))).toBeGreaterThanOrEqual(LINE_MINIMUM)
  })

  it("are drawn in the app icon's colours, but for the grey of the off cup", () => {
    // The glow is the gold, faded. The grey is not in the app icon (#154).
    const emblemColours = [...variables]
      .filter(
        ([name]) =>
          name.startsWith('--emblem-') && name !== '--emblem-glow' && name !== EMBLEM_CUP.off
      )
      .map(([, value]) => value.toLowerCase())
    expect(emblemColours.length).toBeGreaterThanOrEqual(5)
    for (const value of emblemColours) expect(appIcon.toLowerCase()).toContain(`"${value}"`)
  })

  it('have a colour in the stylesheet for every part the window draws', () => {
    const emblems = [
      ...AGENT_TYPES.map((type) => type.icon),
      KEEP_AWAKE_EMBLEMS.on,
      KEEP_AWAKE_EMBLEMS.off
    ]
    const paints = emblems
      .flatMap((emblem) => emblem.charge.flatMap((shape) => [shape.fill, shape.line?.paint]))
      .filter((paint) => paint !== undefined)
    // The tile and the hover glow are the same for every emblem.
    const used = [...EMBLEM_TILE, '--emblem-glow', ...paints.map((paint) => `--emblem-${paint}`)]
    for (const name of used) expect(variables.has(name), name).toBe(true)
  })
})

describe('contrastFailures', () => {
  const rules = [{ foreground: '--fg', background: '--bg', minimum: 4.5 }]

  it('names the pair, both values, the ratio and the limit', () => {
    const failures = contrastFailures(
      new Map([
        ['--fg', '#777777'],
        ['--bg', '#ffffff']
      ]),
      rules
    )
    expect(failures).toEqual(['--fg (#777777) on --bg (#ffffff) is 4.48:1, needs 4.5:1'])
  })

  it('passes a pair that reaches the limit', () => {
    const passing = new Map([
      ['--fg', '#767676'],
      ['--bg', '#ffffff']
    ])
    expect(contrastFailures(passing, rules)).toEqual([])
  })

  it('fails a variable that is not set', () => {
    expect(contrastFailures(new Map([['--bg', '#fff']]), rules)).toEqual(['--fg is not set'])
  })
})

describe('reading the stylesheet', () => {
  const css = `
    /* A comment with #ffffff in it. */
    :root {
      color-scheme: dark;
      --bg: #101010;
      --line: #808080;
      color: var(--text);
    }
    .a { color: var(--bg); border: 1px solid var(--line); }
    .b { background: #202020; }
    .c { box-shadow: 0 8px 24px rgb(0 0 0 / 40%); }
    .d { border-color: white; }
    .e { background: none; border: none; fill: none; stroke: currentColor; }
    .g { background: linear-gradient(var(--bg), var(--line)); }
    .h { background: linear-gradient(#ffffff, var(--bg)); }
    @media (prefers-reduced-motion: reduce) {
      .f { color: red; }
    }
  `

  it('reads the variables of the :root rule', () => {
    expect([...rootVariables(css)]).toEqual([
      ['--bg', '#101010'],
      ['--line', '#808080']
    ])
  })

  it('finds every colour written outside a variable, also inside @media', () => {
    expect(coloursOutsideVariables(css)).toEqual([
      '.b { background: #202020 }',
      '.c { box-shadow: 0 8px 24px rgb(0 0 0 / 40%) }',
      '.d { border-color: white }',
      '.h { background: linear-gradient(#ffffff, var(--bg)) }',
      '.f { color: red }'
    ])
  })

  it('finds variables that are used but not declared', () => {
    expect(undeclaredVariables(css)).toEqual(['--text'])
  })
})
