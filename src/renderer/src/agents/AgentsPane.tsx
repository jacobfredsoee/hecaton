import { useEffect, useRef, useState, type JSX } from 'react'
import {
  CHAT_NAME_MAX,
  chatName,
  firstCharacters,
  type AgentsView,
  type AgentView,
  type PairAgentsView,
  type QueuedPairView
} from '../../../shared/agents'
import type { Effort } from '../../../shared/effort'
import { pendingLine } from '../../../shared/models'
import { placeInLine, waitsForText } from '../../../shared/pairs'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'

export type AgentSelection = { kind: 'agent'; sessionId: string } | { kind: 'trust' }

interface AgentsPaneProps {
  projectId: string | null
  view: AgentsView | null
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
  /** The sessions that need you. */
  needsYou: ReadonlySet<string>
}

/** The mark on an agent that needs you (design section 17). */
function NeedsMark(): JSX.Element {
  return (
    <span className="needs-mark" role="img" aria-label="Needs you">
      !
    </span>
  )
}

/** The left pane: the selected project's agents with a state badge each, and New agent. */
export function AgentsPane({
  projectId,
  view,
  selection,
  onSelect,
  needsYou
}: AgentsPaneProps): JSX.Element {
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  /** The model for the next new agent; empty for the role's own, or your default (#39). */
  const [newModel, setNewModel] = useState('')
  /** The effort for the next new agent; null for the role's own, or your default (#103). */
  const [newEffort, setNewEffort] = useState<Effort | null>(null)
  const chosenModel = (): { model?: string; effort?: Effort } | null => {
    const problem = modelProblem(newModel)
    if (problem) {
      setError(problem)
      return null
    }
    return {
      ...(newModel.trim() ? { model: newModel.trim() } : {}),
      ...(newEffort ? { effort: newEffort } : {})
    }
  }

  const newRoleAgent = async (role: string): Promise<void> => {
    if (!projectId) return
    const model = chosenModel()
    if (!model) return
    setMenuOpen(false)
    setStarting(true)
    const result = await window.hecaton.request('agents.newRole', { projectId, role, ...model })
    setStarting(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setError(null)
    onSelect({ kind: 'agent', sessionId: result.value.sessionId })
  }

  const openRolesFolder = async (): Promise<void> => {
    setMenuOpen(false)
    const result = await window.hecaton.request('agents.openRolesFolder')
    setError(result.ok ? null : result.error.message)
  }

  const newChat = async (): Promise<void> => {
    if (!projectId) return
    const model = chosenModel()
    if (!model) return
    setMenuOpen(false)
    setStarting(true)
    const result = await window.hecaton.request('agents.newChat', { projectId, ...model })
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
    <section id="pane-agents" className="pane pane-agents" aria-labelledby="agents-heading">
      <div className="pane-header">
        <h2 id="agents-heading" className="pane-title">
          Agents
        </h2>
        {projectId ? (
          <button
            type="button"
            className="pane-action"
            disabled={starting}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {starting ? 'Starting' : 'New agent'}
          </button>
        ) : null}
      </div>
      {menuOpen && projectId ? (
        <div className="agents-menu">
          <div className="agents-menu-model">
            <label htmlFor="new-agent-model">Model</label>
            <ModelInput
              id="new-agent-model"
              value={newModel}
              placeholder="Default"
              onChange={setNewModel}
            />
          </div>
          <div className="agents-menu-model">
            <label htmlFor="new-agent-effort">Effort</label>
            <EffortSelect
              id="new-agent-effort"
              value={newEffort}
              defaultLabel="Default"
              onChange={setNewEffort}
            />
          </div>
          <div className="agents-menu-items" role="menu" aria-label="New agent">
            <button
              type="button"
              role="menuitem"
              className="agents-menu-item"
              onClick={() => void newChat()}
            >
              <span className="agents-menu-title">Chat</span>
              <span className="agents-menu-detail">A session with no role.</span>
            </button>
            {view?.roleChoices.roles.map((role) => (
              <button
                key={role.name}
                type="button"
                role="menuitem"
                className="agents-menu-item"
                onClick={() => void newRoleAgent(role.name)}
              >
                <span className="agents-menu-title">{role.title}</span>
                <span className="agents-menu-detail">{role.description}</span>
              </button>
            ))}
            {view?.roleChoices.invalid.map((role) => (
              <div
                key={role.file}
                role="menuitem"
                aria-disabled="true"
                className="agents-menu-item agents-menu-invalid"
              >
                <span className="agents-menu-title">{role.file}</span>
                <span className="agents-menu-detail">{role.reason}</span>
              </div>
            ))}
            <button
              type="button"
              role="menuitem"
              className="agents-menu-item agents-menu-folder"
              onClick={() => void openRolesFolder()}
            >
              Open roles folder
            </button>
          </div>
        </div>
      ) : null}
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
      {view ? <MainFailures pairs={view.pairs} /> : null}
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
      {view &&
      view.agents.length === 0 &&
      view.stoppedAgents.length === 0 &&
      view.pairs.length === 0 &&
      view.queued.length === 0 &&
      !view.trust ? (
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
            needsYou={needsYou.has(agent.sessionId)}
          />
        ))}
      </ul>
      {view?.pairs
        .filter((pair) => pair.status !== 'done')
        .map((pair) => (
          <PairGroup
            key={pair.pairId}
            pair={pair}
            projectId={view.projectId}
            selection={selection}
            onSelect={onSelect}
            needsYou={needsYou}
          />
        ))}
      {view && view.queued.length > 0 ? (
        <QueuedPairs projectId={view.projectId} queued={view.queued} />
      ) : null}
      {view ? (
        <DoneGroup view={view} selection={selection} onSelect={onSelect} needsYou={needsYou} />
      ) : null}
    </section>
  )
}

