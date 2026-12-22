// Every session the app starts names itself from what it is about (#144,
// #532, docs/wiki/chat-names.md): a chat, an agent from the agent bar, a
// talk, an explainer and every agent of a team. Its brief gives it the
// chat-name command, which writes the name to the session's own name file,
// `<key>.json`, in one folder. The watcher here reads that folder and hands
// the names, by key, to the stores that keep each session's record: a team's
// agents in the team's record, every other session in `agents/<project>.json`.
// A name you give a chat with Rename always wins.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chatName } from '../../shared/agents'
import { ensurePrivateDir } from '../platform/files'
import { watchFolder } from '../platform/watch'

/** A session's naming key: 32 hex characters. Its name file is `<key>.json`. */
export const CHAT_KEY = /^[0-9a-f]{32}$/

/** What every naming brief says after the command, whoever runs it. */
const ONLY_THE_NAME = 'It only sets the name the app shows.'
const NOT_MENTIONED = 'Do not mention the name or the command unless you are asked about them.'

/**
 * A new chat's brief, given with `--append-system-prompt-file`, so it is not
 * part of the conversation (see docs/wiki/claude-code-models-and-effort.md).
 * `command` is the chat-name command line for this chat, without the name.
 */
export function chatBrief(command: string): string {
  return [
    'You are a chat in Hecaton, an app that lists each chat by name. Until this one has a name it is listed as "Chat N".',
    '',
    'As soon as you know what this conversation is about, usually from the first request, give it a name of a few words, such as "Queue release test", by running this command with the name in quotes at the end:',
    '',
    `${command} "<name>"`,
    '',
    `${ONLY_THE_NAME} Run it again only when the conversation moves to a clearly different subject. ${NOT_MENTIONED}`
  ].join('\n')
}

/**
 * The naming part of the brief of every session the app starts but a chat
 * (#532): an agent from the agent bar, a talk, an explainer and an agent of a
 * team. The app adds it after the rest of the brief, so a role of yours gets
 * it with no change to its file. It is the chat's brief in substance, said
 * of the work and not of a chat. An agent of a team (`team`) names its own
 * part of the work, not the issue, which its team's heading shows already.
 * `command` is the chat-name command line for this session, without the name.
 */
export function namingPart(command: string, { team = false }: { team?: boolean } = {}): string {
  const what = team
    ? 'Hecaton lists you under your team\'s issue by a name of your own. As soon as you know what your own part of the work is about, name it in a few words, such as "Retry backoff tests", by running this command with the name in quotes at the end:'
    : 'Hecaton lists you by a name of your own. As soon as you know what your work here is about, usually from the first request, name it in a few words, such as "Queue release test", by running this command with the name in quotes at the end:'
  const notTheIssue = team
    ? ["Name your own part, not the issue: the team's heading shows the issue's title already."]
    : []
  return [
    '## Your name',
    '',
    what,
    '',
    `${command} "<name>"`,
    '',
    [
      ...notTheIssue,
      ONLY_THE_NAME,
      'Run it again only when your work moves to a clearly different subject.',
      NOT_MENTIONED
    ].join(' ')
  ].join('\n')
}

/**
 * The name in a chat's name file, as the app keeps it: one line, trimmed, at
 * most 60 characters. Null for a file that holds no name, or an empty one,
 * which is ignored.
 */
export function parseChatNameFile(text: string): string | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const name = (value as { name?: unknown } | null)?.name
  return typeof name === 'string' ? chatName(name) : null
}

/** Reads every session's name file in the folder: the name by key. Other files are left alone. */
export async function readChatNames(dir: string): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  const files = await readdir(dir).catch(() => [] as string[])
  for (const file of files.sort()) {
    const key = file.endsWith('.json') ? file.slice(0, -'.json'.length) : ''
    if (!CHAT_KEY.test(key)) continue
    const text = await readFile(join(dir, file), 'utf8').catch(() => null)
    const name = text === null ? null : parseChatNameFile(text)
    if (name !== null) names.set(key, name)
  }
  return names
}

export interface ChatNameWatcherOptions {
  /** The folder of name files. Created, readable by you only, when the watcher starts. */
  dir: string
  /** Every session's name as last read, by key. Called after each read. */
  onNames(names: ReadonlyMap<string, string>): void | Promise<void>
  /** How often to read again when the file system gives no notice. */
  pollMs?: number
}

/**
 * Reads the folder of name files when it changes, and every so often in case
 * the file system gives no notice. Reads never overlap.
 */
export class ChatNameWatcher {
  private stopWatching: (() => void) | undefined
  private reading: Promise<void> | null = null
  private again = false
  private stopped = false

  constructor(private readonly options: ChatNameWatcherOptions) {}

  async start(): Promise<void> {
    await ensurePrivateDir(this.options.dir)
    // A new name shows at once; the poll is the fallback.
    this.stopWatching = watchFolder(this.options.dir, () => void this.read(), {
      debounceMs: 100,
      pollMs: this.options.pollMs ?? 10_000
    })
    await this.read()
  }

  stop(): void {
    this.stopped = true
    this.stopWatching?.()
  }

  /** Reads the names now, or once more after the read that runs. */
  read(): Promise<void> {
    if (this.stopped) return Promise.resolve()
    if (this.reading) {
      this.again = true
      return this.reading
    }
    this.reading = (async () => {
      try {
        do {
          this.again = false
          const names = await readChatNames(this.options.dir)
          if (!this.stopped) await this.options.onNames(names)
        } while (this.again && !this.stopped)
      } catch {
        // The next change or poll reads again.
      } finally {
        this.reading = null
      }
    })()
    return this.reading
  }
}
