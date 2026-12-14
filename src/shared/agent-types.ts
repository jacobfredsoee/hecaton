// The agent types of the agent bar under the project tabs (#113). The bar
// draws one icon per entry, with its name in it and a model and an effort
// choice under it, so a new type is one more entry here. The roles round adds
// the worker, the reviewer, your own roles and the others; for now there is
// Generalist (#154), a chat with no role, the one way to start a chat from the
// window (#139). The emblems themselves, large and small, are in `emblems.ts`.

import type { AgentEmblem, EmblemId } from './emblems'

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
  /** Its emblem in `EMBLEMS`: large on its button, small in front of each of its agents (#200). */
  emblem: EmblemId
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
    emblem: 'generalist',
    starts: { kind: 'chat' }
  }
] as const satisfies readonly AgentType[]

/** One of the types the bar shows. */
export type BarAgentType = (typeof AGENT_TYPES)[number]

export type AgentTypeId = BarAgentType['id']

/** The ids of the types, for checking an id the window sends. */
export const AGENT_TYPE_IDS = AGENT_TYPES.map((type) => type.id) as [AgentTypeId, ...AgentTypeId[]]

/**
 * The emblem of an agent of a type (#200): a chat or a talk has Generalist's,
 * with the type's name as its tooltip.
 */
export function agentTypeEmblem(id: AgentTypeId): AgentEmblem {
  const type = AGENT_TYPES.find((candidate) => candidate.id === id) ?? AGENT_TYPES[0]
  return { id: type.emblem, letter: null, title: type.name }
}
