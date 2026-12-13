// The terminals' colours (#157), as data next to the window's palette, and
// tested there. A terminal's background is the window's --bg in each mode, so
// there is no seam around it. The program in a terminal picks which of these
// colours it uses: what Claude Code prints follows its own theme (`/theme`).

import type { ITheme } from '@xterm/xterm'

/** The names of the 16 ANSI colours, as xterm's theme calls them. */
export const ANSI_COLOURS = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'white',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightMagenta',
  'brightCyan',
  'brightWhite'
] as const

export type AnsiColour = (typeof ANSI_COLOURS)[number]

/** A terminal theme that names all its colours: nothing is left to xterm's defaults. */
export type FullTerminalTheme = Required<
  Pick<ITheme, 'background' | 'foreground' | 'cursor' | 'cursorAccent' | 'selectionBackground'>
> &
  Record<AnsiColour, string>

/**
 * Dark mode: the window's background and text, and xterm's own ANSI colours,
 * cursor and selection, which are made for a dark background.
 */
export const DARK_TERMINAL_THEME: ITheme = {
  background: '#16181d',
  foreground: '#e3e5ea'
}

/**
 * Light mode. Every ANSI colour reads on the white background at 4.5:1 or
 * more, which xterm's yellow and white do not. White and bright white are
 * greys dark enough to read, and bright black is the quietest of them.
 */
export const LIGHT_TERMINAL_THEME: FullTerminalTheme = {
  background: '#ffffff',
  foreground: '#1f2329',
  cursor: '#1f2329',
  cursorAccent: '#ffffff',
  // The window's own selection colour in light mode, --bg-selected.
  selectionBackground: '#c5d3ee',
  black: '#1f2329',
  red: '#b42318',
  green: '#176b2e',
  yellow: '#7d5600',
  blue: '#0b4fc4',
  magenta: '#8b2fa3',
  cyan: '#086a78',
  white: '#4d5562',
  brightBlack: '#6e7480',
  brightRed: '#cf222e',
  brightGreen: '#1a7f37',
  brightYellow: '#8f6300',
  brightBlue: '#0969da',
  brightMagenta: '#a034bd',
  brightCyan: '#0b7a8a',
  brightWhite: '#2f3540'
}

/** The theme for a terminal in a window that is light, or dark. */
export function terminalTheme(light: boolean): ITheme {
  return light ? LIGHT_TERMINAL_THEME : DARK_TERMINAL_THEME
}
