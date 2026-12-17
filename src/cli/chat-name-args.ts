// Parsing and checking the chat name command's arguments (#144). Pure, so
// every rule is unit tested. Messages say what to fix, because an agent
// reads them.

import { isAbsolute, basename } from 'node:path'
import { chatName } from '../shared/agents'
import { readFlags } from './command'

export interface ParsedChatName {
  /** The chat's own name file, `<folder>/<key>.json`, as its brief gives it. */
  file: string
  /** The name as the app keeps it: one line, trimmed, at most 60 characters. */
  name: string
}

export const CHAT_NAME_USAGE = `Usage: hecaton-chat-name --file <path> "<a name of a few words>"
Names this chat in Hecaton. Copy --file exactly from your brief.`

/** A chat's name file: its key, 32 hex characters, and `.json`. */
export const CHAT_NAME_FILE = /^[0-9a-f]{32}\.json$/

/** Checks the arguments. Returns the file and the name, or a message that says what to fix. */
export function parseChatNameArgs(argv: readonly string[]): ParsedChatName | { error: string } {
  const read = readFlags(argv, ['file'])
  if ('error' in read) return read
  const file = read.values.get('file')
  const words = read.positionals

  if (!file) return { error: '--file is required. Copy it exactly from your brief.' }
  if (!isAbsolute(file) || !CHAT_NAME_FILE.test(basename(file))) {
    return { error: `--file must be the file your brief names, not "${file}".` }
  }
  if (words.length === 0) return { error: 'Give the name last, in quotes.' }
  if (words.length > 1) {
    return {
      error: `Give the name as one argument, in quotes, not ${words.map((word) => JSON.stringify(word)).join(' ')}.`
    }
  }
  const name = chatName(words[0] ?? '')
  if (name === null) {
    return { error: 'The name is empty. Give a few words that say what this chat is about.' }
  }
  return { file, name }
}
