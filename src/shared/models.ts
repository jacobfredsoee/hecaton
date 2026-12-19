// Which model an agent runs (#39), and at which effort (#103). The app never
// keeps a list of model names, which would go stale: it offers Claude Code's
// aliases and takes any full model name as free text.

import type { Effort } from './effort'

/** Claude Code's aliases for the latest model of each kind. */
export const MODEL_ALIASES: readonly string[] = ['fable', 'opus', 'sonnet', 'haiku']

/** An alias or a full model name, such as `opus` or `claude-opus-5-5`, with an optional `[1m]`-style suffix. */
export const MODEL_NAME = /^[a-z][a-z0-9.-]{0,62}(\[[a-z0-9]{1,8}\])?$/

/** Whether a model name the app asked for is the one a session reports running. */
export function sameModel(asked: string, runningId: string): boolean {
  const strip = (name: string): string => name.replace(/\[[a-z0-9]+\]$/, '')
  const base = strip(asked)
  const running = strip(runningId)
  // An alias names the latest of a kind: `opus` is running as `claude-opus-5-5`.
  return running === base || running.split('-').includes(base)
}

/** What an agent runs on: a model and an effort, each null for your Claude Code default (#39, #103). */
export interface ModelAndEffort {
  model: string | null
  effort: Effort | null
}

/** What a session's status line reports it runs on; either part may be missing. */
export interface RunningOn {
  model: { id: string; displayName: string } | null
  /** Claude Code's word for the level, such as `high`, shown as it is. */
  effort: string | null
}

/**
 * An agent's model line (#39, #103), for example "Opus 5.5, high effort". The
 * model and effort its status line reports, with what was asked for when that
 * differs: "Sonnet 5.5 (asked for opus)", "Opus 5.5, low effort (asked for
 * high)". Until the status line reports anything, what was asked for, marked
 * "not confirmed yet". A status line that names no effort shows the effort
 * asked for, or none for your default. Null when nothing is known.
 */
export function modelLine(asked: ModelAndEffort, running: RunningOn | null): string | null {
  const confirmed = running !== null && (running.model !== null || running.effort !== null)
  let model: string | null = asked.model
  if (running?.model) {
    model =
      asked.model && !sameModel(asked.model, running.model.id)
        ? `${running.model.displayName} (asked for ${asked.model})`
        : running.model.displayName
  }
  let effort: string | null = asked.effort ? `${asked.effort} effort` : null
  if (running?.effort) {
    effort =
      asked.effort && asked.effort !== running.effort
        ? `${running.effort} effort (asked for ${asked.effort})`
        : `${running.effort} effort`
  }
  const parts = [model, effort].filter((part): part is string => part !== null)
  if (parts.length === 0) return null
  return confirmed ? parts.join(', ') : `${parts.join(', ')}, not confirmed yet`
}

/**
 * A change waiting for the agent to be idle, as its model line says it: what
 * changes, for example "Restarts on high effort when idle" or "Restarts on
 * sonnet when idle". Both when both change, or when neither does.
 */
export function pendingLine(asked: ModelAndEffort, change: ModelAndEffort): string {
  const modelChanges = change.model !== asked.model
  const effortChanges = change.effort !== asked.effort
  const both = !modelChanges && !effortChanges
  const parts: string[] = []
  if (modelChanges || both) parts.push(change.model ?? 'your default model')
  if (effortChanges || both) {
    parts.push(change.effort ? `${change.effort} effort` : 'your default effort')
  }
  return `Restarts on ${parts.join(', ')} when idle`
}

/**
 * A model and an effort chosen for an agent, as a line says them (#432):
 * "sonnet, high effort", "sonnet" or "high effort". A part not chosen is not
 * named.
 */
export function choiceText(choice: { model?: string | null; effort?: Effort | null }): string {
  const parts = [choice.model, choice.effort ? `${choice.effort} effort` : null]
  return parts.filter((part): part is string => typeof part === 'string' && part !== '').join(', ')
}
