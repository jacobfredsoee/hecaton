// Chats name themselves from what they are about (#144, docs/wiki/chats-and-talks.md).
// A new chat starts with a short brief that gives it the chat-name command,
// which writes the name to the chat's own name file, `<key>.json`, in one
// folder. The watcher here reads that folder and hands the names, by key, to
// the agent service, which keeps them in `agents/<project>.json` next to the
// name you give a chat. A name from Rename always wins.

import { watch, type FSWatcher } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chatName } from '../../shared/agents'
import { ensurePrivateDir } from '../platform/files'

/** A chat's key: 32 hex characters. Its name file is `<key>.json`. */
export const CHAT_KEY = /^[0-9a-f]{32}$/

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
    'It only sets the name the app shows. Run it again only when the conversation moves to a clearly different subject. Do not mention the name or the command unless you are asked about them.'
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

/** Reads every chat's name file in the folder: the name by key. Other files are left alone. */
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
  /** Every chat's name as last read, by key. Called after each read. */
  onNames(names: ReadonlyMap<string, string>): void | Promise<void>
  /** How often to read again when the file system gives no notice. */
  pollMs?: number
}

/**
 * Reads the folder of name files when it changes, and every so often in case
 * the file system gives no notice. Reads never overlap.
 */
export class ChatNameWatcher {
  private watcher: FSWatcher | undefined
  private timer: ReturnType<typeof setInterval> | undefined
  private pending: ReturnType<typeof setTimeout> | undefined
  private reading: Promise<void> | null = null
  private again = false
  private stopped = false

  constructor(private readonly options: ChatNameWatcherOptions) {}

  async start(): Promise<void> {
    await ensurePrivateDir(this.options.dir)
    this.timer = setInterval(() => void this.read(), this.options.pollMs ?? 10_000)
    try {
      // A new name shows at once; the poll above is the fallback.
      this.watcher = watch(this.options.dir, () => {
        clearTimeout(this.pending)
        this.pending = setTimeout(() => void this.read(), 100)
      })
      this.watcher.on('error', () => {})
    } catch {
      // Polling alone will do.
    }
    await this.read()
  }

  stop(): void {
    this.stopped = true
    clearInterval(this.timer)
    clearTimeout(this.pending)
    this.watcher?.close()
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
