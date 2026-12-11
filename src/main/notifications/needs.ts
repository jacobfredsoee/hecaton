// What needs you across all projects (design section 17), and which of it is
// new. Pure: built from the agents views the window also gets.

import type { AgentsView } from '../../shared/agents'
import type { NeedItem } from '../../shared/notifications'

export interface ProjectNeedsSource {
  projectId: string
  projectName: string
  view: AgentsView
}

const PERMISSION_BODY = 'Open its terminal to answer it.'

export function listNeeds(projects: ProjectNeedsSource[]): NeedItem[] {
  const items: NeedItem[] = []
  for (const { projectId, projectName, view } of projects) {
    // Your own chats: only a permission prompt needs you.
    for (const agent of view.agents) {
      if (agent.badge !== 'permission prompt') continue
      items.push({
        key: `${projectId} ${agent.sessionId} permission-prompt`,
        projectId,
        kind: 'permission-prompt',
        sessionId: agent.sessionId,
        title: `${projectName}: ${agent.label} is waiting on a permission prompt`,
        body: PERMISSION_BODY
      })
    }

    for (const pair of view.pairs) {
      // A done pair needs nothing more. A merged one only needs you if its clean-up failed.
      if (pair.status === 'done') continue
      const heading = `#${pair.issueNumber} ${pair.title}`
      if (pair.status === 'merged') {
        if (pair.attention?.kind === 'cleanup-failed') {
          items.push({
            key: `${projectId} ${pair.pairId} cleanup-failed`,
            projectId,
            kind: 'failed',
            sessionId: pair.agents[0]?.sessionId ?? null,
            title: `${heading}: needs you`,
            body: pair.attention.message
          })
        }
        continue
      }
      const sessionOf = (agentId: string): string | null =>
        pair.agents.find((agent) => agent.agentId === agentId)?.sessionId ?? null
      const role = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1)
      const add = (item: Omit<NeedItem, 'projectId'>): void => {
        items.push({ ...item, projectId })
      }
      for (const agent of pair.description.agents) {
        const key = `${projectId} ${pair.pairId} ${agent.id}`
        const sessionId = sessionOf(agent.id)
        const { state } = agent
        if (state.kind === 'needs-you') {
          add({
            // A second question in a row is a new occurrence.
            key: `${key} needs-you ${state.question}`,
            kind: 'needs-you',
            sessionId,
            title: `${heading}: ${role(agent.role)} asks`,
            body: state.question
          })
        } else if (state.kind === 'permission-prompt') {
          add({
            key: `${key} permission-prompt`,
            kind: 'permission-prompt',
            sessionId,
            title: `${heading}: ${role(agent.role)} is waiting on a permission prompt`,
            body: PERMISSION_BODY
          })
        } else if (state.kind === 'failed') {
          add({
            key: `${key} failed`,
            kind: 'failed',
            sessionId,
            title: `${heading}: ${role(agent.role)} failed`,
            body: state.reason
          })
        } else if (state.kind === 'vanished') {
          add({
            key: `${key} session-gone`,
            kind: 'session-gone',
            sessionId,
            title: `${heading}: the ${agent.role} session is gone`,
            body: 'It was removed or has died. Stop the pair, or start the issue again.'
          })
        }
      }

      // The pair as a whole: the agent that does the work is the one to show.
      const firstSession = pair.agents[0]?.sessionId ?? null
      if (pair.description.phase === 'round limit' || pair.attention?.kind === 'round-limit') {
        add({
          key: `${projectId} ${pair.pairId} round-limit`,
          kind: 'round-limit',
          sessionId: firstSession,
          title: `${heading}: round limit reached`,
          body:
            pair.attention?.kind === 'round-limit'
              ? pair.attention.message
              : `Changes were requested ${pair.description.round.max} times. Read the pull request and decide how to go on.`
        })
      }
      // A hand-off waiting for a stopped session. The same attention is used for
      // a gone one, which is listed above already.
      const gone = pair.description.agents.some((agent) => agent.state.kind === 'vanished')
      if (pair.attention?.kind === 'session-stopped' && !gone) {
        const stopped = pair.description.agents.find((agent) => agent.state.kind === 'stopped')
        add({
          key: `${projectId} ${pair.pairId} session-stopped`,
          kind: 'session-stopped',
          sessionId: (stopped ? sessionOf(stopped.id) : null) ?? firstSession,
          title: `${heading}: a hand-off is waiting`,
          body: pair.attention.message
        })
      }
      if (
        pair.attention?.kind === 'review-token-missing' ||
        pair.attention?.kind === 'start-failed'
      ) {
        add({
          key: `${projectId} ${pair.pairId} ${pair.attention.kind}`,
          kind: pair.attention.kind === 'review-token-missing' ? 'review-token-missing' : 'failed',
          sessionId: firstSession,
          title: `${heading}: needs you`,
          body: pair.attention.message
        })
      }
    }
  }
  return items
}

/** The items that were not open before: each is one new occurrence, to notify once. */
export function newNeeds(previous: readonly NeedItem[], current: readonly NeedItem[]): NeedItem[] {
  const open = new Set(previous.map((item) => item.key))
  return current.filter((item) => !open.has(item.key))
}
