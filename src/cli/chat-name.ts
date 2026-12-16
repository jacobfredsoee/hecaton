// hecaton-chat-name: a chat names itself from what it is about (#144,
// docs/wiki/chat-names.md). It writes the name to the chat's own name file,
// which the app reads, and exits. On a mistake it says what to fix, exits
// non-zero and writes nothing. It never creates folders.

import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { CHAT_NAME_USAGE, parseChatNameArgs } from './chat-name-args'
import { folderExists, parseOrExit } from './command'

function main(argv: string[]): number {
  const parsed = parseOrExit(argv, {
    name: 'hecaton-chat-name',
    usage: CHAT_NAME_USAGE,
    parse: parseChatNameArgs
  })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.file, { name: 'hecaton-chat-name', flag: '--file', what: "file's" })) {
    return 1
  }

  // Written whole and then renamed over the old one, so the app never reads
  // half a name. The file is readable by you only.
  const temporary = `${parsed.file}.${process.pid}.tmp`
  try {
    writeFileSync(temporary, `${JSON.stringify({ name: parsed.name })}\n`, { mode: 0o600 })
    renameSync(temporary, parsed.file)
  } catch (error) {
    rmSync(temporary, { force: true })
    process.stderr.write(`hecaton-chat-name: could not write ${parsed.file}: ${String(error)}\n`)
    return 1
  }
  process.stdout.write(`Named this chat: ${parsed.name}\n`)
  return 0
}

process.exitCode = main(process.argv.slice(2))
