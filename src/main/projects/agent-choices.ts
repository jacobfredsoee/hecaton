// The model and effort chosen under each icon of the agent bar (#113), kept
// per project and agent type in projects.json. Pure: the project store keeps
// them, these functions read and change them.

import { AGENT_TYPES, type AgentTypeId } from '../../shared/agent-types'
import { isEffort } from '../../shared/effort'
import { MODEL_NAME, type ModelAndEffort } from '../../shared/models'

/**
 * As kept in projects.json: by agent type, `{ model, effort }`, each left out
 * for Default. Read through `agentChoice`, which takes nothing in it on trust,
 * so a value edited by hand never breaks the file or a start.
 */
export type StoredAgentChoices = Readonly<Record<string, unknown>>

/**
 * What the selectors under an agent type show, and what its icon starts on:
 * Default (null) for what is not saved, and for a stored model or effort that
 * is not one of the choices.
 */
export function agentChoice(stored: StoredAgentChoices, type: string): ModelAndEffort {
  const entry = Object.hasOwn(stored, type) ? stored[type] : undefined
  if (typeof entry !== 'object' || entry === null) return { model: null, effort: null }
  const { model, effort } = entry as Record<string, unknown>
  return {
    model: typeof model === 'string' && MODEL_NAME.test(model) ? model : null,
    effort: isEffort(effort) ? effort : null
  }
}

/** The choice of every agent type the bar shows, for the window. */
export function agentChoices(stored: StoredAgentChoices): Record<AgentTypeId, ModelAndEffort> {
  return Object.fromEntries(
    AGENT_TYPES.map((type) => [type.id, agentChoice(stored, type.id)])
  ) as Record<AgentTypeId, ModelAndEffort>
}

/**
 * The stored choices with one agent type's changed. Default is left out, and a
 * type back on Default and Default is removed. The other types are kept, also
 * ones a later version of the app saved.
 */
export function withAgentChoice(
  stored: StoredAgentChoices,
  type: AgentTypeId,
  choice: ModelAndEffort
): StoredAgentChoices {
  const next: Record<string, unknown> = { ...stored }
  const entry = {
    ...(choice.model ? { model: choice.model } : {}),
    ...(choice.effort ? { effort: choice.effort } : {})
  }
  if (Object.keys(entry).length === 0) delete next[type]
  else next[type] = entry
  return next
}
