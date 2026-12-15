// The model and effort chosen under each icon of the agent bar (#113), kept
// per project in projects.json: Generalist's by its agent type, `general`,
// and each role's by `role:<name>` (#201), so no role can take Generalist's
// key. Pure: the project store keeps them, these functions read and change
// them.

import {
  AGENT_TYPES,
  roleChoiceKey,
  type AgentChoiceKey,
  type BarRole
} from '../../shared/agent-types'
import { isEffort } from '../../shared/effort'
import { MODEL_NAME, type ModelAndEffort } from '../../shared/models'

/**
 * As kept in projects.json: by key, `{ model, effort }`, each left out for
 * Default. Read through `agentChoice`, which takes nothing in it on trust, so
 * a value edited by hand never breaks the file or a start.
 */
export type StoredAgentChoices = Readonly<Record<string, unknown>>

/**
 * What the fields under an icon show, and what it starts on: Default (null)
 * for what is not saved, and for a stored model or effort that is not one of
 * the choices.
 */
export function agentChoice(stored: StoredAgentChoices, key: string): ModelAndEffort {
  const entry = Object.hasOwn(stored, key) ? stored[key] : undefined
  if (typeof entry !== 'object' || entry === null) return { model: null, effort: null }
  const { model, effort } = entry as Record<string, unknown>
  return {
    model: typeof model === 'string' && MODEL_NAME.test(model) ? model : null,
    effort: isEffort(effort) ? effort : null
  }
}

/**
 * The choice under every icon the bar shows, for the window: each agent
 * type's, then each role's in the bar (#201).
 */
export function agentChoices(
  stored: StoredAgentChoices,
  roles: readonly Pick<BarRole, 'name'>[] = []
): Record<AgentChoiceKey, ModelAndEffort> {
  const keys: AgentChoiceKey[] = [
    ...AGENT_TYPES.map((type) => type.id),
    ...roles.map((role) => roleChoiceKey(role.name))
  ]
  return Object.fromEntries(keys.map((key) => [key, agentChoice(stored, key)])) as Record<
    AgentChoiceKey,
    ModelAndEffort
  >
}

/**
 * The stored choices with one icon's changed. Default is left out, and an
 * icon back on Default and Default is removed. The others are kept, also ones
 * a later version of the app saved, and a role's that is off for now.
 */
export function withAgentChoice(
  stored: StoredAgentChoices,
  key: AgentChoiceKey,
  choice: ModelAndEffort
): StoredAgentChoices {
  const next: Record<string, unknown> = { ...stored }
  const entry = {
    ...(choice.model ? { model: choice.model } : {}),
    ...(choice.effort ? { effort: choice.effort } : {})
  }
  if (Object.keys(entry).length === 0) delete next[key]
  else next[key] = entry
  return next
}
