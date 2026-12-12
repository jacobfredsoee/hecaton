// The agents started with one of your own roles (#34): which session is
// which role, and the model each runs on (#39), for chats too. The app only
// lists, stops, removes or resumes a role agent's session when this record
// names it. One file per project, agents/<project>.json, written atomically;
// an unreadable one is set aside.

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
  startedAt: z.number(),
  /** The model it runs on; null for your default (#39). */
  model: z.string().nullable().default(null)
})

/** A chat started on a chosen model, or restarted on one. */
const chatSchema = z.object({ sessionId: z.string(), model: z.string() })

const fileSchema = z.object({
  version: z.literal(1),
  agents: z.array(recordSchema),
  chats: z.array(chatSchema).default([])
})

export type RoleAgentRecord = z.infer<typeof recordSchema>
type ChatModel = z.infer<typeof chatSchema>

export class RoleAgentStore {
  private readonly loaded = new Map<string, RoleAgentRecord[]>()
  private readonly chats = new Map<string, ChatModel[]>()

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
    this.chats.set(projectId, file?.chats ?? [])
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
    this.chats.set(
      projectId,
      this.chatModels(projectId).filter((chat) => chat.sessionId !== sessionId)
    )
    await this.save(projectId, agents)
  }

  /** The model a chat was started on, or null for your default. Null until the project is loaded. */
  chatModel(projectId: string, sessionId: string): string | null {
    return this.chatModels(projectId).find((chat) => chat.sessionId === sessionId)?.model ?? null
  }

  /** Remembers the model a chat runs on; null forgets it, for your default. */
  async setChatModel(projectId: string, sessionId: string, model: string | null): Promise<void> {
    const agents = await this.load(projectId)
    const others = this.chatModels(projectId).filter((chat) => chat.sessionId !== sessionId)
    this.chats.set(projectId, model ? [...others, { sessionId, model }] : others)
    await this.save(projectId, agents)
  }

  /** A role agent restarted on another model: a new session on the same conversation. */
  async replace(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    model: string | null
  ): Promise<void> {
    const agents = (await this.load(projectId)).map((agent) =>
      agent.sessionId === oldSessionId ? { ...agent, sessionId, model } : agent
    )
    await this.save(projectId, agents)
  }

  private chatModels(projectId: string): ChatModel[] {
    return this.chats.get(projectId) ?? []
  }

  private async save(projectId: string, agents: RoleAgentRecord[]): Promise<void> {
    this.loaded.set(projectId, agents)
    const chats = this.chatModels(projectId)
    await writePrivateFile(
      this.file(projectId),
      `${JSON.stringify({ version: 1, agents, chats }, null, 2)}\n`
    )
  }

  private file(projectId: string): string {
    return join(this.dir, `${safeId(projectId, 'project id')}.json`)
  }
}