/**
 * Stopped chats and role agents, then done pairs, in one collapsed group
 * (#102). A stopped agent is restarted from here and moves back to the top.
 */
function DoneGroup({
  view,
  selection,
  onSelect,
  needsYou
}: {
  view: AgentsView
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
  needsYou: ReadonlySet<string>
}): JSX.Element | null {
  const pairs = view.pairs.filter((pair) => pair.status === 'done')
  const count = view.stoppedAgents.length + pairs.length
  if (count === 0) return null
  return (
    <details className="agents-done">
      <summary>Done ({count})</summary>
      {view.stoppedAgents.length > 0 ? (
        <ul className="agent-list" aria-label="Stopped agents">
          {view.stoppedAgents.map((agent) => (
            <AgentRow
              key={agent.sessionId}
              agent={agent}
              projectId={view.projectId}
              selected={selection?.kind === 'agent' && selection.sessionId === agent.sessionId}
              onSelect={() => onSelect({ kind: 'agent', sessionId: agent.sessionId })}
              needsYou={needsYou.has(agent.sessionId)}
            />
          ))}
        </ul>
      ) : null}
      {pairs.map((pair) => (
        <PairGroup
          key={pair.pairId}
          pair={pair}
          projectId={view.projectId}
          selection={selection}
          onSelect={onSelect}
          needsYou={needsYou}
        />
      ))}
    </details>
  )
}

/**
 * A failing default branch that holds pairs back (#88), said once for the
 * project per failed run: no agent in a pair can fix it.
 */
function MainFailures({ pairs }: { pairs: PairAgentsView[] }): JSX.Element | null {
  const failures = new Map<
    string,
    { repo: string; reason: string; link?: string; held: string[] }
  >()
  for (const pair of pairs) {
    const stuck = pair.status === 'running' ? pair.merge?.stuck : undefined
    if (stuck?.gate !== 'main-healthy') continue
    const key = `${pair.repo} ${stuck.link ?? ''}`
    const failure = failures.get(key) ?? {
      repo: pair.repo,
      reason: stuck.reason,
      ...(stuck.link ? { link: stuck.link } : {}),
      held: []
    }
    failure.held.push(
      pair.merge?.pullRequest ? `PR #${pair.merge.pullRequest.number}` : `#${pair.issueNumber}`
    )
    failures.set(key, failure)
  }
  if (failures.size === 0) return null
  return (
    <>
      {[...failures].map(([key, failure]) => (
        <p key={key} className="agents-error" role="alert">
          {failure.repo}: {failure.reason} It holds back {failure.held.join(', ')}, and no agent in
          a pair can fix it.
          {failure.link ? (
            <>
              {' '}
              <a href={failure.link} target="_blank" rel="noreferrer">
                Open the run
              </a>
            </>
          ) : null}
        </p>
      ))}
    </>
  )
}

