import { useEffect, useRef, useState, type JSX } from 'react'
import {
  agentLine,
  CHAT_NAME_MAX,
  chatName,
  firstCharacters,
  trustStartLabel,
  type AgentsView,
  type AgentView,
  type MainFailureView,
  type PairAgentsView,
  type QueuedPairView
} from '../../../shared/agents'
import type { Effort } from '../../../shared/effort'
import { placeInLine, waitsForText } from '../../../shared/pairs'
import { ConfirmInline } from '../ConfirmInline'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'
import { DoneArea } from './DoneArea'
import { RunLink } from './RunLink'
import { SmallEmblem } from './SmallEmblem'
import type { AgentStarter } from './useAgentStarter'

export type AgentSelection = { kind: 'agent'; sessionId: string } | { kind: 'trust' }

interface AgentsPaneProps {
  projectId: string | null
  view: AgentsView | null
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
  /** The sessions that need you. */
  needsYou: ReadonlySet<string>
  /** Starts agents, shared with the agent bar (#113), whose failures show here. */
  starter: AgentStarter
}

/** The mark on an agent that needs you (docs/wiki/notifications.md). */
function NeedsMark(): JSX.Element {
  return (
    <span className="needs-mark" role="img" aria-label="Needs you">
      !
    </span>
  )
}

/**
 * The left pane: the selected project's agents with a state badge each. Chats
 * and agents of a role start from the agent bar (#113, #139, #201), and a
 * start that fails is said here.
 * What runs and Done each scroll in their own area, so nothing is drawn
 * outside the pane (#150).
 */
export function AgentsPane({
  projectId,
  view,
  selection,
  onSelect,
  needsYou,
  starter
}: AgentsPaneProps): JSX.Element {
  const { error } = starter
  // The teams under Done, as the main process names them: the rest run.
  const donePairs = new Set(
    view?.done.flatMap((entry) => (entry.kind === 'pair' ? [entry.pairId] : [])) ?? []
  )

  return (
    <section id="pane-agents" className="pane pane-agents" aria-labelledby="agents-heading">
      <div className="pane-header">
        <h2 id="agents-heading" className="pane-title">
          Agents
        </h2>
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
      {view ? <MainFailures failures={view.mainFailures} /> : null}
      {view &&
      view.agents.length === 0 &&
      view.done.length === 0 &&
      view.pairs.length === 0 &&
      view.queued.length === 0 &&
      !view.trust ? (
        <p className="placeholder">No agents yet.</p>
      ) : null}
      <div className="agents-running">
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
            <TrustActions trust={view.trust} starter={starter} />
          </div>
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
          .filter((pair) => !donePairs.has(pair.pairId))
          .map((pair) => (
            <PairGroup
              key={pair.pairId}
              pair={pair}
              projectId={view.projectId}
              selection={selection}
              onSelect={onSelect}
              needsYou={needsYou}
              starter={starter}
            />
          ))}
        {view && view.queued.length > 0 ? (
          <QueuedPairs projectId={view.projectId} queued={view.queued} />
        ) : null}
      </div>
      {view ? (
        <DoneGroup view={view} selection={selection} onSelect={onSelect} needsYou={needsYou} />
      ) : null}
    </section>
  )
}

/**
 * What to do about a folder Claude Code does not trust yet: the chat, the
 * talk (#123), the team's explainer (#305), the team's start on an issue
 * (#618) or the role's agent from the agent bar (#201) waits for it.
 */
function TrustActions({
  trust,
  starter
}: {
  trust: NonNullable<AgentsView['trust']>
  starter: AgentStarter
}): JSX.Element {
  const { talk, role, explain, team } = trust
  const action = trustStartLabel(trust)
  return (
    <div className="agent-actions">
      <p className="agent-hint">
        Choose Yes in the terminal to trust {trust.folder}, then press {action}. Choosing No closes
        it.
      </p>
      <button
        type="button"
        disabled={starter.starting}
        onClick={() =>
          talk
            ? starter.startTalk(talk)
            : explain
              ? starter.startExplainer(explain)
              : team
                ? starter.startTrustedTeam()
                : role
                  ? starter.startTrustedRole(role.name)
                  : starter.startTrustedChat()
        }
      >
        {action}
      </button>
    </div>
  )
}

