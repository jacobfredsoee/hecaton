// The contrast limits of the window's colours (#83), and the reading of those
// colours from the stylesheet. The colours themselves live in one place: the
// variables of the `:root` rule in `styles.css`, and their light values in the
// `:root` rule of its `@media (prefers-color-scheme: light)` block (#157).
// `palette.test.ts` reads that file and checks both modes against the limits
// here.

import { contrastRatio } from './contrast'

/** Text, including muted text, labels, badges and placeholder text (WCAG 1.4.3). */
export const TEXT_MINIMUM = 4.5
/** Lines that separate panes or outline a control, and the focus ring (WCAG 1.4.11). */
export const LINE_MINIMUM = 3
/**
 * The selected item's background against the backgrounds around it. Before
 * #83 the selection differed by 1.1:1 to 1.25:1, which was too little to see.
 */
export const SELECTED_MINIMUM = 1.3

/**
 * The backgrounds that text and lines are drawn on. The strip behind the
 * project tabs, and a tab under the pointer on it, are among them (#182): the
 * tabs' names, the activity ring, the usage bar, Settings and the focus ring
 * are drawn there.
 */
export const SURFACES = [
  '--bg',
  '--bg-pane',
  '--bg-bar',
  '--bg-selected',
  '--bg-strip',
  '--bg-tab-hover'
] as const

/**
 * The backgrounds an item selected in `--bg-selected` must stand out from: the
 * window, the panes and the bars, where an agent, an issue, a terminal tab or
 * a model in its list is selected. The selected project tab is not drawn in
 * `--bg-selected`: it has the agent bar's colour on the strip (#182), and
 * `PROJECT_TAB_RULES` holds it to the same 1.3:1 there.
 */
export const AROUND_SELECTED = ['--bg', '--bg-pane', '--bg-bar'] as const

/**
 * The colours text is drawn in. Each reaches 4.5:1 on every surface. A badge or
 * notice in colour is outlined in its own text colour, so its outline is
 * covered too, and so are the merge gates' check marks and stop signs, drawn in
 * `--success` and `--danger` (#130).
 */
export const TEXT_COLOURS = [
  '--text',
  '--text-muted',
  '--accent',
  '--danger',
  '--warning',
  '--success'
] as const

/**
 * Lines that must be seen: borders between panes, outlines of buttons, inputs
 * and chips, and the accent that marks the selection and the keyboard focus.
 * Each reaches 3:1 on every surface. Lines that only space rows apart inside a
 * list (`--border-quiet`) are not among them.
 */
export const LINE_COLOURS = ['--border', '--accent'] as const

/** Text drawn on a filled shape of its own, such as the count of what needs you. */
export const TEXT_ON_FILLS = [
  ['--on-danger', '--danger-fill'],
  ['--text', '--bg-chip']
] as const

/**
 * The app icon's purple tile, top and bottom: the background of an agent
 * type's icon in the agent bar (#131), and of the small emblem in front of an
 * agent in the agents pane (#200).
 */
export const EMBLEM_TILE = ['--emblem-tile-top', '--emblem-tile-bottom'] as const

/**
 * The emblem's main colour: the cream its charge, such as the chat's speech
 * bubble or the keep-awake cup, is filled with.
 */
export const EMBLEM_MAIN = '--emblem-cream'

/**
 * The colour of an emblem button's name, written on the tile under the emblem
 * (#141). It is text, so it reaches 4.5:1 on the whole tile (WCAG 1.4.3).
 */
export const EMBLEM_NAME = '--emblem-cream'

/**
 * The keep-awake cup (#154): grey when the toggle is off, gold when it is on.
 * The cup is the toggle's picture, so each must be seen on the tile.
 */
export const EMBLEM_CUP = { off: '--emblem-grey', on: '--emblem-gold' } as const

/**
 * The parts of an emblem drawn on the tile: the charge, such as the cream
 * bubble with its gold rim, the steam, and the cup in grey or gold. Each is a
 * graphic that must be seen, so each reaches 3:1 on the whole tile (WCAG
 * 1.4.11, non-text contrast).
 */
export const EMBLEM_ON_TILE = [EMBLEM_MAIN, '--emblem-gold', EMBLEM_CUP.off] as const

