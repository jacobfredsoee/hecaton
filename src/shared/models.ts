// Which model an agent runs (#39). The app never keeps a list of model
// names, which would go stale: it offers Claude Code's aliases and takes any
// full model name as free text.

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

/**
 * What an agent shows about its model: the one it is really running, from its
 * status line, or until that arrives the one asked for, marked as not yet
 * confirmed; both when they differ. Null when nothing is known.
 */
export function modelLabel(
  asked: string | null,
  running: { id: string; displayName: string } | null
): string | null {
  if (running) {
    return asked && !sameModel(asked, running.id)
      ? `${running.displayName} (asked for ${asked})`
      : running.displayName
  }
  return asked ? `${asked}, not confirmed yet` : null
}
