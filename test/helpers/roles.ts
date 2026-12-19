// Role files, read for the tests.

import { parseRoleFile, type RoleFile } from '../../src/main/roles/format'

/**
 * A role file's text, parsed: the role files the tests write or the app ships
 * are always valid, so a file that does not parse throws the parser's reason.
 */
export function roleFile(text: string, file: string): RoleFile {
  const parsed = parseRoleFile(text, file)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.role
}
