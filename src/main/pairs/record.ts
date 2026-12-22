// Pair records (see docs/wiki/team-records.md). One file per project,
// pairs/<project>.json, written atomically with mode 0600. A record holds a
// list of agents and the assignment it was started from, so it is not shaped
// for exactly two. A pair that waits its turn is a record too (#100): queued,
// with no slot, branch or agents until it starts, so the queue survives a
// restart in the same order. So is one that waits for its blockers (#117):
// queued, with the blockers it waits for. A team that clarifies its issue
// (#206) is a record too: one planner, with the checkout kind `none`, so no
// slot and no branch.

import { z } from 'zod'
import { chatName } from '../../shared/agents'
import { EFFORT_LEVELS } from '../../shared/effort'
import type { PairView } from '../../shared/pairs'
import type { Repo } from '../../shared/projects'
import { newToken } from '../events/tokens'
import { jsonFileWriter, readJsonOrSetAside } from '../platform/files'
import type { Step } from '../roles/format'
import { CHAT_KEY } from '../sessions/chat-names'
import { agentId, pairSessionName, repoPart } from './naming'

const agentSchema = z.object({
  /** For example `worker-1`. */
  id: z.string(),
  role: z.string(),
  /** The model to run on, or null for the user's default. */
  model: z.string().nullable(),
  /** The effort to run at, or null for the user's default (#103). Records written before have none. */
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  sessionName: z.string(),
  sessionId: z.string().nullable(),
  /** When the session was started. Records written before this was kept have none. */
  startedAt: z.number().nullable().default(null),
  /** The agent's report token. A guard against mistakes, not a secret credential. */
  token: z.string(),
  /**
   * For a librarian the lead asked a question (#220): the message file that
   * holds the question, which its first prompt names. It is at no step of the
   * issue's path. Left out for every other agent.
   */
  question: z.string().optional(),
  /**
   * The key of the file the agent names itself in, `chat-names/<key>.json`
   * (#532). Left out for an agent of a team started before, whose brief
   * does not name it.
   */
  nameKey: z.string().regex(CHAT_KEY).optional(),
  /** The name the agent gave itself (#532). Left out until it has one. */
  ownName: z.string().optional()
})

const assignmentSchema = z.object({
  roles: z.array(
    z.object({
      role: z.string(),
      model: z.string().nullable(),
      effort: z.enum(EFFORT_LEVELS).nullable().default(null),
      /**
       * What the role that leads the issue chose for this role (#432), for a
       * model or an effort the project left at Default. It counts from the
       * first start of the role's agent at its step, under the project's
       * setting as it is then. Left out when it chose nothing.
       */
      chosen: z
        .object({ model: z.string().optional(), effort: z.enum(EFFORT_LEVELS).optional() })
        .optional(),
      /**
       * Set when the role that leads the issue picked this role for its step
       * (#222): it took the place of the role there for this issue. Left out
       * for every other role.
       */
      picked: z.literal(true).optional()
    })
  ),
  /**
   * The kind of checkout the team works in. `none` for a team that
   * clarifies its issue (#206): one planner, which changes no files, with no
   * slot, branch or pull request.
   */
  checkout: z.enum(['worktree', 'main', 'none'])
})

const attentionSchema = z.object({
  kind: z.enum([
    'review-token-missing',
    'pull-request-mismatch',
    'round-limit',
    'checks-limit',
    'session-stopped',
    'session-busy',
    'start-failed',
    'cleanup-failed',
    'lead-silent',
    'did-not-continue'
  ]),
  message: z.string(),
  agent: z.string().optional()
})

const recordSchema = z.object({
  id: z.string(),
  issueKey: z.string(),
  issueNumber: z.number(),
  issueTitle: z.string(),
  issueUrl: z.string(),
  repo: z.object({
    owner: z.string(),
    name: z.string(),
    path: z.string(),
    defaultBranch: z.string()
  }),
  assignment: assignmentSchema,
  slot: z
    .object({ id: z.string(), kind: z.enum(['worktree', 'main']), path: z.string() })
    .nullable(),
  branch: z.string().nullable(),
  agents: z.array(agentSchema),
  autoMerge: z.boolean(),
  status: z.enum(['queued', 'starting', 'running', 'failed', 'stopped', 'merged', 'done']),
  error: z.string().nullable(),
  /** What needs you about a running pair. Records written before this was kept have none. */
  attention: attentionSchema.nullable().default(null),
  /** The head commit of the pull request the app merged, for the clean-up. */
  mergedHead: z.string().nullable().default(null),
  /** When the pair was made: when it started, or for a queued pair when it was queued. */
  createdAt: z.number(),
  endedAt: z.number().nullable(),
  /** When it was queued (#100); null for a pair that started at once. Kept once it starts. */
  queuedAt: z.number().nullable().default(null),
  /** Queued with "Start anyway", so an open blocker does not keep it from starting (#100). */
  startAnyway: z.boolean().default(false),
  /**
   * Queued with "Start when unblocked" and waiting for its blockers (#117):
   * its open blockers, as issue keys. Null when it does not wait: it is in
   * line, or never waited, or its blockers closed.
   */
  waitsFor: z.array(z.string()).nullable().default(null),
  /**
   * Queued, or started, by auto queue (#430), not by you. Kept once it
   * starts, so its log says so. Records written before have none.
   */
  autoQueued: z.boolean().default(false)
})

