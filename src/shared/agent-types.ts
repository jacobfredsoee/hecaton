// The agent types of the agent bar under the project tabs (#113). The bar
// draws one icon per entry, with its name in it and a model and an effort
// choice under it, so a new type is one more entry here. The roles round adds
// the worker, the reviewer, your own roles and the others; for now there is
// Generalist (#154), a chat with no role, the one way to start a chat from the
// window (#139). The emblem parts here are shared with the keep-awake toggle (#141).

/**
 * The colours of the app icon a charge is drawn in, and the grey of the
 * keep-awake cup when it is off (#154). Each is a variable in `styles.css`,
 * `--emblem-<paint>`, with its contrast in `theme/palette.ts`.
 */
export type EmblemPaint = 'cream' | 'gold' | 'ink' | 'grey'

/** A shape of a charge: a path filled with a paint, a line along it in a paint, or both. */
export interface EmblemShape {
  d: string
  fill?: EmblemPaint
  line?: { paint: EmblemPaint; width: number }
}

/**
 * An emblem (#131, #154): one simple picture, its charge, in the app icon's
 * colours, drawn by the window as an inline SVG on the app icon's purple tile,
 * which is the button's background. Each agent type's icon is one, and so is
 * the keep-awake toggle (#141). Every emblem is drawn the same way, so the
 * worker, the reviewer and the others the roles round adds look like one set:
 * a square drawing with one picture in it, and no arms or hands.
 */
export interface Emblem {
  /** `EMBLEM_VIEW_BOX`: square, like the button it is drawn on. */
  viewBox: string
  charge: readonly EmblemShape[]
}

/**
 * The width of a charge's thin lines, such as the gold rim around a shape, in
 * its viewBox. The same in every emblem, so they read as one set (#141).
 */
export const EMBLEM_LINE_WIDTH = 1.6
/**
 * The drawing every emblem is made in: square (#154). It is drawn 48 px wide,
 * above the name, so one unit is a pixel.
 */
export const EMBLEM_VIEW_BOX = '0 0 48 48'

/**
 * Generalist: a speech bubble with a plus in it, a new chat. Cream with a gold
 * rim, like the columns and the lintel of the app icon, and the plus in its
 * purple.
 */
const GENERALIST_ICON: Emblem = {
  viewBox: EMBLEM_VIEW_BOX,
  charge: [
    {
      d: 'M14 9h20a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-5.5L24 39l-4.5-6H14a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z',
      fill: 'cream',
      line: { paint: 'gold', width: EMBLEM_LINE_WIDTH }
    },
    { d: 'M24 15v12M18 21h12', line: { paint: 'ink', width: 3.2 } }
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
  /** What a click starts, said in the tooltip after the name. */
  description: string
  icon: Emblem
  starts: AgentStart
}

/** The types the bar shows, in order from the left. */
export const AGENT_TYPES = [
  {
    // The key of its remembered choices, kept from before it was named Generalist (#154).
    id: 'general',
    // The chat it starts is listed as "Chat N" until it names itself (#144) or you name it.
    name: 'Generalist',
    description: 'Starts a chat with no role.',
    icon: GENERALIST_ICON,
    starts: { kind: 'chat' }
  }
] as const satisfies readonly AgentType[]

/** One of the types the bar shows. */
export type BarAgentType = (typeof AGENT_TYPES)[number]

export type AgentTypeId = BarAgentType['id']

/** The ids of the types, for checking an id the window sends. */
export const AGENT_TYPE_IDS = AGENT_TYPES.map((type) => type.id) as [AgentTypeId, ...AgentTypeId[]]
