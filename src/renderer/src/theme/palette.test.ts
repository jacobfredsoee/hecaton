import { describe, expect, it } from 'vitest'
import styles from '../styles.css?raw'
import {
  CONTRAST_RULES,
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
      '.f { color: red }'
    ])
  })

  it('finds variables that are used but not declared', () => {
    expect(undeclaredVariables(css)).toEqual(['--text'])
  })
})
