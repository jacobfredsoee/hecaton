// The agents started with one of your own roles (#34): which session is
// which role. The app only lists, stops, removes or resumes a role agent's
// session when this record names it. One file per project,
// agents/<project>.json, written atomically; an unreadable one is set aside.

import { join } from 'node:path'
import { z } from 'zod'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'
import { safeId } from '../platform/paths'

const recordSchema = z.object({
  sessionId: z.string(),
  /** `hecaton-<project>-<role>-<n>`. */
  name: z.string(),
  role: z.string(),
  /** The role's title when it was started. */
  title: z.string(),
  n: z.number().int().positive(),
  startedAt: z.number()
})

const fileSchema = z.object({ version: z.literal(1), agents: z.array(recordSchema) })

export type RoleAgentRecord = z.infer<typeof recordSchema>

export class RoleAgentStore {
  private readonly loaded = new Map<string, RoleAgentRecord[]>()

  constructor(
    private readonly dir: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** Reads a project's record, once. */
  async load(projectId: string): Promise<RoleAgentRecord[]> {
    const known = this.loaded.get(projectId)
    if (known) return known
    const file = await readJsonOrSetAside(
      this.file(projectId),
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.report
    )
    const agents = file?.agents ?? []
    this.loaded.set(projectId, agents)
    return agents
  }

  /** A loaded project's role agents. Empty until it is loaded. */
  list(projectId: string): RoleAgentRecord[] {
    return this.loaded.get(projectId) ?? []
  }

  async add(projectId: string, record: RoleAgentRecord): Promise<void> {
    const agents = [...(await this.load(projectId)), record]
    await this.save(projectId, agents)
  }

  async remove(projectId: string, sessionId: string): Promise<void> {
    const agents = (await this.load(projectId)).filter((agent) => agent.sessionId !== sessionId)
    await this.save(projectId, agents)
  }

  private async save(projectId: string, agents: RoleAgentRecord[]): Promise<void> {
    this.loaded.set(projectId, agents)
    await writePrivateFile(
      this.file(projectId),
      `${JSON.stringify({ version: 1, agents }, null, 2)}\n`
    )
  }

  private file(projectId: string): string {
    return join(this.dir, `${safeId(projectId, 'project id')}.json`)
  }
}