const fileSchema = z.object({
  version: z.literal(1),
  next: z.number().int().positive(),
  pairs: z.array(recordSchema),
  /**
   * The issues you took out of auto queue (#430), by key: you removed one
   * from the queue, or stopped its team. Auto queue does not queue them again
   * until you start one by hand, or it is closed. A file written before has
   * none.
   */
  takenOut: z.array(z.string()).default([])
})

export type AgentRecord = z.infer<typeof agentSchema>
export type Assignment = z.infer<typeof assignmentSchema>
export type PairRecord = z.infer<typeof recordSchema>

/**
 * An agent's step on the issue's path (#330): null for an agent started for a
 * question (#220), which is at no step, else its role's step, read the way the
 * caller reads one.
 */
export function agentStep(
  agent: { role: string; question?: string },
  roleStep: (role: string) => Step | null
): Step | null {
  return agent.question === undefined ? roleStep(agent.role) : null
}

/**
 * The fields every new team record shares (#251): its issue, its repo, and
 * the empty fields of a team that has not run yet. A queued team, a pair and
 * a planner team each spread it and add their own: the assignment, agents,
 * status, auto-merge and the queue fields.
 */
export function newTeamRecord({
  id,
  issue,
  repo,
  createdAt
}: {
  id: string
  issue: { key: string; number: number; title: string; url: string }
  repo: Pick<Repo, 'owner' | 'name' | 'path' | 'defaultBranch'>
  createdAt: number
}): Pick<
  PairRecord,
  | 'id'
  | 'issueKey'
  | 'issueNumber'
  | 'issueTitle'
  | 'issueUrl'
  | 'repo'
  | 'slot'
  | 'branch'
  | 'error'
  | 'attention'
  | 'mergedHead'
  | 'createdAt'
  | 'endedAt'
> {
  return {
    id,
    issueKey: issue.key,
    issueNumber: issue.number,
    issueTitle: issue.title,
    issueUrl: issue.url,
    repo: {
      owner: repo.owner,
      name: repo.name,
      path: repo.path,
      defaultBranch: repo.defaultBranch
    },
    slot: null,
    branch: null,
    error: null,
    attention: null,
    mergedHead: null,
    createdAt,
    endedAt: null
  }
}

/**
 * A new agent for a team's record (#254): `<role>-1`, with no session, a
 * fresh token and a fresh key for the file it names itself in (#532), for one
 * role as an assignment gives it. `repos` are the names of the project's
 * repos, `repoName` among them, for the repo part of its session name (#140).
 */
export function newTeamAgent({
  projectId,
  repoName,
  repos,
  issueNumber,
  role
}: {
  projectId: string
  repoName: string
  repos: readonly string[]
  issueNumber: number
  role: Assignment['roles'][number]
}): AgentRecord {
  const part = repoPart(projectId, repoName, repos)
  return {
    id: agentId(role.role, 1),
    role: role.role,
    model: role.model,
    effort: role.effort,
    sessionName: pairSessionName(projectId, part, issueNumber, role.role),
    sessionId: null,
    startedAt: null,
    token: newToken(),
    nameKey: newToken()
  }
}

/**
 * The record with the names its agents gave themselves (#532), from the names
 * read from their name files, by key, kept by the rules for a chat's own name:
 * one line, trimmed, at most 60 characters. An empty one is ignored, and the
 * name the agent had stays. Null when no agent's name changed.
 */
