// The agents started from the agent bar with a role (#34, #201): which session is
// which role, and the model and effort each runs on (#39, #103), for chats
// too, with the name you gave a chat (#115), the talks about issues (#123) and
// the explainers of teams (#305), the name each of them gave itself and the
// key of its name file (#144, #532), and when the app saw each of them stop
// (#150). The app only lists, stops,
// removes or resumes a role agent's, a talk's or an explainer's session when
// this record names it. One file per
// project, agents/<project>.json, written atomically; an unreadable one is
// set aside.

import { join } from 'node:path'
import { z } from 'zod'
import { chatName } from '../../shared/agents'
import { EFFORT_LEVELS } from '../../shared/effort'
import type { ModelAndEffort } from '../../shared/models'
import { jsonFileWriter, readJsonOrSetAside } from '../platform/files'
import { safeId } from '../platform/paths'
import { CHAT_KEY } from './chat-names'

/**
 * How a session other than a chat names itself (#532): the key of its name
 * file, `chat-names/<key>.json`, left out for one started before, which has
 * no brief to name itself with; and the name it gave itself, left out until
 * it has one.
 */
const naming = {
  key: z.string().regex(CHAT_KEY).optional(),
  ownName: z.string().optional()
}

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
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  ...naming
})

/**
 * A chat started or restarted on a chosen model or effort, one you gave a
 * name (#115), or one that names itself (#144). The session keeps its own
 * name: the app finds its chats by it.
 */
const chatSchema = z.object({
  sessionId: z.string(),
  /** Null for your default. */
  model: z.string().nullable().default(null),
  /** Null for your default (#103). */
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  /** The name you gave it. Null for none: its own name, or "Chat N". */
  name: z.string().nullable().default(null),
  /**
   * The key of the file the chat names itself in, `chat-names/<key>.json`
   * (#144). Null for a chat started before #144, which has no brief.
   */
  key: z.string().regex(CHAT_KEY).nullable().default(null),
  /** The name the chat gave itself (#144). Null until it has one. A name you give wins. */
  ownName: z.string().nullable().default(null)
})

/** A talk about an issue (#123): one per issue. */
const talkSchema = z.object({
  sessionId: z.string(),
  /** `hecaton-<project>-<number>-talk`, with `<repo>-` before the number in a project with several repos. */
  name: z.string(),
  /** `owner/repo#number`. */
  issueKey: z.string(),
  startedAt: z.number(),
  /** Null for your default: a talk starts on it, and Model changes it. */
  model: z.string().nullable().default(null),
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  ...naming
})

/** An explainer of a team (#305): one per team. */
const explainerSchema = z.object({
  sessionId: z.string(),
  /** `hecaton-<project>-<number>-explain`, with `<repo>-` before the number in a project with several repos. */
  name: z.string(),
  /** The team it explains. */
  pairId: z.string(),
  /** The team's issue, `owner/repo#number`. */
  issueKey: z.string(),
  startedAt: z.number(),
  /** Null for your default: an explainer starts on it, and Model changes it. */
  model: z.string().nullable().default(null),
  effort: z.enum(EFFORT_LEVELS).nullable().default(null),
  ...naming
})

/**
 * When the app saw a chat's, a talk's, an explainer's or a role agent's session stop (#150).
 * Claude Code's listing has no stop time.
 */
const stopSchema = z.object({
  sessionId: z.string(),
  /** Milliseconds since the epoch. */
  at: z.number()
})

const fileSchema = z.object({
  version: z.literal(1),
  agents: z.array(recordSchema),
  chats: z.array(chatSchema).default([]),
  talks: z.array(talkSchema).default([]),
  explainers: z.array(explainerSchema).default([]),
  stopped: z.array(stopSchema).default([])
})

export type RoleAgentRecord = z.infer<typeof recordSchema>
type ChatRecord = z.infer<typeof chatSchema>
export type TalkRecord = z.infer<typeof talkSchema>
export type ExplainerRecord = z.infer<typeof explainerSchema>

export class RoleAgentStore {
  private readonly loaded = new Map<string, RoleAgentRecord[]>()
  private readonly chats = new Map<string, ChatRecord[]>()
  private readonly talkRecords = new Map<string, TalkRecord[]>()
  private readonly explainerRecords = new Map<string, ExplainerRecord[]>()
  private readonly stops = new Map<string, ReadonlyMap<string, number>>()
  /** Reads under way, so two loads of a project read it once. */
  private readonly reading = new Map<string, Promise<RoleAgentRecord[]>>()
  /** The last write of each project's file: writes go one at a time, in order. */
  private readonly writes = new Map<string, Promise<void>>()
  /** The writer of each project's file. */
  private readonly writers = new Map<string, (value: unknown) => Promise<void>>()

