// hecaton-chat-name: a chat names itself from what it is about (#144, design
// section 12). It writes the name to the chat's own name file, which the app
// reads, and exits. On a mistake it says what to fix, exits non-zero and
// writes nothing. It never creates folders.

import { renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { CHAT_NAME_USAGE, parseChatNameArgs } from './chat-name-args'

function main(argv: string[]): number {
  if (argv.length === 0 || argv.includes('--help')) {
    process.stdout.write(`${CHAT_NAME_USAGE}\n`)
    return argv.length === 0 ? 2 : 0
  }
  const parsed = parseChatNameArgs(argv)
  if ('error' in parsed) {
    process.stderr.write(`hecaton-chat-name: ${parsed.error}\n\n${CHAT_NAME_USAGE}\n`)
    return 2
  }

  const folder = dirname(parsed.file)
  try {
    if (!statSync(folder).isDirectory()) throw new Error('not a folder')
  } catch {
    process.stderr.write(
      `hecaton-chat-name: the file's folder does not exist: ${folder}\nCheck --file against your brief.\n`
    )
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
