// What needs you across all projects (docs/wiki/notifications.md), and which of
// it is new. Pure: built from the agents views the window also gets.

import { capitalized, noteText, type AgentsView, type PairAgentsView } from '../../shared/agents'
import type { NeedItem } from '../../shared/notifications'
import { mainFailures } from '../sessions/main-failures'

export interface ProjectNeedsSource {
  projectId: string
  projectName: string
  view: AgentsView
}

const PERMISSION_BODY = 'Open its terminal to answer it.'

/**
 * The session to open for a pair as a whole: the agent that does the work,
 * the one at the build step, also when the taskmaster that leads the issue or
 * a planner is listed above it (#211); else its first agent.
 */
function workSession(pair: PairAgentsView): string | null {
  return (pair.agents.find((agent) => agent.step === 'build') ?? pair.agents[0])?.sessionId ?? null
}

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
            sessionId: workSession(pair),
            title: `${heading}: needs you`,
            body: pair.attention.message
          })
        }
        continue
      }
      const sessionOf = (agentId: string): string | null =>
        pair.agents.find((agent) => agent.agentId === agentId)?.sessionId ?? null
      const add = (item: Omit<NeedItem, 'projectId'>): void => {
        items.push({ ...item, projectId })
      }
      for (const agent of pair.description.agents) {
        const key = `${projectId} ${pair.pairId} ${agent.id}`
        const sessionId = sessionOf(agent.id)
        const { state } = agent
        if (state.kind === 'needs-you') {
          // A question with the role that leads the issue needs you only once
          // it comes to you (#213): passed on with its note, or as today.
          const asked = pair.description.questions.find(
            (question) => question.open && question.agent === agent.id
          )
          const note = asked?.note ?? null
          const passedOn = asked?.state === 'passed-on' && note?.role ? note.role : null
          add({
            // One key per question, by when it was asked: a second question
            // in a row is a new occurrence, and a question that comes to you
            // later is notified once.
            key: `${key} needs-you ${asked?.time ?? state.question}`,
            kind: 'needs-you',
            sessionId,
            title: passedOn
              ? `${heading}: ${capitalized(agent.role)} asks, passed on by the ${passedOn}`
              : `${heading}: ${capitalized(agent.role)} asks`,
            body: note ? `${state.question}\n${noteText(note)}` : state.question
          })
        } else if (state.kind === 'permission-prompt') {
          add({
            key: `${key} permission-prompt`,
            kind: 'permission-prompt',
            sessionId,
            title: `${heading}: ${capitalized(agent.role)} is waiting on a permission prompt`,
            body: PERMISSION_BODY
          })
        } else if (state.kind === 'failed') {
          add({
            key: `${key} failed`,
            kind: 'failed',
            sessionId,
            title: `${heading}: ${capitalized(agent.role)} failed`,
            body: state.reason
          })
        } else if (state.kind === 'vanished') {
          add({
            key: `${key} session-gone`,
            kind: 'session-gone',
            sessionId,
            title: `${heading}: the ${agent.role} session is gone`,
            body: 'It was removed or has died. Stop the team, or start the issue again.'
          })
        }
      }

      // The pair as a whole: the agent that does the work is the one to show.
      const firstSession = workSession(pair)
      if (pair.description.phase === 'round limit' || pair.attention?.kind === 'round-limit') {
        add({
          key: `${projectId} ${pair.pairId} round-limit`,
          kind: 'round-limit',
          sessionId: firstSession,
          title: `${heading}: round limit reached`,
          body:
            pair.attention?.kind === 'round-limit'
              ? pair.attention.message
              : `Changes were requested ${pair.description.round?.max ?? 'too many'} times. Read the pull request and decide how to go on.`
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
      // A hand-off waiting on a session that stays busy after its agent said
      // it rests (#517): its terminal is the one to look in.
      if (pair.attention?.kind === 'session-busy') {
        const { agent } = pair.attention
        add({
          key: `${projectId} ${pair.pairId} session-busy`,
          kind: 'session-busy',
          sessionId: (agent !== undefined ? sessionOf(agent) : null) ?? firstSession,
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
      // A lead that has not decided whether its issue is planned first
      // (#212): you talk to it, so its terminal is the one to open.
      if (pair.attention?.kind === 'lead-silent') {
        add({
          key: `${projectId} ${pair.pairId} lead-silent`,
          kind: 'lead-silent',
          sessionId: pair.agents.find((agent) => agent.step === 'lead')?.sessionId ?? firstSession,
          title: `${heading}: needs you`,
          body: pair.attention.message
        })
      }
      // An agent that stopped before it reported, and did not go on after the
      // app told it to continue (#518): its terminal is the one to open.
      if (pair.attention?.kind === 'did-not-continue') {
        const agent = pair.attention.agent ?? ''
        add({
          key: `${projectId} ${pair.pairId} did-not-continue ${agent}`,
          kind: 'did-not-continue',
          sessionId: sessionOf(agent) ?? firstSession,
          title: `${heading}: needs you`,
          body: pair.attention.message
        })
      }
      if (pair.attention?.kind === 'checks-limit') {
        add({
          key: `${projectId} ${pair.pairId} checks-limit`,
          kind: 'checks-limit',
          sessionId: firstSession,
          title: `${heading}: checks keep failing`,
          body: pair.attention.message
        })
      }

      // Approved, or in a team with no review step (#198), with every gate
      // open and auto-merge off: it waits for your click (#89).
      if (pair.description.phase === 'ready to merge') {
        const number = pair.merge?.pullRequest?.number ?? pair.description.pullRequest
        const pr = number !== null ? `PR #${number}` : null
        // A team with no review step has no rounds.
        const reviewed = pair.description.round !== null
        add({
          key: `${projectId} ${pair.pairId} ready-to-merge`,
          kind: 'ready-to-merge',
          sessionId: firstSession,
          title: `${heading}: ready to merge`,
          body: reviewed
            ? `${pr ?? 'The pull request'} is approved and every merge gate is open. Press Merge to merge it.`
            : `Nobody reviews ${pr ?? 'the pull request'}, and every merge gate is open. Press Merge to merge it.`
        })
      }

      // Stuck: a gate holds it back and nobody acts on it (#88).
      const stuck = pair.merge?.stuck
      // A failing default branch is one item per failed run, below.
      if (stuck && stuck.gate !== 'main-healthy') {
        add({
          key: `${projectId} ${pair.pairId} stuck ${stuck.gate}`,
          kind: 'stuck',
          sessionId: firstSession,
          title: `${heading}: stuck`,
          body: `Nobody is acting on it. ${stuck.label}: ${stuck.reason}`
        })
      }
    }

    // A queued pair that could not start when its turn came (#100). Remove, or
    // starting the issue again, resolves it.
    for (const pair of view.queued) {
      if (pair.error === null) continue
      items.push({
        key: `${projectId} ${pair.pairId} left-queue`,
        projectId,
        kind: 'failed',
        sessionId: null,
        title: `#${pair.issueNumber} ${pair.title}: could not start from the queue`,
        body: pair.error
      })
    }

    // One item per failed run, for the whole project, however many pairs it
    // holds back (#88).
    for (const { key, repo, reason, held } of mainFailures(view.pairs)) {
      items.push({
        key: `${projectId} main-failed ${key}`,
        projectId,
        kind: 'main-failed',
        sessionId: null,
        title: `${projectName}: ${repo} cannot merge`,
        body: `${reason} It holds back ${held.join(', ')}, and no agent in a team can fix it.`
      })
    }
  }
  return items
}

/** The items that were not open before: each is one new occurrence, to notify once. */
export function newNeeds(previous: readonly NeedItem[], current: readonly NeedItem[]): NeedItem[] {
  const open = new Set(previous.map((item) => item.key))
  return current.filter((item) => !open.has(item.key))
}
