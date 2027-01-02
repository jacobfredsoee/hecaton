import { useRef, useState } from 'react'
import { roleChoiceKey, type AgentChoiceKey } from '../../../shared/agent-types'
import type { Effort } from '../../../shared/effort'
import { modelProblem } from '../models/ModelInput'
import { useOneAtATime } from '../useOneAtATime'
import type { AgentSelection } from './AgentsPane'

/** What an agent is started on: the model as typed, empty for Default, and an effort or null for Default. */
export interface StartChoice {
  model: string
  effort: Effort | null
}

/**
 * Starting an agent, shared by the agent bar (#113, #201), the trust row in
 * the agents pane, Talk about it in the issue view (#123) and Explain on a
 * team (#305), so all start an agent the same way: the same checks, the new agent selected, the
 * untrusted-folder case, and a failure said in the agents pane.
 */
export interface AgentStarter {
  /** While a start runs. Another start meanwhile does nothing. */
  starting: boolean
  /** The agent bar's icon whose start runs (#201): `general` or `role:<name>`. Null for a talk. */
  startingKey: AgentChoiceKey | null
  /** The issue whose talk is being started or opened, while that runs (#123). */
  startingTalk: string | null
  /** Why the last start failed, for the agents pane to show. */
  error: string | null
  /**
   * Starts a chat: a session with no role in the project's base folder. False
   * when it does not start: no project, a start already running, or a model
   * that is not one, which is then said as the error.
   */
  startChat(choice: StartChoice): boolean
  /** Starts the chat that waited for its folder to be trusted, on what it was asked to run on. */
  startTrustedChat(): boolean
  /**
   * Starts an agent of a role from the agent bar (#201), with no issue, in the
   * project's base folder. The main process refuses a role that is off, with
   * the reason. False when it does not start, as for a chat.
   */
  startRole(role: string, choice: StartChoice): boolean
  /** Starts the role's agent that waited for its folder to be trusted, on what it was asked to run on. */
  startTrustedRole(role: string): boolean
  /**
   * Talk about it (#123): starts a talk about the issue, or opens the one it
   * has; the main process decides which. False when it does not start, as for a chat.
   */
  startTalk(issueKey: string): boolean
  /**
   * Explain (#305): starts an explainer for the team, or opens the one it
   * has; the main process decides which. False when it does not start, as for a chat.
   */
  startExplainer(pairId: string): boolean
  /**
   * Starts the team whose start on an issue waited for its folder to be
   * trusted (#618), with the same request, which the main process keeps.
   * False when it does not start, as for a chat.
   */
  startTrustedTeam(): boolean
}

type RequestChoice = { model?: string; effort?: Effort }
type Started = AgentSelection | null | { error: string }
type StartResult =
  | { ok: true; value: { sessionId: string | null; trustTerminalId: string | null } }
  | { ok: false; error: { message: string } }

const DEFAULT_CHOICE: StartChoice = { model: '', effort: null }

/** The new agent to select, the trust terminal, or why it failed. */
function selectionOf(result: StartResult): Started {
  if (!result.ok) return { error: result.error.message }
  if (result.value.sessionId) return { kind: 'agent', sessionId: result.value.sessionId }
  return result.value.trustTerminalId ? { kind: 'trust' } : null
}

export function useAgentStarter(
  projectId: string | null,
  onSelect: (selection: AgentSelection) => void
): AgentStarter {
  const { busy: starting, run } = useOneAtATime()
  const [startingKey, setStartingKey] = useState<AgentChoiceKey | null>(null)
  const [startingTalk, setStartingTalk] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What the last chat was started on, for Start chat once its folder is trusted. */
  const lastChat = useRef<StartChoice>(DEFAULT_CHOICE)
  /** What each role was last started on, for its start once the folder is trusted (#201). */
  const lastRoles = useRef(new Map<string, StartChoice>())

  /** Runs one start with the request's model and effort, each left out for Default. */
  const start = (
    choice: StartChoice,
    begin: (projectId: string, args: RequestChoice) => Promise<Started>,
    what: { key: AgentChoiceKey } | { talk: string } | { explain: string } | { team: true }
  ): boolean => {
    if (!projectId) return false
    const problem = modelProblem(choice.model)
    if (problem) {
      setError(problem)
      return false
    }
    const model = choice.model.trim()
    const args = {
      ...(model ? { model } : {}),
      ...(choice.effort ? { effort: choice.effort } : {})
    }
    return run(async () => {
      setStartingKey('key' in what ? what.key : null)
      setStartingTalk('talk' in what ? what.talk : null)
      try {
        const result = await begin(projectId, args)
        if (result && 'error' in result) {
          setError(result.error)
          return
        }
        setError(null)
        if (result) onSelect(result)
      } finally {
        setStartingKey(null)
        setStartingTalk(null)
      }
    })
  }

  const startChat = (choice: StartChoice): boolean => {
    const started = start(
      choice,
      async (id, args) =>
        selectionOf(await window.hecaton.request('agents.newChat', { projectId: id, ...args })),
      { key: 'general' }
    )
    if (started) lastChat.current = choice
    return started
  }

  const startRole = (role: string, choice: StartChoice): boolean => {
    const started = start(
      choice,
      async (id, args) =>
        selectionOf(
          await window.hecaton.request('agents.newRole', { projectId: id, role, ...args })
        ),
      { key: roleChoiceKey(role) }
    )
    if (started) lastRoles.current.set(role, choice)
    return started
  }

  // A talk runs on your default model and effort; Model changes it afterwards.
  const startTalk = (issueKey: string): boolean =>
    start(
      DEFAULT_CHOICE,
      async (id) =>
        selectionOf(await window.hecaton.request('agents.talk', { projectId: id, issueKey })),
      { talk: issueKey }
    )

  // So does an explainer (#305).
  const startExplainer = (pairId: string): boolean =>
    start(
      DEFAULT_CHOICE,
      async (id) =>
        selectionOf(await window.hecaton.request('agents.explain', { projectId: id, pairId })),
      { explain: pairId }
    )

  // A team's start runs on its roles' models and efforts, as on Start (#618).
  const startTrustedTeam = (): boolean =>
    start(
      DEFAULT_CHOICE,
      async (id) =>
        selectionOf(await window.hecaton.request('agents.startWaiting', { projectId: id })),
      { team: true }
    )

  return {
    starting,
    startingKey,
    startingTalk,
    error,
    startChat,
    startTrustedChat: () => startChat(lastChat.current),
    startRole,
    startTrustedRole: (role) => startRole(role, lastRoles.current.get(role) ?? DEFAULT_CHOICE),
    startTalk,
    startExplainer,
    startTrustedTeam
  }
}
