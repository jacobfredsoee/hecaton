// The emblems (#131, #154, #200): Generalist's, one for each of the five
// roles, and the one your own roles share, each drawn large for the agent bar
// and small for the rows of the agents pane. Both sizes of an emblem are here,
// side by side, so a role's two drawings cannot drift apart. The keep-awake
// cup (#141) is drawn from the same parts, in `keep-awake.ts`.

import { firstCharacters } from './agents'

/**
 * The colours of the app icon a charge is drawn in, and the grey of the
 * keep-awake cup when it is off (#154). Each is a variable in `styles.css`,
 * `--emblem-<paint>`, with its contrast in `theme/palette.ts`.
 */
export type EmblemPaint = 'cream' | 'gold' | 'ink' | 'grey'

/**
 * The app icon's colours, as `styles.css` gives `--emblem-cream`,
 * `--emblem-gold` and `--emblem-ink` (#534). The main process turns each
 * colour of a project role's drawing into the nearest of them, and
 * `theme/palette.test.ts` holds them to the stylesheet.
 */
export const EMBLEM_COLOURS: Readonly<Record<'cream' | 'gold' | 'ink', string>> = {
  cream: '#f3eee3',
  gold: '#f2b544',
  ink: '#2d1e49'
}

/** A shape of a charge: a path filled with a paint, a line along it in a paint, or both. */
export interface EmblemShape {
  d: string
  fill?: EmblemPaint
  line?: { paint: EmblemPaint; width: number }
  /**
   * Fills where the path crosses itself an odd number of times, so a ring
   * drawn as two circles has a hole. Only a project role's drawing has it
   * (#534); the app's own emblems draw their holes by direction.
   */
  fillRule?: 'evenodd'
  /**
   * Moves, turns or scales the shape: SVG transform functions with numbers
   * only, such as `rotate(45 24 24)`. Only a project role's drawing has it
   * (#534), and the main process writes it again from the numbers it read.
   */
  transform?: string
}

/**
 * Where an emblem writes one character (#200): the shared emblem of your own
 * roles carries the first letter of the role's title. The letter itself is not
 * part of the drawing: the main process sends it with the agent, and the window
 * writes it as text, never as markup.
 */
export interface EmblemLetter {
  /** The centre of the letter, in the view box. */
  x: number
  y: number
  /** The height of the type, in the view box. */
  size: number
  paint: EmblemPaint
}

/**
 * An emblem (#131, #154): one simple picture, its charge, in the app icon's
 * colours, drawn by the window as an inline SVG on the app icon's purple tile.
 * Every emblem is drawn the same way, so they read as one set: a square drawing
 * with one picture in it, and no arms or hands.
 */
export interface Emblem {
  /** `EMBLEM_VIEW_BOX`: square, like the tile it is drawn on. */
  viewBox: string
  charge: readonly EmblemShape[]
  /** Where the letter goes, on the emblem your own roles share. */
  letter?: EmblemLetter
}

/**
 * The drawing every emblem is made in, large and small: square (#154). Large,
 * it is drawn 68 px wide in the agent bar's button; small, 16 px wide on its
 * tile in the agents pane (#200).
 */
export const EMBLEM_VIEW_BOX = '0 0 48 48'

/**
 * The width of a large charge's thin lines, such as the gold rim around a
 * shape, in its view box. The same in every emblem, so they read as one set
 * (#141). A bold line, such as Generalist's plus, is twice as wide.
 */
export const EMBLEM_LINE_WIDTH = 1.6

/**
 * The width of a small charge's thin lines (#200): a little over a pixel at
 * 16 px, where the large one's would be half a pixel and fade. A bold line is
 * twice as wide, as in the large drawings.
 */
export const EMBLEM_SMALL_LINE_WIDTH = 3.6

