import { useEffect, useRef, useState } from 'react'
import type { AgentsView } from '../../../shared/agents'
import { createTerminalInstance, disposeTerminalInstance } from '../terminals/registry'

/** The terminal ids the main process keeps for a project's agents. */
export function agentTerminalIds(view: AgentsView | null): string[] {
  if (!view) return []
  const ids = [
    ...view.agents,
    ...view.stoppedAgents,
    ...view.pairs.flatMap((pair) => pair.agents)
  ].flatMap((agent) => (agent.terminalId ? [agent.terminalId] : []))
  if (view.trust) ids.push(view.trust.terminalId)
  return ids
}

/**
 * The selected project's agents, as the main process last reported them. The
 * window keeps an xterm for every terminal in the list and drops the ones that
 * leave it, so a reload rebuilds everything from the main process.
 */
export function useAgents(projectId: string | null): AgentsView | null {
  const [view, setView] = useState<AgentsView | null>(null)

  useEffect(() => {
    if (!projectId) return
    let current = true
    const unsubscribe = window.hecaton.subscribe('agents.changed', (next) => {
      if (current && next.projectId === projectId) setView(next)
    })
    void window.hecaton.request('agents.list', { projectId }).then((result) => {
      if (current && result.ok) {
        setView((previous) => (previous?.projectId === projectId ? previous : result.value))
      }
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [projectId])

  const shown = view?.projectId === projectId ? view : null

  // Terminals that appear get an xterm; terminals that go away lose theirs.
  const ids = agentTerminalIds(shown).join(' ')
  const known = useRef(new Set<string>())
  useEffect(() => {
    const wanted = new Set(ids ? ids.split(' ') : [])
    for (const id of wanted) createTerminalInstance(id)
    for (const id of known.current) {
      if (!wanted.has(id)) disposeTerminalInstance(id)
    }
    known.current = wanted
  }, [ids])

  return shown
}