  constructor(
    private readonly dir: string,
    private readonly report: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** Reads a project's record, once. */
  async load(projectId: string): Promise<RoleAgentRecord[]> {
    const known = this.loaded.get(projectId)
    if (known) return known
    // A second load while the first reads waits for it, and never overwrites
    // what was changed after the first one finished.
    const reading = this.reading.get(projectId) ?? this.read(projectId)
    this.reading.set(projectId, reading)
    try {
      return await reading
    } finally {
      this.reading.delete(projectId)
    }
  }

  private async read(projectId: string): Promise<RoleAgentRecord[]> {
    const file = await readJsonOrSetAside(this.file(projectId), fileSchema, this.report)
    const agents = file?.agents ?? []
    this.loaded.set(projectId, agents)
    this.chats.set(projectId, file?.chats ?? [])
    this.talkRecords.set(projectId, file?.talks ?? [])
    this.explainerRecords.set(projectId, file?.explainers ?? [])
    this.stops.set(
      projectId,
      new Map((file?.stopped ?? []).map((stop) => [stop.sessionId, stop.at]))
    )
    return agents
  }

  /** A loaded project's role agents. Empty until it is loaded. */
  list(projectId: string): RoleAgentRecord[] {
    return this.loaded.get(projectId) ?? []
  }

  /** Whether a project's record has been read. */
  isLoaded(projectId: string): boolean {
    return this.loaded.has(projectId)
  }

  /**
   * When each of a loaded project's chats, talks and role agents stopped, as
   * the app saw it, by session id (#150). Empty until it is loaded.
   */
  stopTimes(projectId: string): ReadonlyMap<string, number> {
    return this.stops.get(projectId) ?? new Map()
  }

  /**
   * Keeps a loaded project's stop times (#150). They are known at once; the
   * file is written after.
   */
  setStopTimes(projectId: string, times: ReadonlyMap<string, number>): Promise<void> {
    const agents = this.loaded.get(projectId)
    if (!agents) return Promise.reject(new Error(`The agents of ${projectId} are not loaded.`))
    this.stops.set(projectId, new Map(times))
    return this.save(projectId, agents)
  }

  /** Forgets when a session stopped, as Restart does (#150). Writes only if it had a time. */
  async forgetStop(projectId: string, sessionId: string): Promise<void> {
    const agents = await this.load(projectId)
    if (!this.dropStop(projectId, sessionId)) return
    await this.save(projectId, agents)
  }

  async add(projectId: string, record: RoleAgentRecord): Promise<void> {
    const agents = [...(await this.load(projectId)), record]
    await this.save(projectId, agents)
  }

  async remove(projectId: string, sessionId: string): Promise<void> {
    const agents = (await this.load(projectId)).filter((agent) => agent.sessionId !== sessionId)
    // A removed chat's model, effort, key and names are forgotten with it.
    this.chats.set(
      projectId,
      this.chatRecords(projectId).filter((chat) => chat.sessionId !== sessionId)
    )
    // A removed talk is forgotten, so its issue can have a new one.
    this.talkRecords.set(
      projectId,
      this.talks(projectId).filter((talk) => talk.sessionId !== sessionId)
    )
    // So is a removed explainer, so its team can have a new one (#305).
    this.explainerRecords.set(
      projectId,
      this.explainers(projectId).filter((explainer) => explainer.sessionId !== sessionId)
    )
    // And when it stopped (#150).
    this.dropStop(projectId, sessionId)
    await this.save(projectId, agents)
  }

  /** A loaded project's talks (#123). Empty until it is loaded. */
  talks(projectId: string): TalkRecord[] {
    return this.talkRecords.get(projectId) ?? []
  }

  /** Keeps a new talk, in place of any the issue had. */
  async addTalk(projectId: string, talk: TalkRecord): Promise<void> {
    const agents = await this.load(projectId)
    this.talkRecords.set(projectId, [
      ...this.talks(projectId).filter((other) => other.issueKey !== talk.issueKey),
      talk
    ])
    await this.save(projectId, agents)
  }

  /**
   * Forgets the issue's talk record only, for a talk whose session is gone or
   * is not a talk's. Any chat or role agent record is left alone.
   */
  async forgetTalk(projectId: string, issueKey: string): Promise<void> {
    const agents = await this.load(projectId)
    this.talkRecords.set(
      projectId,
      this.talks(projectId).filter((talk) => talk.issueKey !== issueKey)
    )
    await this.save(projectId, agents)
  }

  /** A talk restarted on another model or effort: a new session on the same conversation. */
  async replaceTalk(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    { model, effort }: ModelAndEffort
  ): Promise<void> {
    const agents = await this.load(projectId)
    this.talkRecords.set(
      projectId,
      this.talks(projectId).map((talk) =>
        talk.sessionId === oldSessionId ? { ...talk, sessionId, model, effort } : talk
      )
    )
    this.dropStop(projectId, oldSessionId)
    await this.save(projectId, agents)
  }

  /** A loaded project's explainers (#305). Empty until it is loaded. */
  explainers(projectId: string): ExplainerRecord[] {
    return this.explainerRecords.get(projectId) ?? []
  }

  /** Keeps a new explainer, in place of any the team had. */
  async addExplainer(projectId: string, explainer: ExplainerRecord): Promise<void> {
    const agents = await this.load(projectId)
    this.explainerRecords.set(projectId, [
      ...this.explainers(projectId).filter((other) => other.pairId !== explainer.pairId),
      explainer
    ])
    await this.save(projectId, agents)
  }

  /**
   * Forgets the team's explainer record only, for an explainer whose session
   * is gone or is not an explainer's. Any other record is left alone.
   */
  async forgetExplainer(projectId: string, pairId: string): Promise<void> {
    const agents = await this.load(projectId)
    this.explainerRecords.set(
      projectId,
      this.explainers(projectId).filter((explainer) => explainer.pairId !== pairId)
    )
    await this.save(projectId, agents)
  }

  /** An explainer restarted on another model or effort: a new session on the same conversation. */
  async replaceExplainer(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    { model, effort }: ModelAndEffort
  ): Promise<void> {
    const agents = await this.load(projectId)
    this.explainerRecords.set(
      projectId,
      this.explainers(projectId).map((explainer) =>
        explainer.sessionId === oldSessionId
          ? { ...explainer, sessionId, model, effort }
          : explainer
      )
    )
    this.dropStop(projectId, oldSessionId)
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
   * characters. Empty forgets it, for the name the chat gave itself (#144), or
   * "Chat N" if it has none. Returns the name kept.
   */
  async setChatName(projectId: string, sessionId: string, name: string): Promise<string | null> {
    const kept = chatName(name)
    await this.updateChat(projectId, sessionId, { name: kept })
    return kept
  }

  /**
   * The key of the file a chat, a role agent, a talk or an explainer names
   * itself in (#144, #532), or null for one started before, which has none.
   * Null until the project is loaded.
   */
  nameKey(projectId: string, sessionId: string): string | null {
    return this.named(projectId).find((record) => record.sessionId === sessionId)?.key ?? null
  }

  /** Keeps the key of the file a new chat names itself in (#144). */
  async setChatKey(projectId: string, sessionId: string, key: string): Promise<void> {
    if (!CHAT_KEY.test(key)) throw new Error(`Not a chat key: ${JSON.stringify(key)}`)
    await this.updateChat(projectId, sessionId, { key })
  }

  /**
   * The loaded chat, role agent, talk or explainer whose name file has this
   * key (#144, #532), if any.
   */
  withKey(key: string): { projectId: string; sessionId: string } | null {
    for (const projectId of this.loaded.keys()) {
      const record = this.named(projectId).find((candidate) => candidate.key === key)
      if (record) return { projectId, sessionId: record.sessionId }
    }
    return null
  }

  /**
   * The name a chat, a role agent, a talk or an explainer gave itself (#144,
   * #532), or null while it has none. Null until the project is loaded.
   */
  ownName(projectId: string, sessionId: string): string | null {
    return this.named(projectId).find((record) => record.sessionId === sessionId)?.ownName ?? null
  }

  /**
   * Keeps the name a chat, a role agent, a talk or an explainer gave itself
   * (#144, #532), on its record, by the rules for a name you give a chat: one
   * line, trimmed, at most 60 characters. An empty one is ignored and the
   * name it had stays. It is kept apart from the name you gave a chat, which
   * it never changes. Returns the name kept.
   */
  async setOwnName(projectId: string, sessionId: string, name: string): Promise<string | null> {
    const kept = chatName(name)
    const before = this.ownName(projectId, sessionId)
    if (kept === null || kept === before) return before
    const agents = await this.load(projectId)
    const named = <Kept extends { sessionId: string }>(records: Kept[]): Kept[] =>
      records.map((record) =>
        record.sessionId === sessionId ? { ...record, ownName: kept } : record
      )
    this.chats.set(projectId, named(this.chatRecords(projectId)))
    this.talkRecords.set(projectId, named(this.talks(projectId)))
    this.explainerRecords.set(projectId, named(this.explainers(projectId)))
    await this.save(projectId, named(agents))
    return kept
  }

  /**
   * A chat restarted on another model or effort: a new session on the same
   * conversation, with its names and the key of the file it names itself in.
   */
  async replaceChat(
    projectId: string,
    oldSessionId: string,
    sessionId: string,
    { model, effort }: ModelAndEffort
  ): Promise<void> {
    const agents = await this.load(projectId)
    const old = this.chat(projectId, oldSessionId)
    const others = this.chatRecords(projectId).filter(
      (chat) => chat.sessionId !== oldSessionId && chat.sessionId !== sessionId
    )
    this.chats.set(
      projectId,
      withChat(others, {
        sessionId,
        model,
        effort,
        name: old?.name ?? null,
        key: old?.key ?? null,
        ownName: old?.ownName ?? null
      })
    )
    this.dropStop(projectId, oldSessionId)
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
    this.dropStop(projectId, oldSessionId)
    await this.save(projectId, agents)
  }

  /** Forgets a session's stop time in memory. Whether it had one. */
  private dropStop(projectId: string, sessionId: string): boolean {
    const times = this.stopTimes(projectId)
    if (!times.has(sessionId)) return false
    const kept = new Map(times)
    kept.delete(sessionId)
    this.stops.set(projectId, kept)
    return true
  }

  private chatRecords(projectId: string): ChatRecord[] {
    return this.chats.get(projectId) ?? []
  }

  /**
   * Every record of a loaded project that can name itself (#532): its chats,
   * role agents, talks and explainers, each with its key and own name.
   */
  private named(
    projectId: string
  ): { sessionId: string; key?: string | null; ownName?: string | null }[] {
    return [
      ...this.chatRecords(projectId),
      ...this.list(projectId),
      ...this.talks(projectId),
      ...this.explainers(projectId)
    ]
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
      key: null,
      ownName: null,
      ...this.chat(projectId, sessionId),
      ...change
    }
    const others = this.chatRecords(projectId).filter((other) => other.sessionId !== sessionId)
    this.chats.set(projectId, withChat(others, chat))
    await this.save(projectId, agents)
  }

  /**
   * Writes a project's file. Writes go one at a time, and each writes what
   * the store holds when its turn comes, so the file never ends up with an
   * older state than the last change.
   */
  private save(projectId: string, agents: RoleAgentRecord[]): Promise<void> {
    this.loaded.set(projectId, agents)
    const write = (this.writes.get(projectId) ?? Promise.resolve())
      .catch(() => {})
      .then(() => this.write(projectId))
    this.writes.set(projectId, write)
    return write
  }

  private async write(projectId: string): Promise<void> {
    const agents = this.list(projectId)
    const chats = this.chatRecords(projectId)
    const talks = this.talks(projectId)
    const explainers = this.explainers(projectId)
    const stopped = [...this.stopTimes(projectId)].map(([sessionId, at]) => ({ sessionId, at }))
    await this.writer(projectId)({ version: 1, agents, chats, talks, explainers, stopped })
  }

  private writer(projectId: string): (value: unknown) => Promise<void> {
    let writer = this.writers.get(projectId)
    if (!writer) {
      writer = jsonFileWriter(this.file(projectId))
      this.writers.set(projectId, writer)
    }
    return writer
  }

  private file(projectId: string): string {
    return join(this.dir, `${safeId(projectId, 'project id')}.json`)
  }
}

/** The chats with this one added, unless there is nothing to keep about it. */
function withChat(others: ChatRecord[], chat: ChatRecord): ChatRecord[] {
  return chat.model === null &&
    chat.effort === null &&
    chat.name === null &&
    chat.key === null &&
    chat.ownName === null
    ? others
    : [...others, chat]
}
