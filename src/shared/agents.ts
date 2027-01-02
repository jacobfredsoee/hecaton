// Agents as the main process and the window both see them.

import type { AgentEmblem } from './emblems'
import { pendingLine, type ModelAndEffort } from './models'

/** The longest name you can give a chat, in characters (#115). */
export const CHAT_NAME_MAX = 60

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/**
 * The first `max` characters of a text, as you see them: an emoji, a flag or
 * a letter with its accent is one character and is never cut in half.
 */
export function firstCharacters(text: string, max: number): string {
  let kept = ''
  let count = 0
  for (const { segment } of graphemes.segment(text)) {
    if (count === max) break
    kept += segment
    count += 1
  }
  return kept
}

/**
 * A name you gave a chat, as the app keeps it (#115): one line, trimmed, at
 * most 60 characters. Null when nothing is left, which takes the chat back to
 * the name it gave itself (#144), or "Chat N" if it has none.
 */
export function chatName(text: string): string | null {
  const line = text.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim()
  return firstCharacters(line, CHAT_NAME_MAX).trim() || null
}

/**
 * A role name or a label with its first letter capitalised, for where it
 * starts a line you read (#325): `worker` is `Worker`. The rest is kept as it
 * is.
 */
export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The line under a question for a note (#396): its role capitalised, a colon,
 * then its text, as `Taskmaster: ask Jacob`. A note with no role is its text
 * alone. On screen and in a notification it is said the same way.
 */
export function noteText(note: { role: string | null; text: string }): string {
  return `${note.role ? `${capitalized(note.role)}: ` : ''}${note.text}`
}

/**
 * A short word for an agent's state, or Claude Code's own words when they are
 * unknown. `failed` is a session Claude Code could not start (#574).
 */
export type AgentBadge =
  'working' | 'idle' | 'permission prompt' | 'stopped' | 'failed' | 'starting' | (string & {})

export interface AgentView {
  sessionId: string
  /** The session name, for example `hecaton-memini-chat-2`. */
  name: string
  /**
   * What the app shows, for example `Chat 2`. For a chat: the name you gave
   * it (#115), else the name it gave itself (#144), else `Chat N`. For every
   * other agent: the name it gave itself (#532), else `what`.
   */
  label: string
  /** Whether you can give it a name of your own: chats only, for now (#115). */
  canRename: boolean
  badge: AgentBadge
  /** The terminal attached to it, or null when it is stopped. */
  terminalId: string | null
  stopped: boolean
  /** For an agent of a pair: its id in the pair, for example `worker-1`. */
  agentId?: string
  /**
   * For an agent of a pair: its role's step in the issue's path, for example
   * `build`, or null for a role with none (#211).
   */
  step?: string | null
  /**
   * What it is, shown in front of its model line (#174, #532), also before
   * it names itself: "Generalist" for every chat, including chats started
   * before the agent bar, else the name the app gives it, such as "Reviewer
   * 2" for an agent from the bar, "Worker" for an agent of a team, "Talk
   * #12" for a talk (#123) and "Explain #12" for an explainer (#305).
   */
  what: string
  /**
   * Its small emblem, in front of its name in the agents pane (#200): its
   * role's, the one your own roles share with the first letter of the role's
   * title, or Generalist's for a chat or a talk. The main process decides it.
   */
  emblem: AgentEmblem
  /**
   * Its model line (#39, #103), for example "Opus 5.5, high effort": the model
   * and effort its status line reports, or until then the ones asked for,
   * marked as not confirmed; what was asked for too when it differs. Null
   * when nothing is known yet.
   */
  modelLine: string | null
  /** The model and effort it was asked to run on, each null for your default. */
  asked: ModelAndEffort
  /** A model and effort to restart it on once it is idle, each null for your default. */
  pendingChange: ModelAndEffort | null
  /** Whether it can be restarted on another model or effort. */
  canChangeModel: boolean
  /**
   * Whether Restart is offered: an agent of a running team whose session is
   * stopped or gone (docs/wiki/stuck.md). The main process decides it, from
   * the rules `restart` refuses by.
   */
  canRestart: boolean
  /** The sessions this one replaced when it was restarted on another model or effort, for the window to follow. */
  replaces?: string[]
  /** For a talk (#123): the key of the issue it is about, `owner/repo#number`. */
  talkAbout?: string
  /**
   * For a chat, talk, explainer or agent from the bar whose session Claude
   * Code lists as failed (#574): it could not start, and attaching does not
   * bring it back, so it has Remove and no Restart. `reason` is Claude Code's
   * own words, shown as text, or null when they could not be read.
   */
  failed?: { reason: string | null }
}

/**
 * The second line of an agent's row in the agents pane (#174, #532): what it
 * is, then its model line (#39, #103), "Generalist · Opus 5.5, xhigh effort"
 * or "Reviewer 2 · Opus 5.5, xhigh effort", or what it is alone, "Worker",
 * when nothing is known of its model. A change waiting for it to be idle
 * follows: "Generalist · Opus 5.5. Restarts on sonnet when idle".
 */
export function agentLine(
  agent: Pick<AgentView, 'what' | 'modelLine' | 'asked' | 'pendingChange'>
): string {
  const whatAndModel = [agent.what, agent.modelLine].filter(Boolean).join(' · ')
  const pending = agent.pendingChange ? pendingLine(agent.asked, agent.pendingChange) : null
  return [whatAndModel, pending].filter(Boolean).join('. ')
}

/**
 * The button that starts what waits for a folder to be trusted, and the name
 * the main process gives it in its messages: "Start chat", "Start talk" for a
 * talk about an issue (#123), "Start explainer" for a team's explainer
 * (#305), "Start team" for a team's start on an issue (#618), or "Start
 * Worker" for an agent of a role from the agent bar (#201).
 */
export function trustStartLabel(waiting: {
  talk: string | null
  role: { title: string } | null
  explain?: string
  team?: string
}): string {
  if (waiting.talk) return 'Start talk'
  if (waiting.explain) return 'Start explainer'
  if (waiting.team) return 'Start team'
  if (waiting.role) return `Start ${waiting.role.title}`
  return 'Start chat'
}

import type { Approver } from './approval'
import type { MergeView, PairAttention, PairDescription, PairStatus } from './pairs'

/** A pair's agents, grouped under its issue (docs/wiki/agents-pane.md). */
export interface PairAgentsView {
  pairId: string
  issueKey: string
  /**
   * A team of one planner on its issue, from Clarify (#206): no branch, pull
   * request, round, gates, Merge or auto-merge.
   */
  clarify: boolean
  /** `owner/name`. */
  repo: string
  issueNumber: number
  title: string
  branch: string | null
  status: PairStatus
  agents: AgentView[]
  /** Where the pair stands, from its event log and its sessions. */
  description: PairDescription
  /** What needs you about the pair, as the reconciler found it. */
  attention: PairAttention | null
  /** Its pull request and merge gates, once one is reported. */
  merge: MergeView | null
  /** Whether the app merges it as soon as every gate is open. */
  autoMerge: boolean
  /**
   * Who approves its pull request, from `whoApproves` (#197). For `you`, the
   * strip shows why there is no auto-merge in place of its switch.
   */
  approver: Approver
  /**
   * Whether its heading offers Explain (#305): a team that is starting or
   * running, never one that is merged, done or stopped. The main process
   * decides it.
   */
  canExplain: boolean
}

/**
 * A failing default branch (#88), once per failed run for the project, with
 * the pull requests or issues it holds back: no agent in a team can fix it.
 */
export interface MainFailureView {
  /** `owner/name`, then the failed run's link: one failure per key. */
  key: string
  /** `owner/name`. */
  repo: string
  reason: string
  /** The failed run, when known. */
  link?: string
  /** What it holds back, each `PR #n` or `#n`. */
  held: string[]
}

/** A row under Done (#150): a stopped agent, by its session, or a done pair. */
export type DoneEntry = { kind: 'agent'; sessionId: string } | { kind: 'pair'; pairId: string }

/**
 * A pair waiting its turn (#100) or for its blockers (#117), or one that left
 * the queue without starting, with why.
 */
export interface QueuedPairView {
  pairId: string
  issueKey: string
  /** `owner/name`. */
  repo: string
  issueNumber: number
  title: string
  /** Its place in line, 1 being next; null while it waits for its blockers, or once it left the queue. */
  place: number | null
  /** While it waits for its blockers (#117): its open blockers, as issue keys. Otherwise null. */
  waitsFor: string[] | null
  /** Why it could not start when its turn came; null while it waits. */
  error: string | null
  /** Queued by auto queue (#430): its row says "auto". */
  autoQueued: boolean
}

export interface AgentsView {
  projectId: string
  /**
   * Chats, talks (#123) and agents started with a role from the agent bar
   * (#201) whose session runs, listed above the pairs.
   */
  agents: AgentView[]
  /**
   * Chats, talks and agents started with a role from the agent bar whose
   * session is stopped (#102). The window lists them under Done, with Restart.
   */
  stoppedAgents: AgentView[]
  pairs: PairAgentsView[]
  /**
   * The failing default branches that hold teams back, from `mainFailures`
   * (#88), one per failed run. The window says each once, above the teams.
   */
  mainFailures: MainFailureView[]
  /**
   * What Done lists, in its order (#150): every stopped agent and every done
   * pair, mixed, the one that finished last at the top (#170).
   */
  done: DoneEntry[]
  /**
   * Pairs waiting their turn, in line (#100), then those waiting for their
   * blockers (#117), then those that left the queue. Listed below the pairs.
   */
  queued: QueuedPairView[]
  /**
   * An interactive `claude` asking to trust a folder, before a chat can start
   * there. `talk` is the issue key when what waits is a talk about it (#123),
   * and `role` the role when it is an agent started from the agent bar
   * (#201); both are null for a chat. `explain` is the team when what waits
   * is its explainer (#305), and `team` the issue key when it is a team's
   * start on it (#618), each left out otherwise.
   */
  trust: {
    folder: string
    terminalId: string
    talk: string | null
    role: { name: string; title: string } | null
    explain?: string
    team?: string
  } | null
  /** What is missing for sessions to work. Null until checked. */
  problems: string[] | null
  /** The last thing that went wrong, such as a chat that could not start. */
  error: string | null
}
