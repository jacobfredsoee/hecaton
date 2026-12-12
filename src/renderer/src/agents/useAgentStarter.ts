import { useRef, useState } from 'react'
import type { Effort } from '../../../shared/effort'
import { modelProblem } from '../models/ModelInput'
import type { AgentSelection } from './AgentsPane'

/** What an agent is started on: the model as typed, empty for Default, and an effort or null for Default. */
export interface StartChoice {
  model: string
  effort: Effort | null
}

/**
 * Starting an agent, shared by New agent in the agents pane, the agent bar
 * (#113) and Talk about it in the issue view (#123), so all start a chat the
 * same way: the same checks, the new agent selected, the untrusted-folder
 * case, and a failure said in the agents pane.
 */
export interface AgentStarter {
  /** While a start runs. Another start meanwhile does nothing. */
  starting: boolean
  /** The issue whose talk is being started or opened, while that runs (#123). */
  startingTalk: string | null
  /** Why the last start failed, for the agents pane to show. */
  error: string | null
  setError(error: string | null): void
  /**
   * Starts a chat: a session with no role in the project's base folder. False
   * when it does not start: no project, a start already running, or a model
   * that is not one, which is then said as the error.
   */
  startChat(choice: StartChoice): boolean
  /** Starts the chat that waited for its folder to be trusted, on what it was asked to run on. */
  startTrustedChat(): boolean
  /** Starts an agent with one of your own roles. False when it does not start, as for a chat. */
  startRole(role: string, choice: StartChoice): boolean
  /**
   * Talk about it (#123): starts a talk about the issue, or opens the one it
   * has; the main process decides which. False when it does not start, as for a chat.
   */
  startTalk(issueKey: string): boolean
}

type RequestChoice = { model?: string; effort?: Effort }
type Started = AgentSelection | null | { error: string }

export function useAgentStarter(
  projectId: string | null,
  onSelect: (selection: AgentSelection) => void
): AgentStarter {
  const [starting, setStarting] = useState(false)
  const [startingTalk, setStartingTalk] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Set at once, before the window draws again, so a double click starts one agent. */
  const busy = useRef(false)
  /** What the last chat was started on, for Start chat once its folder is trusted. */
  const lastChat = useRef<StartChoice>({ model: '', effort: null })

  /** Runs one start with the request's model and effort, each left out for Default. */
  const start = (
    choice: StartChoice,
    run: (projectId: string, args: RequestChoice) => Promise<Started>,
    talk: string | null = null
  ): boolean => {
    if (!projectId || busy.current) return false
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
    busy.current = true
    setStarting(true)
    setStartingTalk(talk)
    void run(projectId, args)
      .then((result) => {
        if (result && 'error' in result) {
          setError(result.error)
          return
        }
        setError(null)
        if (result) onSelect(result)
      })
      .finally(() => {
        busy.current = false
        setStarting(false)
        setStartingTalk(null)
      })
    return true
  }

  const startChat = (choice: StartChoice): boolean => {
    const started = start(choice, async (id, args) => {
      const result = await window.hecaton.request('agents.newChat', { projectId: id, ...args })
      if (!result.ok) return { error: result.error.message }
      if (result.value.sessionId) return { kind: 'agent', sessionId: result.value.sessionId }
      return result.value.trustTerminalId ? { kind: 'trust' } : null
    })
    if (started) lastChat.current = choice
    return started
  }

  const startRole = (role: string, choice: StartChoice): boolean =>
    start(choice, async (id, args) => {
      const result = await window.hecaton.request('agents.newRole', {
        projectId: id,
        role,
        ...args
      })
      if (!result.ok) return { error: result.error.message }
      return { kind: 'agent', sessionId: result.value.sessionId }
    })

  // A talk runs on your default model and effort; Model changes it afterwards.
  const startTalk = (issueKey: string): boolean =>
    start(
      { model: '', effort: null },
      async (id) => {
        const result = await window.hecaton.request('agents.talk', { projectId: id, issueKey })
        if (!result.ok) return { error: result.error.message }
        if (result.value.sessionId) return { kind: 'agent', sessionId: result.value.sessionId }
        return result.value.trustTerminalId ? { kind: 'trust' } : null
      },
      issueKey
    )

  return {
    starting,
    startingTalk,
    error,
    setError,
    startChat,
    startTrustedChat: () => startChat(lastChat.current),
    startRole,
    startTalk
  }
}
