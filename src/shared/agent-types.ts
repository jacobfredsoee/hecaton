// The agent bar under the project tabs (#113): Generalist, then every role the
// project has on (#201). Generalist is the one agent type, a chat with no role
// (#154), and it is plain data here. The roles come from the main process,
// which works out from the library and the project's switches which are on,
// and sends them with the project as `barRoles`. The bar draws one icon for
// each, with its name in it and a model and an effort choice under it. The
// emblems themselves, large and small, are in `emblems.ts`.

import type { AgentEmblem, EmblemId } from './emblems'

/**
 * What a click on a type's icon starts. A chat is a session with no role. A
 * role in the bar starts an agent of that role (#201), from `barRoles`.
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

/** The types the bar shows, in order from the left, before the roles. */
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

/**
 * A role in the agent bar (#201): one the project has on, after Generalist,
 * in the order of the Roles part of its settings. The main process works the
 * list out and sends it with the project; the window draws it.
 */
export interface BarRole {
  /** The role's name: what a click asks the main process to start. */
  name: string
  /** Written under its emblem and the first line of its tooltip. */
  title: string
  /** The second line of its tooltip. */
  description: string
  /** Its emblem, drawn large on its button: the role's own, or the shared one with its letter (#200). */
  emblem: AgentEmblem
}

/** The last line of a role's tooltip in the agent bar (#201). */
export const ROLE_STARTS_ON = 'Starts with no issue, on the model and effort chosen below.'

/**
 * What a role's Model and Effort fields in the agent bar mean when they are
 * empty (#201), said in their tooltips after their names. The order is
 * `chooseModel`'s and `chooseEffort`'s.
 */
export const ROLE_CHOICE_EMPTY =
  "Empty: the project's setting for this role, then the role file, then your Claude Code default."

/**
 * The key of an icon's kept model and effort (#113, #201): an agent type's id,
 * or `role:<name>` for a role, so no role can take Generalist's key.
 */
export type AgentChoiceKey = AgentTypeId | `role:${string}`

/** The key a role's model and effort under its icon are kept by (#201). */
export function roleChoiceKey(role: string): `role:${string}` {
  return `role:${role}`
}