/**
 * The fills the emblem's purple is drawn on: the plus in the cream bubble, and
 * the coffee, the hole in the handle and the lines between the cup's parts on
 * the grey or gold cup. Each reaches 3:1 against it.
 */
export const EMBLEM_INK_ON = [EMBLEM_MAIN, EMBLEM_CUP.off, EMBLEM_CUP.on] as const

/**
 * The letter on the emblem your own roles share (#200): the tile's purple on
 * the cream shield. It is text, so it reaches 4.5:1 there (WCAG 1.4.3).
 */
export const EMBLEM_LETTER = { text: '--emblem-ink', on: EMBLEM_MAIN } as const

/**
 * The small emblem in front of an agent in the agents pane (#200): its tile is
 * outlined in --border, as the emblem buttons are, and the outline stands
 * apart from the row behind it at 3:1. A row has the pane's background, or
 * --bg-selected once selected. A row under the pointer keeps its background,
 * so these are the backgrounds it has then too.
 */
export const SMALL_EMBLEM = {
  outline: '--border',
  rows: ['--bg-pane', '--bg-selected']
} as const

/** What must be seen of the small emblem's tile: its outline on every row background. */
export const SMALL_EMBLEM_RULES: readonly ContrastRule[] = SMALL_EMBLEM.rows.map((background) => ({
  foreground: SMALL_EMBLEM.outline,
  background,
  minimum: LINE_MINIMUM
}))

/**
 * The project tabs across the top, drawn as folder tabs (#182). The strip
 * behind them is set apart from the agent bar under it. The selected tab has
 * the agent bar's colour and opens into it, outlined along its top and sides;
 * the others sit flat on the strip, with a thin line between two of them, a
 * faint background under the pointer, and × gets a small round background
 * under the pointer. The thumb of their row's scrollbar is drawn in the
 * line between tabs, on the strip above them (#485).
 */
export const PROJECT_TABS = {
  strip: '--bg-strip',
  selected: '--bg-bar',
  hover: '--bg-tab-hover',
  closeHover: '--bg-tab-close-hover',
  outline: '--border',
  separator: '--tab-separator',
  text: '--text',
  quietText: '--text-muted'
} as const

/**
 * What must be seen of the project tabs: the selected tab on the strip at
 * 1.3:1, its outline and the lines between tabs, which the scrollbar's thumb
 * is drawn in too, on the strip at 3:1 (WCAG 1.4.11), and the names at 4.5:1
 * on every background a tab can have: the strip, a tab under the pointer and
 * the selected tab (WCAG 1.4.3). × under the pointer is drawn in
 * full-strength text on its round background.
 */
export const PROJECT_TAB_RULES: readonly ContrastRule[] = [
  { foreground: PROJECT_TABS.selected, background: PROJECT_TABS.strip, minimum: SELECTED_MINIMUM },
  ...[PROJECT_TABS.outline, PROJECT_TABS.separator].map((foreground) => ({
    foreground,
    background: PROJECT_TABS.strip,
    minimum: LINE_MINIMUM
  })),
  ...[PROJECT_TABS.text, PROJECT_TABS.quietText].flatMap((foreground) =>
    [PROJECT_TABS.strip, PROJECT_TABS.hover, PROJECT_TABS.selected].map((background) => ({
      foreground,
      background,
      minimum: TEXT_MINIMUM
    }))
  ),
  { foreground: PROJECT_TABS.text, background: PROJECT_TABS.closeHover, minimum: TEXT_MINIMUM }
]

/**
 * The appearance switch under Keep awake (#163): its track, drawn like a field
 * on the agent bar, the knob, the icons on the track (a sun at the left end, a
 * computer in the middle (#171) and a moon at the right end), the one the knob
 * sits on, drawn on the knob, the track's outline, and the keyboard focus ring
 * around it.
 */
export const APPEARANCE_SWITCH = {
  bar: '--bg-bar',
  track: '--bg',
  outline: '--border',
  knob: '--text',
  icons: '--text-muted',
  iconOnKnob: '--bg',
  focus: '--accent'
} as const

/**
 * What must be seen of the switch, each at 3:1 (WCAG 1.4.11): the knob and the
 * icons on the track and on the bar around it, the icon under the knob on the
 * knob, the track's outline on the bar, and the focus ring, which is drawn
 * outside the track, on the bar.
 */