/** A thin line, a bold line and a rim, large and small. */
const LARGE = { thin: EMBLEM_LINE_WIDTH, bold: EMBLEM_LINE_WIDTH * 2 }
const SMALL = { thin: EMBLEM_SMALL_LINE_WIDTH, bold: EMBLEM_SMALL_LINE_WIDTH * 2 }

/** A cream shape with a gold rim, as the app icon's columns under its lintel. */
function cream(d: string, rim: number): EmblemShape {
  return { d, fill: 'cream', line: { paint: 'gold', width: rim } }
}

/** An emblem in the one view box. */
function emblem(charge: EmblemShape[], letter?: EmblemLetter): Emblem {
  return letter
    ? { viewBox: EMBLEM_VIEW_BOX, charge, letter }
    : { viewBox: EMBLEM_VIEW_BOX, charge }
}

/** An emblem in its two sizes (#200). */
export interface EmblemSizes {
  /** In the agent bar, on the button that starts it (#201). */
  large: Emblem
  /** In front of each of its agents in the agents pane. */
  small: Emblem
}

/**
 * Generalist (#154): a speech bubble with a plus in it, a new chat. Cream with
 * a gold rim, like the columns and the lintel of the app icon, and the plus in
 * its purple. Small, the bubble fills more of the tile.
 */
const GENERALIST: EmblemSizes = {
  large: emblem([
    cream(
      'M14 9h20a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-5.5L24 39l-4.5-6H14a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z',
      LARGE.thin
    ),
    { d: 'M24 15v12M18 21h12', line: { paint: 'ink', width: LARGE.bold } }
  ]),
  small: emblem([
    cream(
      'M11 6h26a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6h-8l-5 7-5-7h-8a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z',
      SMALL.thin
    ),
    { d: 'M24 13v14M17 20h14', line: { paint: 'ink', width: SMALL.bold } }
  ])
}

/**
 * The taskmaster: a banner on a pole, which the work gathers under. The pole
 * and its knob in gold, the banner cream with a swallowtail and a purple star.
 * Small, the knob and the star are left out.
 */
const TASKMASTER: EmblemSizes = {
  large: emblem([
    { d: 'M11 10h3.4v32h-3.4z', fill: 'gold' },
    { d: 'M10 7.5a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0z', fill: 'gold' },
    cream('M14.4 11H39l-5.5 8.5L39 28H14.4z', LARGE.thin),
    {
      d: 'M24.5 14L25.7 17.8L29.7 17.8L26.5 20.2L27.7 24L24.5 21.7L21.3 24L22.5 20.2L19.3 17.8L23.3 17.8z',
      fill: 'ink'
    }
  ]),
  small: emblem([
    { d: 'M7 5h5.5v39H7z', fill: 'gold' },
    cream('M12.5 8H42l-7.5 10.5L42 29H12.5z', SMALL.thin)
  ])
}

/**
 * The planner: a scroll, rolled at the top and the bottom, with lines of
 * writing in purple. Small, two lines of writing.
 */
const PLANNER: EmblemSizes = {
  large: emblem([
    cream('M13 12h22v24H13z', LARGE.thin),
    { d: 'M18 19.5h12M18 24h12M18 28.5h7', line: { paint: 'ink', width: LARGE.thin } },
    cream('M12 8h24a3.2 3.2 0 0 1 0 6.4H12a3.2 3.2 0 0 1 0-6.4z', LARGE.thin),
    cream('M12 33.6h24a3.2 3.2 0 0 1 0 6.4H12a3.2 3.2 0 0 1 0-6.4z', LARGE.thin)
  ]),
  small: emblem([
    cream('M11 9h26v30H11z', SMALL.thin),
    { d: 'M17 20.5h14M17 27.5h9', line: { paint: 'ink', width: SMALL.thin } },
    cream('M9 4h30a4.5 4.5 0 0 1 0 9H9a4.5 4.5 0 0 1 0-9z', SMALL.thin),
    cream('M9 35h30a4.5 4.5 0 0 1 0 9H9a4.5 4.5 0 0 1 0-9z', SMALL.thin)
  ])
}