/**
 * Stopped chats, talks and role agents, and done pairs, in one collapsed
 * group (#102): one list, the one that finished last at the top (#170), in
 * the order the main process sends (#150). Opened, it scrolls on its own
 * under its "Done (N)" line, and keeps its place while the list changes. A
 * stopped agent is restarted from here and moves back to the top.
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
  if (view.done.length === 0) return null
  const agents = new Map(view.stoppedAgents.map((agent) => [agent.sessionId, agent]))
  const pairs = new Map(view.pairs.map((pair) => [pair.pairId, pair]))
  return (
    <DoneArea count={view.done.length}>
      {view.done.map((entry) => {
        if (entry.kind === 'agent') {
          const agent = agents.get(entry.sessionId)
          return agent ? (
            <AgentRow
              key={`agent ${agent.sessionId}`}
              agent={agent}
              projectId={view.projectId}
              selected={selection?.kind === 'agent' && selection.sessionId === agent.sessionId}
              onSelect={() => onSelect({ kind: 'agent', sessionId: agent.sessionId })}
              needsYou={needsYou.has(agent.sessionId)}
            />
          ) : null
        }
        const pair = pairs.get(entry.pairId)
        return pair ? (
          <li key={`pair ${pair.pairId}`} className="done-pair">
            <PairGroup
              pair={pair}
              projectId={view.projectId}
              selection={selection}
              onSelect={onSelect}
              needsYou={needsYou}
            />
          </li>
        ) : null
      })}
    </DoneArea>
  )
}

/**
 * A failing default branch that holds pairs back (#88), said once for the
 * project per failed run: no agent in a team can fix it. The main process
 * groups them.
 */
function MainFailures({ failures }: { failures: MainFailureView[] }): JSX.Element | null {
  if (failures.length === 0) return null
  return (
    <>
      {failures.map((failure) => (
        <p key={failure.key} className="agents-error" role="alert">
          {failure.repo}: {failure.reason} It holds back {failure.held.join(', ')}, and no agent in
          a team can fix it.
          <RunLink link={failure.link} />
        </p>
      ))}
    </>
  )
}

/**
 * A pair's agents, under its issue, with Stop for the whole pair, and Explain
 * on a running one (#305), which starts or opens its explainer; the main
 * process decides which, and on which teams it is offered. A team that
 * clarifies its issue (#206) is drawn the same, with its one planner.
 */
