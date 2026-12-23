// The skills that ship with the app, read for the tests that check them.

import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SKILLS = resolve(__dirname, '..', '..', 'resources', 'skills')

/**
 * A shipped skill's facts and body, read from its SKILL.md. `flat` is the body
 * on one line, since line breaks do not count: the rules are wrapped to fit the
 * file.
 */
export function shippedSkill(name: string): {
  text: string
  facts: string
  body: string
  flat: string
} {
  const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')
  const [, facts = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? []
  return { text, facts, body, flat: body.replace(/\s+/g, ' ') }
}

// What a shipped skill may not hold of the app: a placeholder, since a skill is
// not filled in, and the app's commands and markers. One list, decided by the
// app's protocol. A new command of the app is added here and reaches every skill.
const APP_PROTOCOL = [
  '{{',
  '}}',
  'report.cjs',
  'request.cjs',
  'status.cjs',
  '--token',
  '--agent',
  'needs-you',
  'skip-step',
  'start-step',
  '<!--'
]

/** The placeholders, commands and markers of the app found in a skill's text: none when it is clean. */
export function appProtocolIn(text: string): string[] {
  return APP_PROTOCOL.filter((word) => text.includes(word))
}
