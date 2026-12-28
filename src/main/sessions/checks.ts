// The environment check when a project opens: are claude, gh and git found,
// and is gh signed in? Says exactly what is missing.

import type { ToolVersion } from '../platform/tools'

export function environmentProblems(
  tools: ToolVersion[],
  gh: { ok: true } | { ok: false; reason: string }
): string[] {
  const problems: string[] = []
  for (const tool of tools) {
    if (tool.path === null)
      problems.push(tool.error ?? `${tool.name} is not installed or not on the PATH.`)
    else if (tool.version === null)
      problems.push(`${tool.name} does not work: ${tool.error ?? 'no version'}`)
  }
  const ghFound = tools.some((tool) => tool.name === 'gh' && tool.path !== null)
  if (ghFound && !gh.ok) problems.push(gh.reason)
  return problems
}
