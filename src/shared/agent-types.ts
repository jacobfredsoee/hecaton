// The agent types of the agent bar under the project tabs (#113). The bar
// draws one icon per entry, with a model and an effort choice under it, so a
// new type is one more entry here. The roles round adds the worker, the
// reviewer and the others; for now there is general purpose, a chat.

/**
 * An icon drawn for the app as an inline SVG, in the colour of the text around
 * it: each path is stroked, not filled, so it reads at the bar's size.
 */
export interface AgentIcon {
  viewBox: string
  paths: readonly string[]
}

/**
 * What a click on a type's icon starts. A chat is a session with no role, the
 * same as New agent > Chat. A type with a role will add its own kind here.
 */
export type AgentStart = { kind: 'chat' }

export interface AgentType {
  /** Its key in the remembered choices: lower-case letters and dashes. */
  id: string
  /** The icon's name, for its tooltip and screen readers: what a click does. */
  name: string
  /** What sort of agent it is, said in the tooltip after the name. */
  description: string
  icon: AgentIcon
  starts: AgentStart
}

/** A speech bubble with a plus in it: a new chat. */
const NEW_CHAT_ICON: AgentIcon = {
  viewBox: '0 0 24 24',
  paths: [
    'M6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V16A2.5 2.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4z',
    'M12 7.5v5M9.5 10h5'
  ]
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