/**
 * The worker: a hammer, turned so its head is at the top right. The handle
 * cream with a gold rim, the head gold with a purple seam where it meets it.
 */
const WORKER: EmblemSizes = {
  large: emblem([
    cream('M25.4 20.6L28.3 23.5L11.2 40.5L8.3 37.6z', LARGE.thin),
    {
      d: 'M24.9 7.5L36.9 19.5L39.7 25.5L36.7 28.6L30.6 25.8L18.6 13.8z',
      fill: 'gold',
      line: { paint: 'ink', width: LARGE.thin }
    }
  ]),
  small: emblem([
    cream('M23.6 20.9L28.2 25.5L9.8 44L5.2 39.4z', SMALL.thin),
    {
      d: 'M25.2 4L39.8 18.6L42.8 26.3L38.2 30.9L30.5 27.8L15.9 13.2z',
      fill: 'gold',
      line: { paint: 'ink', width: SMALL.thin }
    }
  ])
}

/**
 * The reviewer: a magnifying glass, its lens a cream ring with a gold rim and
 * a glint, on a gold handle to the bottom right. Small, the ring is thicker
 * and the glint is left out.
 */
const REVIEWER: EmblemSizes = {
  large: emblem([
    { d: 'M30.4 26.2L41.7 37.5a3 3 0 0 1-4.2 4.2L26.2 30.4z', fill: 'gold' },
    cream(
      'M8.5 20.5a12 12 0 1 0 24 0a12 12 0 1 0-24 0zM12.5 20.5a8 8 0 1 1 16 0a8 8 0 1 1-16 0z',
      LARGE.thin
    ),
    { d: 'M15.6 18.6a5.2 5.2 0 0 1 3.6-3.6', line: { paint: 'cream', width: LARGE.thin } }
  ]),
  small: emblem([
    { d: 'M31.4 25L44.1 37.7a4.5 4.5 0 0 1-6.4 6.4L25 31.4z', fill: 'gold' },
    cream(
      'M5 19a14 14 0 1 0 28 0a14 14 0 1 0-28 0zM12 19a7 7 0 1 1 14 0a7 7 0 1 1-14 0z',
      SMALL.thin
    )
  ])
}

/**
 * The librarian: an open book, its two pages cream with a gold rim, with lines
 * of writing in purple. Small, one line on each page.
 */
const LIBRARIAN: EmblemSizes = {
  large: emblem([
    cream('M24 14.5C20 11.5 13 11 7 12.5v23c6-1.5 13-1 17 2z', LARGE.thin),
    cream('M24 14.5c4-3 11-3.5 17-2v23c-6-1.5-13-1-17 2z', LARGE.thin),
    {
      d: 'M11 19c3.5-.8 6.5-.6 9.5.8M11 24c3.5-.8 6.5-.6 9.5.8M11 29c3.5-.8 6.5-.6 9.5.8M37 19c-3.5-.8-6.5-.6-9.5.8M37 24c-3.5-.8-6.5-.6-9.5.8M37 29c-3.5-.8-6.5-.6-9.5.8',
      line: { paint: 'ink', width: LARGE.thin }
    }
  ]),
  small: emblem([
    cream('M24 12C19 8 11 7.5 4 9.5v28c7-2 15-1.5 20 2.5z', SMALL.thin),
    cream('M24 12c5-4 13-4.5 20-2.5v28c-7-2-15-1.5-20 2.5z', SMALL.thin),
    {
      d: 'M9.5 23c3.5-.8 6.5-.6 9.5.8M38.5 23c-3.5-.8-6.5-.6-9.5.8',
      line: { paint: 'ink', width: SMALL.thin }
    }
  ])
}

/**
 * Your own roles (#200): a plain cream shield with a gold rim, carrying the
 * first letter of the role's title in the tile's purple. Small, the shield
 * fills more of the tile and the letter is bolder in proportion.
 */