export const APPEARANCE_SWITCH_RULES: readonly ContrastRule[] = [
  ...[APPEARANCE_SWITCH.knob, APPEARANCE_SWITCH.icons].flatMap((foreground) =>
    [APPEARANCE_SWITCH.track, APPEARANCE_SWITCH.bar].map((background) => ({
      foreground,
      background,
      minimum: LINE_MINIMUM
    }))
  ),
  {
    foreground: APPEARANCE_SWITCH.iconOnKnob,
    background: APPEARANCE_SWITCH.knob,
    minimum: LINE_MINIMUM
  },
  {
    foreground: APPEARANCE_SWITCH.outline,
    background: APPEARANCE_SWITCH.bar,
    minimum: LINE_MINIMUM
  },
  { foreground: APPEARANCE_SWITCH.focus, background: APPEARANCE_SWITCH.bar, minimum: LINE_MINIMUM }
]

export interface ContrastRule {
  foreground: string
  background: string
  minimum: number
}

/** Every pair of variables with the contrast it must reach. */
export const CONTRAST_RULES: readonly ContrastRule[] = [
  ...TEXT_COLOURS.flatMap((foreground) =>
    SURFACES.map((background) => ({ foreground, background, minimum: TEXT_MINIMUM }))
  ),
  ...LINE_COLOURS.flatMap((foreground) =>
    SURFACES.map((background) => ({ foreground, background, minimum: LINE_MINIMUM }))
  ),
  ...TEXT_ON_FILLS.map(([foreground, background]) => ({
    foreground,
    background,
    minimum: TEXT_MINIMUM
  })),
  ...AROUND_SELECTED.map((background) => ({
    foreground: '--bg-selected',
    background,
    minimum: SELECTED_MINIMUM
  })),
  ...EMBLEM_ON_TILE.flatMap((foreground) =>
    EMBLEM_TILE.map((background) => ({ foreground, background, minimum: LINE_MINIMUM }))
  ),
  ...EMBLEM_TILE.map((background) => ({
    foreground: EMBLEM_NAME,
    background,
    minimum: TEXT_MINIMUM
  })),
  ...EMBLEM_INK_ON.map((background) => ({
    foreground: '--emblem-ink',
    background,
    minimum: LINE_MINIMUM
  })),
  { foreground: EMBLEM_LETTER.text, background: EMBLEM_LETTER.on, minimum: TEXT_MINIMUM },
  ...SMALL_EMBLEM_RULES,
  // The turning ring drawn on an emblem's tile while it starts (#157).
  ...EMBLEM_TILE.map((background) => ({
    foreground: '--tile-ring',
    background,
    minimum: LINE_MINIMUM
  })),
  // The gold rim of an emblem's button on hover, on the agent bar. A toggle
  // that is on is outlined in --accent, a line colour checked on every surface.
  // The appearance switch's track takes the same rim on hover (#163).
  { foreground: '--hover-rim', background: '--bg-bar', minimum: LINE_MINIMUM },
  ...APPEARANCE_SWITCH_RULES,
  ...PROJECT_TAB_RULES
]

/**
 * The rules the given colours break, each as one readable line. Empty when
 * every pair reaches its limit.
 */
export function contrastFailures(
  variables: ReadonlyMap<string, string>,
  rules: readonly ContrastRule[] = CONTRAST_RULES
): string[] {
  const failures: string[] = []
  for (const { foreground, background, minimum } of rules) {
    const front = variables.get(foreground)
    const back = variables.get(background)
    if (front === undefined || back === undefined) {
      failures.push(`${front === undefined ? foreground : background} is not set`)
      continue
    }
    const ratio = contrastRatio(front, back)
    if (ratio < minimum) {
      failures.push(
        `${foreground} (${front}) on ${background} (${back}) is ${ratio.toFixed(2)}:1, needs ${minimum}:1`
      )
    }
  }
  return failures
}

/** The text of the stylesheet with its comments taken out. */
function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

const ROOT_RULE = /(^|})\s*:root\s*{([^}]*)}/

// The `:root` rule inside `@media (prefers-color-scheme: light)` (#157).
const LIGHT_RULE = /@media\s*\(\s*prefers-color-scheme\s*:\s*light\s*\)\s*{\s*:root\s*{([^}]*)}\s*}/