/** A pair's agents, under its issue, with Stop for the whole pair. */
function PairGroup({
  pair,
  projectId,
  selection,
  onSelect,
  needsYou
}: {
  pair: PairAgentsView
  projectId: string
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
  needsYou: ReadonlySet<string>
}): JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  /** The agent whose model is being changed, by session id. */
  const [changing, setChanging] = useState<string | null>(null)
  const restart = async (agentId: string): Promise<void> => {
    const result = await window.hecaton.request('pairs.restartAgent', {
      projectId,
      pairId: pair.pairId,
      agentId
    })
    if (!result.ok) setProblem(result.error.message)
    else setProblem(result.value.restarted ? null : result.value.reason)
  }
  const stop = async (): Promise<void> => {
    setConfirming(false)
    const result = await window.hecaton.request('pairs.stop', { projectId, pairId: pair.pairId })
    if (!result.ok) setProblem(result.error.message)
    else setProblem(result.value.reason ?? null)
  }
  return (
    <section className="pair-group" aria-label={`Pair on #${pair.issueNumber}`}>
      <div className="pair-heading">
        <span className="pair-title">
          #{pair.issueNumber} {pair.title}
        </span>
        {pair.status === 'starting' ? <span>starting</span> : null}
        {pair.status === 'running' && pair.merge?.stuck ? (
          <span className="pair-stuck">stuck</span>
        ) : null}
        {pair.status === 'merged' || pair.status === 'done' ? (
          <span className="pair-merged">{pair.status === 'done' ? 'Done' : 'Merged'}</span>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}>
            Stop
          </button>
        )}
      </div>
      {confirming ? (
        <div
          className="confirm-inline"
          role="dialog"
          aria-label={`Stop the pair on #${pair.issueNumber}`}
        >
          <p>
            Stop the pair on #{pair.issueNumber}? Its sessions stop.
            {pair.branch ? ` The branch ${pair.branch}` : ' Its branch'} and any pull request are
            kept. Changes not committed in its worktree are discarded when the worktree is used
            again.
          </p>
          <button type="button" onClick={() => void stop()}>
            Stop
          </button>
          <button type="button" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : null}
      {problem ? (
        <p className="agents-error" role="alert">
          {problem}
        </p>
      ) : null}
      <ul className="agent-list" aria-label={`Agents of #${pair.issueNumber}`}>
        {pair.agents.map((agent) => (
          <li key={agent.sessionId} className="agent-item">
            <button
              type="button"
              className="agent"
              data-selected={selection?.kind === 'agent' && selection.sessionId === agent.sessionId}
              onClick={() => onSelect({ kind: 'agent', sessionId: agent.sessionId })}
            >
              <span className="agent-label">{agent.label}</span>
              {needsYou.has(agent.sessionId) ? <NeedsMark /> : null}
              <span className="agent-badge" data-badge={agent.badge}>
                {agent.badge}
              </span>
            </button>
            {pair.status === 'running' &&
            agent.agentId &&
            (agent.stopped || agent.badge === 'session gone') ? (
              <button
                type="button"
                className="agent-restart"
                aria-label={`Restart ${agent.label}`}
                onClick={() => void restart(agent.agentId ?? '')}
              >
                Restart
              </button>
            ) : null}
            <ModelLine agent={agent} />
            {selection?.kind === 'agent' &&
            selection.sessionId === agent.sessionId &&
            agent.canChangeModel &&
            changing !== agent.sessionId ? (
              <div className="agent-actions">
                <button type="button" onClick={() => setChanging(agent.sessionId)}>
                  Model and effort
                </button>
              </div>
            ) : null}
            {changing === agent.sessionId ? (
              <ModelChanger agent={agent} projectId={projectId} onDone={() => setChanging(null)} />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The pairs waiting their turn (#100), in line, below the running pairs; then
 * those waiting for their blockers, with the blockers (#117); then those that
 * left the queue without starting, with why. Nothing of them runs, so Remove
 * takes one away with no confirmation.
 */
function QueuedPairs({
  projectId,
  queued
}: {
  projectId: string
  queued: QueuedPairView[]
}): JSX.Element {
  return (
    <section className="queued-pairs" aria-labelledby="queued-pairs-heading">
      <h3 id="queued-pairs-heading" className="queued-pairs-title">
        Queued
      </h3>
      <ul className="agent-list" aria-label="Queued pairs">
        {queued.map((pair) => (
          <QueuedPair key={pair.pairId} projectId={projectId} pair={pair} />
        ))}
      </ul>
    </section>
  )
}

function QueuedPair({ projectId, pair }: { projectId: string; pair: QueuedPairView }): JSX.Element {
  const [problem, setProblem] = useState<string | null>(null)
  const remove = async (): Promise<void> => {
    const result = await window.hecaton.request('pairs.remove', {
      projectId,
      pairId: pair.pairId
    })
    if (!result.ok) setProblem(result.error.message)
    else setProblem(result.value.removed ? null : result.value.reason)
  }
  return (
    <li className="queued-pair">
      <div className="pair-heading">
        <span className="pair-title">
          #{pair.issueNumber} {pair.title}
        </span>
        <span className="queued-place">
          {pair.place !== null
            ? placeInLine(pair.place)
            : pair.waitsFor
              ? waitsForText(pair.issueKey, pair.waitsFor)
              : 'not started'}
        </span>
        <button type="button" onClick={() => void remove()}>
          Remove
        </button>
      </div>
      {pair.error ? (
        <p className="agents-error" role="alert">
          Could not start from the queue: {pair.error}
        </p>
      ) : null}
      {problem ? (
        <p className="agents-error" role="alert">
          {problem}
        </p>
      ) : null}
    </li>
  )
}

function AgentRow({
  agent,
  projectId,
  selected,
  onSelect,
  needsYou
}: {
  agent: AgentView
  projectId: string
  selected: boolean
  onSelect(): void
  needsYou: boolean
}): JSX.Element {
  const [confirming, setConfirming] = useState<'stop' | 'remove' | null>(null)
  const [changing, setChanging] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const row = useRef<HTMLButtonElement>(null)
  /** Whether the row takes the focus back once the name field closes by a key. */
  const refocus = useRef(false)
  useEffect(() => {
    if (renaming || !refocus.current) return
    refocus.current = false
    row.current?.focus()
  }, [renaming])
  const act = async (action: 'stop' | 'remove'): Promise<void> => {
    setConfirming(null)
    const result = await window.hecaton.request(
      action === 'stop' ? 'agents.stop' : 'agents.remove',
      { projectId, sessionId: agent.sessionId }
    )
    setProblem(result.ok ? null : result.error.message)
  }
  /** Resumes its session on the same conversation, and shows its terminal. */
  const restart = async (): Promise<void> => {
    const result = await window.hecaton.request('agents.resume', {
      projectId,
      sessionId: agent.sessionId
    })
    setProblem(result.ok ? null : result.error.message)
    if (result.ok) onSelect()
  }

  const badge = (
    <>
      {needsYou ? <NeedsMark /> : null}
      <span className="agent-badge" data-badge={agent.badge}>
        {agent.badge}
      </span>
    </>
  )

  return (
    <li className="agent-item">
      {renaming ? (
        <div className="agent" data-selected={selected}>
          <NameField
            agent={agent}
            projectId={projectId}
            onDone={({ byKey, problem: failed }) => {
              refocus.current = byKey
              setProblem(failed)
              setRenaming(false)
            }}
          />
          {badge}
        </div>
      ) : (
        <button
          ref={row}
          type="button"
          className="agent"
          data-selected={selected}
          onClick={onSelect}
        >
          <span
            className="agent-label"
            onDoubleClick={agent.canRename ? () => setRenaming(true) : undefined}
          >
            {agent.label}
          </span>
          {badge}
        </button>
      )}
      <ModelLine agent={agent} />
      {selected || agent.stopped ? (
        <div className="agent-actions">
          {agent.stopped ? (
            <button
              type="button"
              aria-label={`Restart ${agent.label}`}
              onClick={() => void restart()}
            >
              Restart
            </button>
          ) : null}
          {selected && agent.stopped ? (
            <button type="button" onClick={() => setConfirming('remove')}>
              Remove
            </button>
          ) : null}
          {selected && !agent.stopped ? (
            <button type="button" onClick={() => setConfirming('stop')}>
              Stop
            </button>
          ) : null}
          {selected && agent.canChangeModel ? (
            <button type="button" onClick={() => setChanging(true)}>
              Model and effort
            </button>
          ) : null}
          {selected && agent.canRename && !renaming ? (
            <button type="button" onClick={() => setRenaming(true)}>
              Rename
            </button>
          ) : null}
        </div>
      ) : null}
      {problem ? (
        <p className="agents-error" role="alert">
          {problem}
        </p>
      ) : null}
      {changing ? (
        <ModelChanger agent={agent} projectId={projectId} onDone={() => setChanging(false)} />
      ) : null}
      {confirming ? (
        <div
          className="confirm-inline"
          role="dialog"
          aria-label={`${confirming === 'stop' ? 'Stop' : 'Remove'} ${agent.label}`}
        >
          <p>
            {confirming === 'stop'
              ? `Stop ${agent.label}? Its conversation is kept, and you can restart it from Done.`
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

/**
 * A chat's name as a text field, in place of the name (#115), with the
 * current name selected. Enter saves; Escape cancels, and so does clicking
 * away without a change. Clicking away after a change saves it. Saved empty,
 * the chat is "Chat N" again.
 */
function NameField({
  agent,
  projectId,
  onDone
}: {
  agent: AgentView
  projectId: string
  onDone(result: { byKey: boolean; problem: string | null }): void
}): JSX.Element {
  const [value, setValue] = useState(agent.label)
  const input = useRef<HTMLInputElement>(null)
  /** Set once Enter, Escape or a click away has decided, so it is decided once. */
  const decided = useRef(false)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  const finish = async (save: boolean, byKey: boolean): Promise<void> => {
    if (decided.current) return
    decided.current = true
    if (!save || chatName(value) === chatName(agent.label)) {
      onDone({ byKey, problem: null })
      return
    }
    const result = await window.hecaton.request('agents.rename', {
      projectId,
      sessionId: agent.sessionId,
      name: value
    })
    onDone({ byKey, problem: result.ok ? null : result.error.message })
  }
  return (
    <input
      ref={input}
      className="agent-name-field"
      aria-label={`Name of ${agent.label}`}
      value={value}
      spellCheck={false}
      // At most 60 characters as the main process counts them, not as maxLength does (#115).
      onChange={(event) => setValue(firstCharacters(event.target.value, CHAT_NAME_MAX))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          void finish(true, true)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          void finish(false, true)
        }
      }}
      onBlur={() => void finish(true, false)}
    />
  )
}

/**
 * The model and effort an agent runs, "Opus 5.5, high effort", and a change
 * waiting for it to be idle (#39, #103).
 */
function ModelLine({ agent }: { agent: AgentView }): JSX.Element | null {
  if (!agent.modelLine && !agent.pendingChange) return null
  const pending = agent.pendingChange ? pendingLine(agent.asked, agent.pendingChange) : null
  return (
    <p className="agent-model" aria-label={`Model of ${agent.label}`}>
      {[agent.modelLine, pending].filter(Boolean).join('. ')}
    </p>
  )
}

/**
 * Restarts an agent on another model or effort, on the same conversation
 * (#39, #103). It starts from what the agent was asked to run on, so changing
 * one keeps the other. The main process does it now if the agent is idle, and
 * otherwise once it is.
 */
function ModelChanger({
  agent,
  projectId,
  onDone
}: {
  agent: AgentView
  projectId: string
  onDone(): void
}): JSX.Element {
  const [value, setValue] = useState(agent.asked.model ?? '')
  const [effort, setEffort] = useState<Effort | null>(agent.asked.effort)
  const [problem, setProblem] = useState<string | null>(null)
  const id = `model-${agent.sessionId}`
  const change = async (): Promise<void> => {
    const wrong = modelProblem(value)
    if (wrong) {
      setProblem(wrong)
      return
    }
    const result = await window.hecaton.request('agents.changeModel', {
      projectId,
      sessionId: agent.sessionId,
      model: value.trim() || null,
      effort
    })
    if (!result.ok) {
      setProblem(result.error.message)
      return
    }
    onDone()
  }
  return (
    <div
      className="confirm-inline"
      role="dialog"
      aria-label={`Model and effort for ${agent.label}`}
    >
      <p>
        Restart {agent.label} on another model or effort? It keeps its conversation. If it is
        working or waiting for you, it restarts once it is idle.
      </p>
      <label htmlFor={id}>Model</label>
      <ModelInput id={id} value={value} placeholder="Default" onChange={setValue} />
      <label htmlFor={`effort-${agent.sessionId}`}>Effort</label>
      <EffortSelect
        id={`effort-${agent.sessionId}`}
        value={effort}
        defaultLabel="Default"
        onChange={setEffort}
      />
      {problem ? (
        <p className="agents-error" role="alert">
          {problem}
        </p>
      ) : null}
      <button type="button" onClick={() => void change()}>
        Restart
      </button>
      <button type="button" onClick={onDone}>
        Cancel
      </button>
    </div>
  )
}
