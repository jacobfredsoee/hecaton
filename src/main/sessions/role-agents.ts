// The agents started with one of your own roles (#34): which session is
// which role, and the model and effort each runs on (#39, #103), for chats
// too, with the name you gave a chat (#115). The app only lists, stops, removes or resumes a role
// agent's session when this record names it. One file per project,
// agents/<project>.json, written atomically; an unreadable one is set aside.

import { join } from 'node:path'
import { z } from 'zod'
import { chatName } from '../../shared/agents'
import { EFFORT_LEVELS } from '../../shared/effort'
import type { ModelAndEffort } from '../../shared/models'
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
  model: z.string().nullable().default(null),
  /** The effort it runs at; null for your default (#103). */
  effort: z.enum(EFFORT_LEVELS).nullable().default(null)
})

/**
 * A chat started or restarted on a chosen model or effort, or one you gave a
 * name (#115). The session keeps its own name: the app finds its chats by it.
 */
const chatSchema = z.object({
  sessionId: z.string(),
  /** Null for your default. */
  model: z.string().nullable().default(null),
  /** Null for your default (#103). */
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  /** Null for "Chat N". */
  name: z.string().nullable().default(null)
})

const fileSchema = z.object({
  version: z.literal(1),
  agents: z.array(recordSchema),
  chats: z.array(chatSchema).default([])
})

export type RoleAgentRecord = z.infer<typeof recordSchema>
type ChatRecord = z.infer<typeof chatSchema>

export class RoleAgentStore {
  private readonly loaded = new Map<string, RoleAgentRecord[]>()
  private readonly chats = new Map<string, ChatRecord[]>()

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
    // A removed chat's model, effort and name are forgotten with it.
    this.chats.set(
      projectId,
      this.chatRecords(projectId).filter((chat) => chat.sessionId !== sessionId)
    )
    await this.save(projectId, agents)
  }

  /**
   * The model and effort a chat was started on, each null for your default.
   * Both null until the project is loaded.
   */
  chatChoice(projectId: string, sessionId: string): ModelAndEffort {
    const chat = this.chat(projectId, sessionId)
    return { model: chat?.model ?? null, effort: chat?.effort ?? null }
  }

  /** Remembers the model and effort a chat runs on; null forgets either, for your default. */
  async setChatChoice(projectId: string, sessionId: string, choice: ModelAndEffort): Promise<void> {
    await this.updateChat(projectId, sessionId, { model: choice.model, effort: choice.effort })
  }

  /** The name you gave a chat, or null for "Chat N". Null until the project is loaded. */
  chatName(projectId: string, sessionId: string): string | null {
    return this.chat(projectId, sessionId)?.name ?? null
  }

  /**
   * Keeps the name you gave a chat (#115): one line, trimmed, at most 60
   * characters. Empty forgets it, for "Chat N". Returns the name kept.
   */
  async setChatName(projectId: string, sessionId: string, name: string): Promise<string | null> {
    const kept = chatName(name)
    await this.updateChat(projectId, sessionId, { name: kept })
    return kept
  }

  /**
   * A chat restarted on another model or effort: a new session on the same
   * conversation, with its name.
   */
  async replaceChat(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    { model, effort }: ModelAndEffort
  ): Promise<void> {
    const agents = await this.load(projectId)
    const name = this.chatName(projectId, oldSessionId)
    const others = this.chatRecords(projectId).filter(
      (chat) => chat.sessionId !== oldSessionId && chat.sessionId !== sessionId
    )
    this.chats.set(projectId, withChat(others, { sessionId, model, effort, name }))
    await this.save(projectId, agents)
  }

  /** A role agent restarted on another model or effort: a new session on the same conversation. */
  async replace(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    { model, effort }: ModelAndEffort
  ): Promise<void> {
    const agents = (await this.load(projectId)).map((agent) =>
      agent.sessionId === oldSessionId ? { ...agent, sessionId, model, effort } : agent
    )
    await this.save(projectId, agents)
  }

  private chatRecords(projectId: string): ChatRecord[] {
    return this.chats.get(projectId) ?? []
  }

  private chat(projectId: string, sessionId: string): ChatRecord | undefined {
    return this.chatRecords(projectId).find((chat) => chat.sessionId === sessionId)
  }

  private async updateChat(
    projectId: string,
    sessionId: string,
    change: Partial<Omit<ChatRecord, 'sessionId'>>
  ): Promise<void> {
    const agents = await this.load(projectId)
    const chat = {
      sessionId,
      model: null,
      effort: null,
      name: null,
      ...this.chat(projectId, sessionId),
      ...change
    }
    const others = this.chatRecords(projectId).filter((other) => other.sessionId !== sessionId)
    this.chats.set(projectId, withChat(others, chat))
    await this.save(projectId, agents)
  }

  private async save(projectId: string, agents: RoleAgentRecord[]): Promise<void> {
    this.loaded.set(projectId, agents)
    const chats = this.chatRecords(projectId)
    await writePrivateFile(
      this.file(projectId),
      `${JSON.stringify({ version: 1, agents, chats }, null, 2)}\n`
    )
  }

  private file(projectId: string): string {
    return join(this.dir, `${safeId(projectId, 'project id')}.json`)
  }
}

/** The chats with this one added, unless there is nothing to keep about it. */
function withChat(others: ChatRecord[], chat: ChatRecord): ChatRecord[] {
  return chat.model === null && chat.effort === null && chat.name === null
    ? others
    : [...others, chat]
}
