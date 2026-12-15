// Filling in a role's brief for one session. Values are inserted as data: the
// brief is read once, so a value can never add a placeholder, and every value
// is one line, so text from GitHub cannot start a heading, a list or a code
// block of its own.

import { PLACEHOLDER, type RoleFile } from './format'
import type { WikiIndex } from './wiki'

export class MissingValuesError extends Error {
  constructor(
    readonly role: string,
    readonly missing: string[]
  ) {
    super(
      `The brief for ${role} needs a value for ${missing.map((name) => `{{${name}}}`).join(', ')}.`
    )
    this.name = 'MissingValuesError'
  }
}

/**
 * Fills the brief's placeholders. A missing value is an error, never an empty
 * gap. Takes a role file, or a brief the app builds the same way (#201).
 * `skills` is what the role uses in this project, from `chooseSkills`
 * (#196): the role's own, then the project's more skills. With any, the brief
 * ends with the skills paragraph. `wiki` is the wiki indexes found in the
 * project's repos (#214): with any, the Wiki paragraph comes before it.
 */
export function renderBrief(
  role: Pick<RoleFile, 'name' | 'brief' | 'placeholders'>,
  values: Readonly<Record<string, string>>,
  skills: readonly string[],
  wiki: readonly WikiIndex[] = []
): string {
  const missing = role.placeholders.filter((name) => !Object.hasOwn(values, name))
  if (missing.length > 0) throw new MissingValuesError(role.name, missing)

  const filled = role.brief.replace(PLACEHOLDER, (_match, name: string, offset: number) => {
    const value = asData(values[name] ?? '')
    const lineStart = role.brief.lastIndexOf('\n', offset - 1) + 1
    const atLineStart = role.brief.slice(lineStart, offset).trim() === ''
    // At the start of a line, a value could still be read as Markdown block syntax.
    return atLineStart && /^([#>*+=|~`-]|\d+[.)])/.test(value) ? `\\${value}` : value
  })

  const paragraphs = [wikiParagraph(wiki), skills.length > 0 ? skillsParagraph(skills) : null]
  return [filled, ...paragraphs.filter((paragraph) => paragraph !== null)].join('\n\n')
}

/** The standard paragraph for a role that uses skills. */
export function skillsParagraph(skills: readonly string[]): string {
  return [
    '## Skills',
    '',
    `This role uses these Claude Code skills: ${skills.map((skill) => `\`${skill}\``).join(', ')}.`,
    'Load each of them with the Skill tool before you start, and follow them where they apply.'
  ].join('\n')
}

/**
 * The Wiki paragraph (#214): read the index first, then the indexes found,
 * each by its full path with its repo's name. Null when none was found: the
 * brief then says nothing about a wiki. The paths come from the project's
 * registry and its settings, each as one line of plain text.
 */
export function wikiParagraph(indexes: readonly WikiIndex[]): string | null {
  if (indexes.length === 0) return null
  return [
    '## Wiki',
    '',
    'This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.',
    '',
    ...indexes.map((index) => `- ${asData(index.repo)}: \`${asData(index.path)}\``)
  ].join('\n')
}

// One line, with no control characters.
function asData(value: string): string {
  return (
    value
      .replace(/[\r\n\u2028\u2029]+/g, ' ')
      // eslint-disable-next-line no-control-regex -- removing control characters is the point
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .trim()
  )
}
