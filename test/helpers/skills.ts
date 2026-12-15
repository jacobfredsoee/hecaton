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