/** The custom properties declared in a rule's body, by name (`--bg`). */
function declaredVariables(body: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    variables.set(match[1] ?? '', (match[2] ?? '').trim())
  }
  return variables
}

/** The custom properties declared in the stylesheet's `:root` rule, by name (`--bg`): the dark values. */
export function rootVariables(css: string): Map<string, string> {
  return declaredVariables(ROOT_RULE.exec(withoutComments(css))?.[2] ?? '')
}

/**
 * The custom properties the stylesheet declares for light mode (#157): those
 * of the `:root` rule in its `@media (prefers-color-scheme: light)` block.
 */
export function lightVariables(css: string): Map<string, string> {
  return declaredVariables(LIGHT_RULE.exec(withoutComments(css))?.[1] ?? '')
}

/**
 * Every variable as the window has it in light mode: the light value where
 * there is one, the `:root` value otherwise.
 */
export function lightPalette(css: string): Map<string, string> {
  return new Map([...rootVariables(css), ...lightVariables(css)])
}

/** The `color-scheme` a rule body declares, or null. */
function colorScheme(body: string): string | null {
  return /(?:^|[;{\s])color-scheme\s*:\s*([^;]+);/.exec(body)?.[1]?.trim() ?? null
}

/** The `color-scheme` of the `:root` rule, and of its light block (#157). */
export function colorSchemes(css: string): { dark: string | null; light: string | null } {
  const text = withoutComments(css)
  return {
    dark: colorScheme(ROOT_RULE.exec(text)?.[2] ?? ''),
    light: colorScheme(LIGHT_RULE.exec(text)?.[1] ?? '')
  }
}

// A colour written as a value: a hex colour, or a colour function.
const COLOUR_VALUE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i

/** The names of the variables whose value is a colour, such as `--bg`, and not a size. */
export function colourVariableNames(variables: ReadonlyMap<string, string>): string[] {
  return [...variables].filter(([, value]) => COLOUR_VALUE.test(value)).map(([name]) => name)
}

// Properties that take a colour, where only a variable may give it.
const COLOUR_PROPERTY =
  /^(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline(?:-color)?|box-shadow|text-shadow|fill|stroke|caret-color|accent-color|text-decoration-color|column-rule(?:-color)?)$/

// Words a colour property may hold besides variables and numbers. A gradient
// is one when its colours are variables, as the emblems' tile is (#131).
const NOT_A_COLOUR = new Set([
  'linear-gradient',
  'radial-gradient',
  'none',
  'transparent',
  'currentcolor',
  'inherit',
  'initial',
  'unset',
  'solid',
  'dashed',
  'dotted',
  'double',
  'inset',
  'auto'
])

/**
 * Declarations outside the `:root` rule and its light block that write a
 * colour instead of taking it from a variable, as `selector { property: value }`.
 * Empty when every colour comes from a variable.
 */
export function coloursOutsideVariables(css: string): string[] {
  const text = withoutComments(css).replace(ROOT_RULE, '$1').replace(LIGHT_RULE, '')
  const found: string[] = []
  for (const rule of text.matchAll(/([^{}]+){([^{}]*)}/g)) {
    const selector = (rule[1] ?? '').trim()
    for (const declaration of (rule[2] ?? '').split(';')) {
      const colon = declaration.indexOf(':')
      if (colon < 0) continue
      const property = declaration.slice(0, colon).trim().toLowerCase()
      const value = declaration.slice(colon + 1).trim()
      const words = value
        .replace(/var\(--[\w-]+\)/g, ' ')
        .split(/[\s,/()]+/)
        .filter((word) => word !== '' && !/^-?[\d.]+[a-z%]*$/i.test(word))
      const writesColour =
        COLOUR_VALUE.test(value) ||
        (COLOUR_PROPERTY.test(property) &&
          words.some((word) => !NOT_A_COLOUR.has(word.toLowerCase())))
      if (writesColour) found.push(`${selector} { ${property}: ${value} }`)
    }
  }
  return found
}

/** Variables the stylesheet uses with `var()` but does not declare in `:root`. */
export function undeclaredVariables(css: string): string[] {
  const declared = rootVariables(css)
  const used = new Set(
    [...withoutComments(css).matchAll(/var\((--[\w-]+)/g)].map((match) => match[1] ?? '')
  )
  return [...used].filter((name) => !declared.has(name))
}
