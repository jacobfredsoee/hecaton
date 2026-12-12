// The agent types of the agent bar under the project tabs (#113). The bar
// draws one icon per entry, with its name in it and a model and an effort
// choice under it, so a new type is one more entry here. The roles round adds
// the worker, the reviewer, your own roles and the others; for now there is
// general purpose, a chat, the one way to start a chat from the window (#139).
// The emblem parts here are shared with the keep-awake toggle (#141).

/** A point in an emblem's drawing: x and y in its viewBox. */
export type EmblemPoint = readonly [x: number, y: number]

/**
 * One of the app icon's arms (#131): a line from behind the charge out to its
 * hand. Every arm of every emblem is drawn alike, so the set looks like one
 * family: `EMBLEM_ARM_WIDTH` wide, coral where it starts and gold at the hand,
 * and the hand a circle of `EMBLEM_HAND_RADIUS`, as in `build/icon.svg`.
 */
export interface EmblemArm {
  from: EmblemPoint
  hand: EmblemPoint
}

/**
 * The colours of the app icon a charge is drawn in. Each is a variable in
 * `styles.css`, `--emblem-<paint>`, with its contrast in `theme/palette.ts`.
 */
export type EmblemPaint = 'cream' | 'gold' | 'ink'

/** A shape of a charge: a path filled with a paint, a line along it in a paint, or both. */
export interface EmblemShape {
  d: string
  fill?: EmblemPaint
  line?: { paint: EmblemPaint; width: number }
}

/**
 * An emblem (#131): a picture in the app icon's style and colours, drawn by
 * the window as an inline SVG on the app icon's purple tile, which is the
 * button's background. Each agent type's icon is one, and so is the keep-awake
 * toggle (#141). Every emblem has the same parts, so the worker, the reviewer
 * and the others the roles round adds look like one set: the app icon's arms,
 * fanned out from behind the middle, and in front of them the emblem's own
 * picture, its charge, in cream and gold.
 */
export interface Emblem {
  /** `0 0 <width> <height>`: wider than tall, like the button it fills. */
  viewBox: string
  /** Drawn first, so the charge covers where they start. */
  arms: readonly EmblemArm[]
  charge: readonly EmblemShape[]
}

/** The width of every emblem's arms, in its viewBox. */
export const EMBLEM_ARM_WIDTH = 2.6
/** The radius of every emblem's hands, in its viewBox. */
export const EMBLEM_HAND_RADIUS = 3.8
/**
 * The width of a charge's thin lines, such as the gold rim around a shape, in
 * its viewBox. The same in every emblem, so they read as one set (#141).
 */
export const EMBLEM_LINE_WIDTH = 1.6
/** The drawing every emblem is made in: a little over 2.5 to 1, as wide as its button. */
export const EMBLEM_VIEW_BOX = '0 0 100 38'

/**
 * Eight of the app icon's arms, four to each side, fanned out from behind the
 * middle of the drawing, with long and short ones in turn as in the app icon.
 * The emblems share them; a charge covers the middle, from x 34 to 66.
 */
export const FANNED_ARMS: readonly EmblemArm[] = [
  { from: [40.8, 16.1], hand: [19.4, 7.1] },
  { from: [59.2, 16.1], hand: [80.6, 7.1] },
  { from: [40, 18.6], hand: [16.7, 15.4] },
  { from: [60, 18.6], hand: [83.3, 15.4] },
  { from: [36.9, 20.5], hand: [6.2, 21.8] },
  { from: [63.1, 20.5], hand: [93.8, 21.8] },
  { from: [40.5, 22.7], hand: [18.5, 28.9] },
  { from: [59.5, 22.7], hand: [81.5, 28.9] }
]

/**
 * General purpose: a speech bubble with a plus in it, a new chat, held up by
 * the app icon's hands. Cream with a gold rim, like the columns and the lintel
 * of the app icon, and the plus in its purple.
 */
const NEW_CHAT_ICON: Emblem = {
  viewBox: EMBLEM_VIEW_BOX,
  arms: FANNED_ARMS,
  charge: [
    {
      d: 'M40 7h20a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6h-5.5L50 34l-4.5-6H40a6 6 0 0 1-6-6v-9a6 6 0 0 1 6-6z',
      fill: 'cream',
      line: { paint: 'gold', width: EMBLEM_LINE_WIDTH }
    },
    { d: 'M50 11.5v12M44 17.5h12', line: { paint: 'ink', width: 3.2 } }
  ]
}

/**
 * What a click on a type's icon starts. A chat is a session with no role. A
 * type with a role will add its own kind here.
 */
export type AgentStart = { kind: 'chat' }

export interface AgentType {
  /** Its key in the remembered choices: lower-case letters and dashes. */
  id: string
  /**
   * The icon's name, what a click does: written under its emblem, inside the
   * button, and the first line of its tooltip (#141).
   */
  name: string
  /** What sort of agent it is, said in the tooltip after the name. */
  description: string
  icon: Emblem
  starts: AgentStart
}

/** The types the bar shows, in order from the left. */
export const AGENT_TYPES = [
  {
    id: 'general',
    // "chat", so the button and the "Chat 1" it adds to the agents pane use the same name.
    name: 'New chat',
    description: 'General purpose, no role.',
    icon: NEW_CHAT_ICON,
    starts: { kind: 'chat' }
  }
] as const satisfies readonly AgentType[]

/** One of the types the bar shows. */
export type BarAgentType = (typeof AGENT_TYPES)[number]

export type AgentTypeId = BarAgentType['id']

/** The ids of the types, for checking an id the window sends. */
export const AGENT_TYPE_IDS = AGENT_TYPES.map((type) => type.id) as [AgentTypeId, ...AgentTypeId[]]
