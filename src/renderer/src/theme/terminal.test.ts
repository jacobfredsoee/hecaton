import { describe, expect, it } from 'vitest'
import styles from '../styles.css?raw'
import { contrastRatio } from './contrast'
import {
  LINE_MINIMUM,
  SELECTED_MINIMUM,
  TEXT_MINIMUM,
  lightPalette,
  rootVariables
} from './palette'
import { ANSI_COLOURS, DARK_TERMINAL_THEME, LIGHT_TERMINAL_THEME, terminalTheme } from './terminal'

const dark = rootVariables(styles)
const light = lightPalette(styles)
const theme = LIGHT_TERMINAL_THEME

describe('the light terminal theme (#157)', () => {
  it('names all 16 ANSI colours, so none is left to xterm', () => {
    expect(ANSI_COLOURS).toHaveLength(16)
    for (const name of ANSI_COLOURS) expect(theme[name], name).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('writes its text at 4.5:1 or more on its background', () => {
    expect(contrastRatio(theme.foreground, theme.background)).toBeGreaterThanOrEqual(TEXT_MINIMUM)
  })

  it.each(ANSI_COLOURS)('writes ANSI %s at 4.5:1 or more on its background', (name) => {
    expect(contrastRatio(theme[name], theme.background)).toBeGreaterThanOrEqual(TEXT_MINIMUM)
  })

  it('has a selection that can be seen, at 1.3:1 or more, with its text still readable', () => {
    expect(contrastRatio(theme.selectionBackground, theme.background)).toBeGreaterThanOrEqual(
      SELECTED_MINIMUM
    )
    expect(contrastRatio(theme.foreground, theme.selectionBackground)).toBeGreaterThanOrEqual(
      TEXT_MINIMUM
    )
  })

  it('has a cursor that can be seen, and its character in it', () => {
    expect(contrastRatio(theme.cursor, theme.background)).toBeGreaterThanOrEqual(LINE_MINIMUM)
    expect(contrastRatio(theme.cursorAccent, theme.cursor)).toBeGreaterThanOrEqual(TEXT_MINIMUM)
  })

  it("is the light window's background and text, so there is no seam around it", () => {
    expect(theme.background).toBe(light.get('--bg'))
    expect(theme.foreground).toBe(light.get('--text'))
    expect(theme.selectionBackground).toBe(light.get('--bg-selected'))
  })

  // What xterm draws by default, and why the light theme names its own.
  it.each([
    ['yellow', '#cdcd00'],
    ['white', '#e5e5e5'],
    ['brightWhite', '#ffffff']
  ] as const)("replaces xterm's %s (%s), which does not read on white", (name, xterm) => {
    expect(contrastRatio(xterm, theme.background)).toBeLessThan(TEXT_MINIMUM)
    expect(contrastRatio(theme[name], theme.background)).toBeGreaterThanOrEqual(TEXT_MINIMUM)
  })
})

describe('the dark terminal theme', () => {
  it("is the dark window's background and text, as before #157", () => {
    expect(DARK_TERMINAL_THEME).toEqual({ background: '#16181d', foreground: '#e3e5ea' })
    expect(DARK_TERMINAL_THEME.background).toBe(dark.get('--bg'))
    expect(DARK_TERMINAL_THEME.foreground).toBe(dark.get('--text'))
  })
})

describe('terminalTheme', () => {
  it('gives the light theme to a light window and the dark one otherwise', () => {
    expect(terminalTheme(true)).toBe(LIGHT_TERMINAL_THEME)
    expect(terminalTheme(false)).toBe(DARK_TERMINAL_THEME)
  })
})