export function withOwnNames(
  record: PairRecord,
  names: ReadonlyMap<string, string>
): PairRecord | null {
  let changed = false
  const agents = record.agents.map((agent) => {
    const read = agent.nameKey === undefined ? undefined : names.get(agent.nameKey)
    const name = read === undefined ? null : chatName(read)
    if (name === null || name === agent.ownName) return agent
    changed = true
    return { ...agent, ownName: name }
  })
  return changed ? { ...record, agents } : null
}

/**
 * A team of one planner on its issue, from Clarify (#206): its assignment has
 * no checkout. It takes no place under the cap, never has a branch, a
 * reviewer or a merge, and ends when its planner reports that it planned.
 */
export function isClarify(pair: Pick<PairRecord, 'assignment'>): boolean {
  return pair.assignment.checkout === 'none'
}

/** The pair as the window shows it. `place` is its place in line while it is queued. */
export function toPairView(pair: PairRecord, place: number | null = null): PairView {
  return {
    id: pair.id,
    issueKey: pair.issueKey,
    clarify: isClarify(pair),
    issueNumber: pair.issueNumber,
    title: pair.issueTitle,
    repo: `${pair.repo.owner}/${pair.repo.name}`,
    status: pair.status,
    error: pair.error,
    attention: pair.attention,
    autoMerge: pair.autoMerge,
    endedAt: pair.endedAt,
    queuedAt: pair.queuedAt,
    place,
    waitsFor: pair.status === 'queued' ? pair.waitsFor : null,
    autoQueued: pair.autoQueued,
    branch: pair.branch,
    agents: pair.agents.map(
      ({ id, role, sessionName, sessionId, startedAt, model, effort, question, ownName }) => ({
        id,
        role,
        sessionName,
        sessionId,
        startedAt,
        model,
        effort,
        ...(question === undefined ? {} : { question }),
        ...(ownName === undefined ? {} : { ownName })
      })
    ),
    createdAt: pair.createdAt
  }
}

/** The pair records of one project. Every change is written at once. */
export class PairStore {
  private file_: z.infer<typeof fileSchema> = { version: 1, next: 1, pairs: [], takenOut: [] }
  private loaded = false
  private readonly writeFile: (value: unknown) => Promise<void>

  constructor(
    private readonly path: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {
    this.writeFile = jsonFileWriter(path)
  }

  /** No file yet is an empty list. One that cannot be read is set aside and reported. */
  async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    const file = await readJsonOrSetAside(this.path, fileSchema, this.report)
    if (file) this.file_ = file
  }

  all(): PairRecord[] {
    return structuredClone(this.file_.pairs)
  }

  get(id: string): PairRecord | undefined {
    return structuredClone(this.file_.pairs.find((pair) => pair.id === id))
  }

  /** A new, unused pair id. */
  nextId(): string {
    return `pair-${this.file_.next++}`
  }

  /** Adds or replaces a record, then writes the file. */
  async put(record: PairRecord): Promise<void> {
    const index = this.file_.pairs.findIndex((pair) => pair.id === record.id)
    if (index === -1) this.file_.pairs.push(structuredClone(record))
    else this.file_.pairs[index] = structuredClone(record)
    // A new start, or a pair queued, replaces any earlier failed or stopped
    // pair on the same issue. A done team stays under Done, such as the
    // planner that clarified the issue before Start (#206), and so does a
    // merged one until it is cleaned up.
    if (record.status === 'starting' || record.status === 'queued') {
      this.file_.pairs = this.file_.pairs.filter(
        (pair) =>
          pair.id === record.id ||
          pair.issueKey !== record.issueKey ||
          (pair.status !== 'failed' && pair.status !== 'stopped')
      )
    }
    await this.writeFile(this.file_)
  }

  /** Takes a record away, then writes the file. Only a queued pair is removed this way (#100). */
  async remove(id: string): Promise<void> {
    this.file_.pairs = this.file_.pairs.filter((pair) => pair.id !== id)
    await this.writeFile(this.file_)
  }

  /** The issues you took out of auto queue (#430), by key. */
  takenOut(): string[] {
    return [...this.file_.takenOut]
  }

  /**
   * Marks issues taken out of auto queue by you (#430), or brings them back,
   * then writes the file if that changed anything.
   */
  async setTakenOut(keys: readonly string[], out: boolean): Promise<void> {
    const before = new Set(this.file_.takenOut)
    const after = new Set(before)
    for (const key of keys) {
      if (out) after.add(key)
      else after.delete(key)
    }
    if (after.size === before.size && [...after].every((key) => before.has(key))) return
    this.file_.takenOut = [...after]
    await this.writeFile(this.file_)
  }
}
