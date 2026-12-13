import { describe, expect, it } from 'vitest'
import appIcon from '../../../../build/icon.svg?raw'
import { AGENT_TYPES } from '../../../shared/agent-types'
import { KEEP_AWAKE_CUP_PAINT, KEEP_AWAKE_EMBLEMS } from '../../../shared/keep-awake'
import styles from '../styles.css?raw'
import { contrastRatio, parseHexColor, relativeLuminance } from './contrast'
import {
  APPEARANCE_SWITCH,
  APPEARANCE_SWITCH_RULES,
  CONTRAST_RULES,
  EMBLEM_CUP,
  EMBLEM_MAIN,
  EMBLEM_NAME,
  EMBLEM_TILE,
  LINE_COLOURS,
  LINE_MINIMUM,
  PROJECT_TABS,
  PROJECT_TAB_RULES,
  SELECTED_MINIMUM,
  TEXT_MINIMUM,
  colorSchemes,
  colourVariableNames,
  coloursOutsideVariables,
  contrastFailures,
  lightPalette,
  lightVariables,
  rootVariables,
  undeclaredVariables
} from './palette'

// The window's own stylesheet, as the window loads it: the dark values, and
// the light ones (#157).
const variables = rootVariables(styles)
const light = lightVariables(styles)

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
    // The bars are a little lighter than the window since #182, so the strip
    // behind the project tabs can be darker than them, as Chrome's is.
    expect(variables.get('--bg-bar')).toBe('#24272e')
    expect(variables.get('--bg-strip')).toBe('#0b0c0f')
  })
})

describe('light mode (#157)', () => {
  const palette = lightPalette(styles)

  it('gives every colour variable a light value, and declares no other', () => {
    const colours = colourVariableNames(variables)
    expect(colours.length).toBeGreaterThan(20)
    expect(colours.filter((name) => !light.has(name))).toEqual([])
    expect([...light.keys()].filter((name) => !variables.has(name))).toEqual([])
  })

  it('declares only colours: sizes such as the spacing are the same in both modes', () => {
    expect(colourVariableNames(light)).toEqual([...light.keys()])
  })

  it('reaches every contrast limit the dark values do', () => {
    expect(contrastFailures(palette)).toEqual([])
  })

  it('is light: a white window with dark text', () => {
    expect(palette.get('--bg')).toBe('#ffffff')
    expect(palette.get('--text')).toBe('#1f2329')
    expect(contrastRatio(colourOf(palette, '--text'), colourOf(palette, '--bg'))).toBeGreaterThan(
      12
    )
  })

  it('sets color-scheme, so scrollbars, form fields and native controls match', () => {
    expect(colorSchemes(styles)).toEqual({ dark: 'dark', light: 'light' })
  })

  it("keeps the emblems' colours, the app icon's and the grey cup's: the same values as in dark mode", () => {
    const emblems = [...variables.keys()].filter((name) => name.startsWith('--emblem-'))
    expect(emblems.length).toBeGreaterThanOrEqual(7)
    expect(emblems).toContain('--emblem-grey')
    for (const name of emblems) expect(light.get(name), name).toBe(variables.get(name))
    // So is the ring drawn on their tile, which is the same in both modes.
    expect(light.get('--tile-ring')).toBe(variables.get('--tile-ring'))
  })

  it("draws an emblem button's rim on hover at 3:1 or more on the light agent bar", () => {
    expect(
      contrastRatio(colourOf(palette, '--hover-rim'), colourOf(palette, '--bg-bar'))
    ).toBeGreaterThanOrEqual(LINE_MINIMUM)
    // The icon's own gold does not, which is why the rim has its own colour.
    expect(
      contrastRatio(colourOf(palette, '--emblem-gold'), colourOf(palette, '--bg-bar'))
    ).toBeLessThan(LINE_MINIMUM)
  })
})

/** A variable's value in a palette; throws when it is not set. */
function colourOf(palette: ReadonlyMap<string, string>, name: string): string {
  const value = palette.get(name)
  if (value === undefined) throw new Error(`${name} is not set`)
  return value
}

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

/**
 * The value a rule of the stylesheet gives a property, found by the rule's
 * whole selector. Null when there is no such rule or declaration.
 */
function declaration(css: string, selector: string, property: string): string | null {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const wanted = selector.replace(/\s+/g, ' ').trim()
  for (const rule of text.matchAll(/([^{}]+){([^{}]*)}/g)) {
    if ((rule[1] ?? '').replace(/\s+/g, ' ').trim() !== wanted) continue
    for (const line of (rule[2] ?? '').split(';')) {
      const colon = line.indexOf(':')
      if (colon >= 0 && line.slice(0, colon).trim() === property)
        return line.slice(colon + 1).trim()
    }
  }
  return null
}

