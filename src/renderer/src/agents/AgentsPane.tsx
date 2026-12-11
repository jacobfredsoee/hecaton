import { useState, type JSX } from 'react'
import type { AgentsView, AgentView } from '../../../shared/agents'

export type AgentSelection = { kind: 'agent'; sessionId: string } | { kind: 'trust' }

interface AgentsPaneProps {
  projectId: string | null
  view: AgentsView | null
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
}

/** The left pane: the selected project's agents with a state badge each, and New chat. */
export function AgentsPane({ projectId, view, selection, onSelect }: AgentsPaneProps): JSX.Element {
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const newChat = async (): Promise<void> => {
    if (!projectId) return
    setStarting(true)
    const result = await window.hecaton.request('agents.newChat', { projectId })
    setStarting(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setError(null)
    if (result.value.sessionId) onSelect({ kind: 'agent', sessionId: result.value.sessionId })
    else if (result.value.trustTerminalId) onSelect({ kind: 'trust' })
  }

  return (
    <section className="pane pane-agents" aria-labelledby="agents-heading">
      <div className="pane-header">
        <h2 id="agents-heading" className="pane-title">
          Agents
        </h2>
        {projectId ? (
          <button
            type="button"
            className="pane-action"
            disabled={starting}
            onClick={() => void newChat()}
          >
            {starting ? 'Starting' : 'New chat'}
          </button>
        ) : null}
      </div>
      {!projectId ? <p className="placeholder">No project selected.</p> : null}
      {view?.problems?.length ? (
        <div className="agents-problems" role="alert" aria-label="Missing tools">
          {view.problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      ) : null}
      {error || view?.error ? (
        <p className="agents-error" role="alert">
          {error ?? view?.error}
        </p>
      ) : null}
      {view?.trust ? (
        <div className="agent-item">
          <button
            type="button"
            className="agent"
            data-selected={selection?.kind === 'trust'}
            onClick={() => onSelect({ kind: 'trust' })}
          >
            <span className="agent-label">Trust this folder</span>
            <span className="agent-badge" data-badge="needs you">
              needs you
            </span>
          </button>
          <div className="agent-actions">
            <p className="agent-hint">
              Choose Yes in the terminal to trust {view.trust.folder}, then press Start chat.
              Choosing No closes it.
            </p>
            <button type="button" disabled={starting} onClick={() => void newChat()}>
              Start chat
            </button>
          </div>
        </div>
      ) : null}
      {view && view.agents.length === 0 && !view.trust ? (
        <p className="placeholder">No agents yet.</p>
      ) : null}
      <ul className="agent-list" aria-label="Agents">
        {view?.agents.map((agent) => (
          <AgentRow
            key={agent.sessionId}
            agent={agent}
            projectId={view.projectId}
            selected={selection?.kind === 'agent' && selection.sessionId === agent.sessionId}
            onSelect={() => onSelect({ kind: 'agent', sessionId: agent.sessionId })}
          />
        ))}
      </ul>
    </section>
  )
}

function AgentRow({
  agent,
  projectId,
  selected,
  onSelect
}: {
  agent: AgentView
  projectId: string
  selected: boolean
  onSelect(): void
}): JSX.Element {
  const [confirming, setConfirming] = useState<'stop' | 'remove' | null>(null)
  const act = async (action: 'stop' | 'remove'): Promise<void> => {
    setConfirming(null)
    await window.hecaton.request(action === 'stop' ? 'agents.stop' : 'agents.remove', {
      projectId,
      sessionId: agent.sessionId
    })
  }

  return (
    <li className="agent-item">
      <button type="button" className="agent" data-selected={selected} onClick={onSelect}>
        <span className="agent-label">{agent.label}</span>
        <span className="agent-badge" data-badge={agent.badge}>
          {agent.badge}
        </span>
      </button>
      {selected ? (
        <div className="agent-actions">
          {agent.stopped ? (
            <button type="button" onClick={() => setConfirming('remove')}>
              Remove
            </button>
          ) : (
            <button type="button" onClick={() => setConfirming('stop')}>
              Stop
            </button>
          )}
        </div>
      ) : null}
      {confirming ? (
        <div
          className="confirm-inline"
          role="dialog"
          aria-label={`${confirming === 'stop' ? 'Stop' : 'Remove'} ${agent.label}`}
        >
          <p>
            {confirming === 'stop'
              ? `Stop ${agent.label}? Its conversation is kept, and you can resume it.`
              : `Remove ${agent.label} from the list? Its conversation is kept by Claude Code.`}
          </p>
          <button type="button" onClick={() => void act(confirming)}>
            {confirming === 'stop' ? 'Stop' : 'Remove'}
          </button>
          <button type="button" onClick={() => setConfirming(null)}>
            Cancel
          </button>
        </div>
      ) : null}
    </li>
  )
}
