// The colour of a label's pill (#125). Labels with a meaning get a fixed
// colour; every other label gets one from a palette, picked by a hash of its
// name. The colours are ColorBrewer's 12-class Paired. GitHub's own label
// colours are not used: they are set per repo, and many do not read on the
// window's dark background. `labels.test.ts` checks every colour against its
// text colour with `contrast.ts`.

import { contrastRatio } from './contrast'

/** A filled pill: its fill, and the text colour that reads better on it. */
export interface LabelColour {
  fill: string
  text: string
}

/** A label that means something, and how to tell it by its name. */
export interface LabelMeaning {
  meaning: string
  /** Tested against the name in lower case. */
  pattern: RegExp
  /** The pill's fill, or null for the grey outlined pill every label had before #125. */
  fill: string | null
}

// `priority` or `prio`, then `:`, `/`, `-` or `: `, then one of the words.
function priority(short: string[], words: string[]): RegExp {
  return new RegExp(`^(?:${short.join('|')}|(?:priority|prio)(?:: ?|[/-])(?:${words.join('|')}))$`)
}

/**
 * Labels with a meaning, in the order they are tried: the first that matches
 * wins. The warm colours (red, orange, yellow and their light versions) are
 * kept for these, so a red pill always means a bug and an orange one blocked.
 */
export const LABEL_MEANINGS: readonly LabelMeaning[] = [
  { meaning: 'Bug', pattern: /^(?:(?:type|kind)[:/])?bug$/, fill: '#e31a1c' },
  { meaning: 'Blocked', pattern: /^(?:[^:/]+[:/])?blocked$/, fill: '#ff7f00' },
  { meaning: 'Waiting on a person', pattern: /^needs[:/-]/, fill: '#ffff99' },
  {
    meaning: 'High priority',
    pattern: priority(['p0', 'p1'], ['critical', 'urgent', 'highest', 'high', 'must']),
    fill: '#fb9a99'
  },
  {
    meaning: 'Medium priority',
    pattern: priority(['p2'], ['medium', 'normal', 'should']),
    fill: '#fdbf6f'
  },
  {
    meaning: 'Low priority',
    pattern: priority(['p3'], ['low', 'lowest', 'nice', 'could']),
    fill: null
  }
]

/** The colours of every other label: the Paired colours the meanings above do not use. */
export const LABEL_PALETTE: readonly string[] = [
  '#a6cee3',
  '#1f78b4',
  '#b2df8a',
  '#33a02c',
  '#cab2d6',
  '#6a3d9a',
  '#b15928'
]

const BLACK = '#000000'
const WHITE = '#ffffff'

/** Black or white, whichever has more contrast on the fill. */
export function textOn(fill: string): string {
  return contrastRatio(BLACK, fill) >= contrastRatio(WHITE, fill) ? BLACK : WHITE
}

/**
 * A hash of the text (32-bit FNV-1a), so a name always gets the same colour,
 * in every project and after a restart, whatever other labels there are.
 */
function hash(text: string): number {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    value = Math.imul(value ^ text.charCodeAt(index), 0x01000193)
  }
  return value >>> 0
}

/**
 * The colour of the label with this name, matched ignoring case. Null for the
 * grey outlined pill, which a low priority label keeps.
 */
export function labelColour(name: string): LabelColour | null {
  const lower = name.toLowerCase()
  const meaning = LABEL_MEANINGS.find(({ pattern }) => pattern.test(lower))
  const fill = meaning ? meaning.fill : (LABEL_PALETTE[hash(lower) % LABEL_PALETTE.length] ?? null)
  return fill === null ? null : { fill, text: textOn(fill) }
}