describe('the appearance switch under Keep awake (#163)', () => {
  const modes = [
    ['dark', variables],
    ['light', lightPalette(styles)]
  ] as const

  it.each(modes)(
    'draws its knob, its sun, computer and moon, its outline and the focus ring at 3:1 or more in %s mode',
    (_mode, palette) => {
      expect(contrastFailures(palette, APPEARANCE_SWITCH_RULES)).toEqual([])
    }
  )

  it.each(modes)(
    'draws the knob and the three icons at 3:1 or more on the track and on the bar, and the icon under the knob on it, in %s mode',
    (_mode, palette) => {
      for (const foreground of [APPEARANCE_SWITCH.knob, APPEARANCE_SWITCH.icons]) {
        for (const background of [APPEARANCE_SWITCH.track, APPEARANCE_SWITCH.bar]) {
          expect(
            contrastRatio(colourOf(palette, foreground), colourOf(palette, background)),
            `${foreground} on ${background}`
          ).toBeGreaterThanOrEqual(LINE_MINIMUM)
        }
      }
      // The sun, computer or moon the knob sits on is drawn on the knob (#171).
      expect(
        contrastRatio(
          colourOf(palette, APPEARANCE_SWITCH.iconOnKnob),
          colourOf(palette, APPEARANCE_SWITCH.knob)
        )
      ).toBeGreaterThanOrEqual(LINE_MINIMUM)
      // The focus ring is drawn around the track, on the bar.
      expect(
        contrastRatio(
          colourOf(palette, APPEARANCE_SWITCH.focus),
          colourOf(palette, APPEARANCE_SWITCH.bar)
        )
      ).toBeGreaterThanOrEqual(LINE_MINIMUM)
    }
  )

  it('are among the rules every colour is held to', () => {
    for (const rule of APPEARANCE_SWITCH_RULES) expect(CONTRAST_RULES).toContainEqual(rule)
  })

  it('takes those colours in the stylesheet', () => {
    const variable = (name: string) => `var(${name})`
    expect(declaration(styles, '.appearance-switch', 'background')).toBe(
      variable(APPEARANCE_SWITCH.track)
    )
    expect(declaration(styles, '.appearance-switch', 'border')).toBe(
      `1px solid ${variable(APPEARANCE_SWITCH.outline)}`
    )
    expect(declaration(styles, '.appearance-knob', 'background')).toBe(
      variable(APPEARANCE_SWITCH.knob)
    )
    expect(declaration(styles, '.appearance-knob', 'border')).toBe(
      `2px solid ${variable(APPEARANCE_SWITCH.knob)}`
    )
    // The knob is filled the same in all three places: the computer on it
    // says the middle is System (#171).
    for (const choice of ['light', 'system', 'dark']) {
      const knob = `.appearance-switch[data-appearance='${choice}'] .appearance-knob`
      expect(declaration(styles, knob, 'background'), knob).toBeNull()
    }
    // The sun, the computer and the moon are all drawn in the icons' colour,
    // and the one the knob sits on in the colour drawn on the knob.
    expect(declaration(styles, '.appearance-icon', 'color')).toBe(variable(APPEARANCE_SWITCH.icons))
    expect(
      declaration(
        styles,
        ".appearance-switch[data-appearance='light'] .appearance-sun, .appearance-switch[data-appearance='system'] .appearance-system, .appearance-switch[data-appearance='dark'] .appearance-moon",
        'color'
      )
    ).toBe(variable(APPEARANCE_SWITCH.iconOnKnob))
    // The switch has the window's own focus ring.
    expect(declaration(styles, ':focus-visible', 'outline')).toBe(
      `2px solid ${variable(APPEARANCE_SWITCH.focus)}`
    )
  })

  it('fails when the knob or the icons are as faint as the quiet lines', () => {
    for (const name of [APPEARANCE_SWITCH.knob, APPEARANCE_SWITCH.icons]) {
      const faint = new Map([...variables, [name, colourOf(variables, '--border-quiet')]])
      expect(contrastFailures(faint, APPEARANCE_SWITCH_RULES), name).not.toEqual([])
    }
  })
})