function PairGroup({
  pair,
  projectId,
  selection,
  onSelect,
  needsYou,
  starter
}: {
  pair: PairAgentsView
  projectId: string
  selection: AgentSelection | null
  onSelect(selection: AgentSelection): void
  needsYou: ReadonlySet<string>
  /** Starts or opens the team's explainer (#305). Left out under Done, where no team runs. */
  starter?: AgentStarter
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
    <section className="pair-group" aria-label={`Team on #${pair.issueNumber}`}>
      <div className="pair-heading">
        <span className="pair-title">
          <span className="pair-number">#{pair.issueNumber}</span> {pair.title}
        </span>
        {pair.status === 'starting' ? <span>starting</span> : null}
        {pair.merge?.stuck ? <span className="pair-stuck">stuck</span> : null}
        {pair.canExplain && starter ? (
          <button
            type="button"
            title="Start a session that reads this team and explains where it stands"
            disabled={starter.starting}
            onClick={() => starter.startExplainer(pair.pairId)}
          >
            Explain
          </button>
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
        <ConfirmInline
          label={`Stop the team on #${pair.issueNumber}`}
          action="Stop"
          onConfirm={() => void stop()}
          onCancel={() => setConfirming(false)}
        >
          {pair.clarify ? (
            // A planner alone has no branch, checkout or pull request (#206).
            <>
              Stop the team on #{pair.issueNumber}? Its planner stops. What it already changed in
              the issue stays.
            </>
          ) : (
            <>
              Stop the team on #{pair.issueNumber}? Its sessions stop.
              {pair.branch ? ` The branch ${pair.branch}` : ' Its branch'} and any pull request are
              kept. Changes not committed in its worktree are discarded when the worktree is used
              again.
            </>
          )}
        </ConfirmInline>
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
              <span className="agent-name">
                <SmallEmblem emblem={agent.emblem} />
                <span className="agent-label">{agent.label}</span>
              </span>
              {needsYou.has(agent.sessionId) ? <NeedsMark /> : null}
              <span className="agent-badge" data-badge={agent.badge}>
                {agent.badge}
              </span>
            </button>
            {agent.canRestart && agent.agentId ? (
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
      <ul className="agent-list" aria-label="Queued teams">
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
          <span className="pair-number">#{pair.issueNumber}</span> {pair.title}
        </span>
        <span className="queued-place">
          {pair.place !== null
            ? placeInLine(pair.place)
            : pair.waitsFor
              ? waitsForText(pair.issueKey, pair.waitsFor)
              : 'not started'}
          {/* Auto queue queued it, not you (#430). */}
          {pair.autoQueued ? (
            <span className="auto-queued" title="Queued by auto queue">
              auto
            </span>
          ) : null}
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
          <SmallEmblem emblem={agent.emblem} />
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
          <span className="agent-name">
            <SmallEmblem emblem={agent.emblem} />
            <span
              className="agent-label"
              onDoubleClick={agent.canRename ? () => setRenaming(true) : undefined}
            >
              {agent.label}
            </span>
          </span>
          {badge}
        </button>
      )}
      <ModelLine agent={agent} />
      {agent.failed?.reason ? <FailureLine agent={agent} reason={agent.failed.reason} /> : null}
      {selected || agent.stopped ? (
        <div className="agent-actions">
          {/* Attaching does not bring back one that failed (#574), so it has Remove in Restart's place. */}
          {agent.stopped && !agent.failed ? (
            <button
              type="button"
              aria-label={`Restart ${agent.label}`}
              onClick={() => void restart()}
            >
              Restart
            </button>
          ) : null}
          {agent.stopped && (selected || agent.failed) ? (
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
        <ConfirmInline
          label={`${confirming === 'stop' ? 'Stop' : 'Remove'} ${agent.label}`}
          action={confirming === 'stop' ? 'Stop' : 'Remove'}
          onConfirm={() => void act(confirming)}
          onCancel={() => setConfirming(null)}
        >
          {confirming === 'stop'
            ? `Stop ${agent.label}? Its conversation is kept, and you can restart it from Done.`
            : `Remove ${agent.label} from the list? Its conversation is kept by Claude Code.`}
        </ConfirmInline>
      ) : null}
    </li>
  )
}

/**
 * A chat's name as a text field, in place of the name (#115), with the
 * current name selected. Enter saves; Escape cancels, and so does clicking
 * away without a change. Clicking away after a change saves it. Saved empty,
 * the chat shows the name it gave itself again (#144), or "Chat N".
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
 * The second line of an agent's row: what it is, then the model and effort it
 * runs, "Generalist · Opus 5.5, high effort" or "Reviewer 2 · Opus 5.5, high
 * effort", and a change waiting for it to be idle (#39, #103, #174, #532).
 * Every row has one, also before the agent names itself. It is one line, cut
 * at the end with "..." so what it is stays in view, with all of it in its
 * tooltip.
 */
function ModelLine({ agent }: { agent: AgentView }): JSX.Element {
  const line = agentLine(agent)
  return (
    <p className="agent-model" aria-label={`Type and model of ${agent.label}`} title={line}>
      {line}
    </p>
  )
}

/**
 * Why Claude Code could not start an agent that failed, in its own words
 * (#574): one muted line under its model line, cut at its end like it, with
 * all of it in its tooltip. Text only, as React shows any string.
 */
function FailureLine({ agent, reason }: { agent: AgentView; reason: string }): JSX.Element {
  const line = `Claude Code: ${reason}`
  return (
    <p className="agent-failure" aria-label={`Why ${agent.label} failed`} title={line}>
      {line}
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
