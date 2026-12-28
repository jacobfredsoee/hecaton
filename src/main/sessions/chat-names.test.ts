import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import {
  chatBrief,
  ChatNameWatcher,
  namingPart,
  parseChatNameFile,
  readChatNames
} from './chat-names'

const KEY_A = '0123456789abcdef0123456789abcdef'
const KEY_B = 'fedcba9876543210fedcba9876543210'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-chat-names-')
})
afterEach(() => dir.cleanup())

describe('chatBrief (#144)', () => {
  it('gives the command to run with the name, and when to run it', () => {
    const brief = chatBrief("node /app/out/cli/chat-name.cjs --file '/data/chat-names/k.json'")
    expect(brief).toContain(
      `node /app/out/cli/chat-name.cjs --file '/data/chat-names/k.json' "<name>"`
    )
    expect(brief).toContain('As soon as you know what this conversation is about')
    expect(brief).toContain('Run it again only when the conversation moves to a clearly different')
    expect(brief).toContain('Do not mention the name or the command unless you are asked')
    // App text has no em-dashes.
    expect(brief).not.toContain('—')
  })
})

describe('namingPart (#532)', () => {
  const COMMAND = "node /app/out/cli/chat-name.cjs --file '/data/chat-names/k.json'"

  it("is the chat's brief in substance, said of the work, not of a chat", () => {
    const part = namingPart(COMMAND)
    expect(part.startsWith('## Your name\n\n')).toBe(true)
    expect(part).toContain(`${COMMAND} "<name>"`)
    expect(part).toContain('As soon as you know what your work here is about')
    expect(part).toContain('Run it again only when your work moves to a clearly different subject.')
    expect(part).toContain('Do not mention the name or the command unless you are asked')
    expect(part).not.toContain('You are a chat')
    expect(part).not.toContain('issue')
    expect(part).not.toContain('—')
  })

  it("tells an agent of a team to name its own part, not the issue its team's heading shows", () => {
    const part = namingPart(COMMAND, { team: true })
    expect(part).toContain(`${COMMAND} "<name>"`)
    expect(part).toContain('As soon as you know what your own part of the work is about')
    expect(part).toContain(
      "Name your own part, not the issue: the team's heading shows the issue's title already."
    )
    expect(part).toContain('Do not mention the name or the command unless you are asked')
    expect(part).not.toContain('You are a chat')
    expect(part).not.toContain('—')
  })
})

describe('parseChatNameFile (#144)', () => {
  it('reads the name by the rules for a name from Rename', () => {
    expect(parseChatNameFile('{"name":"Queue release test"}\n')).toBe('Queue release test')
    expect(parseChatNameFile(JSON.stringify({ name: '  two\nlines  ' }))).toBe('two lines')
    expect(parseChatNameFile(JSON.stringify({ name: 'y'.repeat(61) }))).toBe('y'.repeat(60))
  })

  it('has no name for an empty one or a file that is not a name file', () => {
    expect(parseChatNameFile('{"name":"   "}')).toBeNull()
    expect(parseChatNameFile('{"name":3}')).toBeNull()
    expect(parseChatNameFile('null')).toBeNull()
    expect(parseChatNameFile('{ broken')).toBeNull()
  })
})

describe('readChatNames (#144)', () => {
  it('reads every name file by key, and leaves other files and empty names out', async () => {
    writeFileSync(join(dir.path, `${KEY_A}.json`), '{"name":"Name chats from context"}\n')
    writeFileSync(join(dir.path, `${KEY_B}.json`), '{"name":""}\n')
    writeFileSync(join(dir.path, `${KEY_A}.json.123.tmp`), '{"name":"half"}')
    writeFileSync(join(dir.path, 'notes.json'), '{"name":"not a chat"}')
    expect(await readChatNames(dir.path)).toEqual(new Map([[KEY_A, 'Name chats from context']]))
  })

  it('reads nothing from a folder that is not there', async () => {
    expect(await readChatNames(join(dir.path, 'missing'))).toEqual(new Map())
  })
})

describe('ChatNameWatcher (#144)', () => {
  it('makes its folder, readable by you only, and reads it at once', async () => {
    const folder = join(dir.path, 'chat-names')
    mkdirSync(dir.path, { recursive: true })
    const onNames = vi.fn()
    const watcher = new ChatNameWatcher({ dir: folder, onNames, pollMs: 60_000 })
    await watcher.start()
    try {
      expect(existsSync(folder)).toBe(true)
      expectMode(folder, 0o700)
      expect(onNames).toHaveBeenCalledWith(new Map())
    } finally {
      watcher.stop()
    }
  })

  it('reads a name as soon as a chat writes it', async () => {
    const seen: Map<string, string>[] = []
    const watcher = new ChatNameWatcher({
      dir: dir.path,
      onNames: (names) => void seen.push(new Map(names)),
      pollMs: 50
    })
    await watcher.start()
    try {
      writeFileSync(join(dir.path, `${KEY_A}.json`), '{"name":"Queue release test"}\n')
      await vi.waitFor(() => expect(seen.at(-1)).toEqual(new Map([[KEY_A, 'Queue release test']])))
    } finally {
      watcher.stop()
    }
  })

  it('reads nothing after it is stopped', async () => {
    const onNames = vi.fn()
    const watcher = new ChatNameWatcher({ dir: dir.path, onNames, pollMs: 60_000 })
    await watcher.start()
    watcher.stop()
    onNames.mockClear()
    writeFileSync(join(dir.path, `${KEY_A}.json`), '{"name":"Too late"}\n')
    await watcher.read()
    expect(onNames).not.toHaveBeenCalled()
  })
})