describe('the project tabs, drawn as folder tabs (#182)', () => {
  const modes = [
    ['dark', variables],
    ['light', lightPalette(styles)]
  ] as const

  it.each(modes)(
    'reach their limits in %s mode: the selected tab on the strip, the outline and the lines between tabs, and the names',
    (_mode, palette) => {
      expect(contrastFailures(palette, PROJECT_TAB_RULES)).toEqual([])
    }
  )

  it.each(modes)(
    'set the selected tab, in the agent bar colour, apart from the strip at 1.3:1 or more in %s mode, and the strip darker than it',
    (_mode, palette) => {
      const selected = colourOf(palette, PROJECT_TABS.selected)
      const strip = colourOf(palette, PROJECT_TABS.strip)
      expect(PROJECT_TABS.selected).toBe('--bg-bar')
      expect(contrastRatio(selected, strip)).toBeGreaterThanOrEqual(SELECTED_MINIMUM)
      expect(luminanceOf(strip)).toBeLessThan(luminanceOf(selected))
    }
  )

  it.each(modes)(
    'draw the outline and the lines between tabs at 3:1 or more on the strip in %s mode',
    (_mode, palette) => {
      for (const line of [PROJECT_TABS.outline, PROJECT_TABS.separator]) {
        expect(
          contrastRatio(colourOf(palette, line), colourOf(palette, PROJECT_TABS.strip)),
          line
        ).toBeGreaterThanOrEqual(LINE_MINIMUM)
      }
    }
  )

  it.each(modes)(
    'write the names at 4.5:1 or more on the strip, a tab under the pointer and the selected tab in %s mode, and × on its round background',
    (_mode, palette) => {
      for (const text of [PROJECT_TABS.text, PROJECT_TABS.quietText]) {
        for (const background of [PROJECT_TABS.strip, PROJECT_TABS.hover, PROJECT_TABS.selected]) {
          expect(
            contrastRatio(colourOf(palette, text), colourOf(palette, background)),
            `${text} on ${background}`
          ).toBeGreaterThanOrEqual(TEXT_MINIMUM)
        }
      }
      expect(
        contrastRatio(
          colourOf(palette, PROJECT_TABS.text),
          colourOf(palette, PROJECT_TABS.closeHover)
        )
      ).toBeGreaterThanOrEqual(TEXT_MINIMUM)
    }
  )

  it('are among the rules every colour is held to', () => {
    for (const rule of PROJECT_TAB_RULES) expect(CONTRAST_RULES).toContainEqual(rule)
  })

  it('fail when the strip is the agent bar colour again, as before #182', () => {
    for (const [mode, palette] of modes) {
      const flat = new Map([...palette, [PROJECT_TABS.strip, colourOf(palette, '--bg-bar')]])
      expect(contrastFailures(flat, PROJECT_TAB_RULES), mode).not.toEqual([])
    }
  })

  it('take those colours in the stylesheet, with no accent line under the selected tab', () => {
    const variable = (name: string) => `var(${name})`
    const selected = ".project-tab[data-selected='true']"
    expect(declaration(styles, '.tab-bar', 'background')).toBe(variable(PROJECT_TABS.strip))
    expect(declaration(styles, '.tab-bar', 'border-bottom')).toBe(
      `1px solid ${variable(PROJECT_TABS.outline)}`
    )
    expect(declaration(styles, selected, 'background')).toBe(variable(PROJECT_TABS.selected))
    expect(declaration(styles, selected, 'border-color')).toBe(variable(PROJECT_TABS.outline))
    // The shape marks the selected tab now, not a line along its bottom (#83).
    expect(declaration(styles, selected, 'box-shadow')).toBeNull()
    // Its curves draw the outline and fill with the agent bar beyond it.
    for (const corner of ['::before', '::after']) {
      const curve = declaration(styles, `${selected}${corner}`, 'background-image') ?? ''
      expect(curve, corner).toContain(variable(PROJECT_TABS.outline))
      expect(curve, corner).toContain(variable(PROJECT_TABS.selected))
    }
    expect(
      declaration(
        styles,
        ".project-tab[data-selected='false'] + .project-tab[data-selected='false']::before",
        'background'
      )
    ).toBe(variable(PROJECT_TABS.separator))
    expect(
      declaration(styles, ".project-tab[data-selected='false']:hover::after", 'background')
    ).toBe(variable(PROJECT_TABS.hover))
    expect(declaration(styles, '.project-tab .project-tab-remove:hover', 'background')).toBe(
      variable(PROJECT_TABS.closeHover)
    )
    expect(declaration(styles, '.project-tab .project-tab-remove:hover', 'color')).toBe(
      variable(PROJECT_TABS.text)
    )
    expect(declaration(styles, '.project-tab button', 'color')).toBe(
      variable(PROJECT_TABS.quietText)
    )
    expect(declaration(styles, `${selected} button`, 'color')).toBe(variable(PROJECT_TABS.text))
  })
})

/** How light a colour looks, from 0 for black to 1 for white. */
function luminanceOf(colour: string): number {
  return relativeLuminance(parseHexColor(colour))
}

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
      --gap: 4px;
      color: var(--text);
    }
    @media (prefers-color-scheme: light) {
      :root {
        color-scheme: light;
        --bg: #fafafa;
        --line: rgb(0 0 0 / 50%);
      }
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
      ['--line', '#808080'],
      ['--gap', '4px']
    ])
  })

  it('reads the light values, and the palette of light mode with them', () => {
    expect([...lightVariables(css)]).toEqual([
      ['--bg', '#fafafa'],
      ['--line', 'rgb(0 0 0 / 50%)']
    ])
    expect([...lightPalette(css)]).toEqual([
      ['--bg', '#fafafa'],
      ['--line', 'rgb(0 0 0 / 50%)'],
      ['--gap', '4px']
    ])
    expect(lightVariables(':root { --bg: #000; }')).toEqual(new Map())
  })

  it('reads the color-scheme of each mode', () => {
    expect(colorSchemes(css)).toEqual({ dark: 'dark', light: 'light' })
    expect(colorSchemes(':root { --bg: #000; }')).toEqual({ dark: null, light: null })
  })

  it('tells colour variables from sizes', () => {
    expect(colourVariableNames(rootVariables(css))).toEqual(['--bg', '--line'])
  })

  it('finds every colour written outside a variable, also inside @media, but not in the light values', () => {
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