const YOURS: EmblemSizes = {
  large: emblem(
    [cream('M24 6.5l15 4.5v12c0 9-6.5 15.5-15 19c-8.5-3.5-15-10-15-19V11z', LARGE.thin)],
    {
      x: 24,
      y: 23.5,
      size: 19,
      paint: 'ink'
    }
  ),
  small: emblem(
    [cream('M24 3l19 5.5v14c0 11-8 18.5-19 22.5C13 41 5 33.5 5 22.5v-14z', SMALL.thin)],
    { x: 24, y: 23, size: 26, paint: 'ink' }
  )
}

/** The roles round's five roles, which each have a picture (#200, docs/wiki/icons-and-emblems.md). */
export const ROLE_EMBLEM_IDS = ['taskmaster', 'planner', 'worker', 'reviewer', 'librarian'] as const

export type RoleEmblemId = (typeof ROLE_EMBLEM_IDS)[number]

/** Every emblem an agent can have: Generalist's, a built-in role's, or the one your roles share. */
export type EmblemId = 'generalist' | RoleEmblemId | 'yours'

/** Every emblem, in both sizes, by id. */
export const EMBLEMS: Readonly<Record<EmblemId, EmblemSizes>> = {
  generalist: GENERALIST,
  taskmaster: TASKMASTER,
  planner: PLANNER,
  worker: WORKER,
  reviewer: REVIEWER,
  librarian: LIBRARIAN,
  yours: YOURS
}

/**
 * An agent's emblem as the main process sends it to the window (#200): which
 * one, the letter on it, and its tooltip. The window draws it and works
 * nothing out.
 */
export interface AgentEmblem {
  id: EmblemId
  /**
   * On the emblem your own roles share: the first character of the role's
   * title as you see it, in upper case. Null on every other emblem.
   */
  letter: string | null
  /** Its tooltip: the role's title, or a chat's or a talk's type, "Generalist". */
  title: string
  /**
   * A project role's own icon (#534): the shapes the main process kept from
   * the drawing next to its role file, drawn in place of the shared emblem,
   * large and small. Left out on every other emblem.
   */
  drawing?: Emblem
}

/** Whether a role's name is one of the five that have a picture. */
function isPictured(name: string): name is RoleEmblemId {
  return (ROLE_EMBLEM_IDS as readonly string[]).includes(name)
}

/**
 * The first character of a title as you see it, in upper case: "Planner"
 * gives P. An emoji or a letter with its accent stays whole, and a digit is
 * shown as it is. A letter whose upper case is more than one, such as ß, is
 * kept as it is.
 */
export function titleLetter(title: string): string | null {
  const first = firstCharacters(title.trim(), 1)
  if (!first) return null
  const upper = first.toLocaleUpperCase()
  return firstCharacters(upper, 1) === upper ? upper : first
}

/**
 * The emblem of an agent of a role (#200). A built-in role is matched to its
 * picture by its name: a picture is not one of the controller's decisions,
 * which never read a role's name. A project role with a drawing of its own
 * has it (#534). Your own roles, a project role with no drawing, and a
 * built-in role with no picture of its own share one emblem with the first
 * letter of the title.
 */
export function roleEmblem(role: {
  name: string
  title: string
  builtIn: boolean
  /** A project role's own drawing, as the main process kept it (#534). */
  drawing?: Emblem
}): AgentEmblem {
  const title = role.title.trim() || role.name
  if (role.builtIn && isPictured(role.name)) return { id: role.name, letter: null, title }
  if (role.drawing) return { id: 'yours', letter: null, title, drawing: role.drawing }
  return { id: 'yours', letter: titleLetter(title), title }
}

/**
 * What the window draws for an agent's emblem at a size: a project role's own
 * drawing, which is one for both sizes (#534), else the emblem's drawing at
 * that size.
 */
export function emblemAt(emblem: AgentEmblem, size: keyof EmblemSizes): Emblem {
  return emblem.drawing ?? EMBLEMS[emblem.id][size]
}
