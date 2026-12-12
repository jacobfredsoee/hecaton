// Pair records: design section 6. One file per project, pairs/<project>.json,
// written atomically with mode 0600. A record holds a list of agents and the
// assignment it was started from, so it is not shaped for exactly two.

import { z } from 'zod'
import type { PairView } from '../../shared/pairs'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'

const agentSchema = z.object({
  /** For example `worker-1`. */
  id: z.string(),
  role: z.string(),
  /** The model to run on, or null for the user's default. */
  model: z.string().nullable(),
  sessionName: z.string(),
  sessionId: z.string().nullable(),
  /** When the session was started. Records written before this was kept have none. */
  startedAt: z.number().nullable().default(null),
  /** The agent's report token. A guard against mistakes, not a secret credential. */
  token: z.string()
})

const assignmentSchema = z.object({
  roles: z.array(z.object({ role: z.string(), model: z.string().nullable() })),
  checkout: z.enum(['worktree', 'main'])
})

const attentionSchema = z.object({
  kind: z.enum([
    'review-token-missing',
    'pull-request-mismatch',
    'round-limit',
    'checks-limit',
    'session-stopped',
    'start-failed',
    'cleanup-failed'
  ]),
  message: z.string()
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
  status: z.enum(['starting', 'running', 'failed', 'stopped', 'merged', 'done']),
  error: z.string().nullable(),
  /** What needs you about a running pair. Records written before this was kept have none. */
  attention: attentionSchema.nullable().default(null),
  /** The head commit of the pull request the app merged, for the clean-up. */
  mergedHead: z.string().nullable().default(null),
  createdAt: z.number(),
  endedAt: z.number().nullable()
})

const fileSchema = z.object({
  version: z.literal(1),
  next: z.number().int().positive(),
  pairs: z.array(recordSchema)
})

export type AgentRecord = z.infer<typeof agentSchema>
export type Assignment = z.infer<typeof assignmentSchema>
export type PairRecord = z.infer<typeof recordSchema>

/** A pair still working: starting or running. */
export function isActive(pair: Pick<PairRecord, 'status'>): boolean {
  return pair.status === 'starting' || pair.status === 'running'
}

export function toPairView(pair: PairRecord): PairView {
  return {
    id: pair.id,
    issueKey: pair.issueKey,
    issueNumber: pair.issueNumber,
    title: pair.issueTitle,
    repo: `${pair.repo.owner}/${pair.repo.name}`,
    status: pair.status,
    error: pair.error,
    attention: pair.attention,
    autoMerge: pair.autoMerge,
    endedAt: pair.endedAt,
    branch: pair.branch,
    agents: pair.agents.map(({ id, role, sessionName, sessionId, startedAt, model }) => ({
      id,
      role,
      sessionName,
      sessionId,
      startedAt,
      model
    })),
    createdAt: pair.createdAt
  }
}

/** The pair records of one project. Every change is written at once. */
export class PairStore {
  private file_: z.infer<typeof fileSchema> = { version: 1, next: 1, pairs: [] }
  private loaded = false
  private writes: Promise<void> = Promise.resolve()

  constructor(
    private readonly path: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** No file yet is an empty list. One that cannot be read is set aside and reported. */
  async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    const file = await readJsonOrSetAside(
      this.path,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.report
    )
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
    // A new start replaces any earlier failed or stopped pair on the same issue.
    if (record.status === 'starting') {
      this.file_.pairs = this.file_.pairs.filter(
        (pair) => pair.id === record.id || pair.issueKey !== record.issueKey || isActive(pair)
      )
    }
    const snapshot = JSON.stringify(this.file_, null, 2)
    const write = this.writes.then(() => writePrivateFile(this.path, `${snapshot}\n`))
    this.writes = write.catch(() => {})
    await write
  }
}
