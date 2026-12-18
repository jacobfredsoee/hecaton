// The role file format (docs/wiki/role-files.md). A role is one Markdown file
// with a block of facts at the top and the brief below. Pure, so every rule is
// unit tested. An error names the file and says what to fix.

import { EFFORT_LEVELS, isEffort, type Effort } from '../../shared/effort'
import { MODEL_NAME } from '../../shared/models'
import { joinOr } from '../../shared/pairs'

/**
 * The steps of an issue's path a role can work at (decision 26): `lead` for
 * the role that leads the team, then `before`, `build`, `review` and `after`
 * in the order they run.
 */
export const STEPS = ['lead', 'before', 'build', 'review', 'after'] as const
export type Step = (typeof STEPS)[number]

export interface RoleFacts {
  name: string
  title: string
  description: string
  /** The step of an issue's path the role works at. Null for none: you start it by hand. */
  step: Step | null
  editsFiles: boolean
  /**
   * Whether the role is read-only when started from the agent bar, whatever
   * `editsFiles` says (#214). On an issue, `editsFiles` holds. Left out: false.
   */
  readOnlyFromBar: boolean
  approvalCounts: boolean
  skills: string[]
  /** The model it runs on: an alias or a full name. Null for your Claude Code default (#39). */
  model: string | null
  /** The effort it runs at. Null for your Claude Code default (#103). */
  effort: Effort | null
}

export interface RoleFile extends RoleFacts {
  /** The brief, with its placeholders still in it. */
  brief: string
  /** The placeholders the brief uses, such as `issue` for `{{issue}}`. */
  placeholders: string[]
}

export type ParsedRole = { ok: true; role: RoleFile } | { ok: false; error: string }

/** Lower-case letters, digits and single dashes. */
export const ROLE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
/**
 * A Claude Code skill name: a letter or digit, then letters, digits, `:`, `_`,
 * `.` and `-`. No backtick, space or line break, so a name in a brief's skills
 * paragraph cannot break out of it. A role file's skills and a project's more
 * skills for a role (#196) follow it.
 */
export const SKILL_NAME = /^[A-Za-z0-9][A-Za-z0-9:_.-]*$/
/** `{{name}}`, where name starts with a letter. */
export const PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9]*)\}\}/g

/** The placeholders a brief uses, each once, in the order they first appear. */
export function placeholdersOf(brief: string): string[] {
  return [...new Set([...brief.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ''))]
}

type FactKey =
  | 'name'
  | 'title'
  | 'description'
  | 'step'
  | 'edits-files'
  | 'read-only-from-bar'
  | 'approval-counts'
  | 'skills'
  | 'model'
  | 'effort'

const REQUIRED: readonly FactKey[] = [
  'name',
  'title',
  'description',
  'edits-files',
  'approval-counts'
]
const ALL_FACTS: readonly FactKey[] = [
  'name',
  'title',
  'description',
  'step',
  'edits-files',
  'read-only-from-bar',
  'approval-counts',
  'skills',
  'model',
  'effort'
]
/**
 * Facts that `step` took the place of (#194). A file that still has them is
 * read as if they were not there, whatever they say.
 */
const RETIRED_FACTS: readonly string[] = ['belongs-to', 'started-by']

type RawValue = string | string[]

export function parseRoleFile(text: string, file: string): ParsedRole {
  const fail = (message: string): ParsedRole => ({ ok: false, error: `${file}: ${message}` })
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') {
    return fail('A role file starts with a line of three dashes (---), then its facts.')
  }
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---')
  if (end === -1) return fail('The facts must end with a line of three dashes (---).')

  const raw = new Map<string, RawValue>()
  let listKey: string | null = null
  for (const [index, line] of lines.slice(1, end).entries()) {
    const lineNumber = index + 2
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const item = /^\s+-\s*(.*)$/.exec(line)
    if (item) {
      const list = listKey ? raw.get(listKey) : undefined
      if (!listKey || !Array.isArray(list)) {
        return fail(`Line ${lineNumber}: a list item must follow a fact such as "skills:".`)
      }
      list.push(unquote(item[1] ?? ''))
      continue
    }
    const fact = /^([A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*)$/.exec(line)
    if (!fact) return fail(`Line ${lineNumber}: write each fact as "name: value".`)
    const key = fact[1] ?? ''
    const value = (fact[2] ?? '').trim()
    if (!(ALL_FACTS as readonly string[]).includes(key) && !RETIRED_FACTS.includes(key)) {
      return fail(`Unknown fact "${key}". The facts are: ${ALL_FACTS.join(', ')}.`)
    }
    if (raw.has(key)) return fail(`The fact "${key}" is given twice.`)
    if (value === '') {
      raw.set(key, [])
      listKey = key
    } else if (value.startsWith('[')) {
      if (!value.endsWith(']'))
        return fail(`"${key}" opens a list with [ but does not close it with ].`)
      const inner = value.slice(1, -1).trim()
      raw.set(key, inner === '' ? [] : inner.split(',').map((part) => unquote(part.trim())))
      listKey = null
    } else {
      raw.set(key, unquote(value))
      listKey = null
    }
  }

  for (const key of REQUIRED) {
    if (!raw.has(key)) return fail(`The fact "${key}" is missing.`)
  }

  const text_ = (key: FactKey): string | { error: string } => {
    const value = raw.get(key)
    if (typeof value !== 'string' || value.trim() === '')
      return { error: `"${key}" needs a value.` }
    return value.trim()
  }
  const choice = <T extends string>(key: FactKey, allowed: readonly T[]): T | { error: string } => {
    const value = text_(key)
    if (typeof value !== 'string') return value
    if (!(allowed as readonly string[]).includes(value)) {
      return { error: `"${key}" must be ${allowed.join(' or ')}, not "${value}".` }
    }
    return value as T
  }
  const flag = (key: FactKey): boolean | { error: string } => {
    const value = choice(key, ['true', 'false'] as const)
    return typeof value === 'string' ? value === 'true' : value
  }

  const name = text_('name')
  const title = text_('title')
  const description = text_('description')
  const editsFiles = flag('edits-files')
  const approvalCounts = flag('approval-counts')
  // An optional flag (#214): left out, it is false.
  const readOnlyFromBar = raw.has('read-only-from-bar') ? flag('read-only-from-bar') : false
  for (const value of [name, title, description, editsFiles, approvalCounts, readOnlyFromBar]) {
    if (typeof value === 'object') return fail(value.error)
  }
  if (!ROLE_NAME.test(name as string)) {
    return fail(`"name" must be lower-case letters, digits and dashes, not "${name as string}".`)
  }

  const stepValue = raw.get('step')
  if (Array.isArray(stepValue) && stepValue.length > 0) {
    return fail('"step" is one step, not a list.')
  }
  // `step:` with nothing after it is read as an empty list.
  const step = Array.isArray(stepValue) ? '' : stepValue?.trim()
  if (step === '') return fail('"step" needs a value. For a role with no step, leave the line out.')
  if (step !== undefined && !isStep(step)) {
    return fail(`"step" must be ${joinOr(STEPS)}, not "${stepValue}".`)
  }

  const skillsValue = raw.get('skills') ?? []
  if (!Array.isArray(skillsValue)) {
    return fail('"skills" must be a list, for example [] or [grill-me].')
  }
  for (const skill of skillsValue) {
    if (!SKILL_NAME.test(skill)) return fail(`"${skill}" is not a skill name.`)
  }

  const modelValue = raw.get('model')
  if (Array.isArray(modelValue)) return fail('"model" is one model, not a list.')
  if (modelValue !== undefined && !MODEL_NAME.test(modelValue.trim())) {
    return fail(
      `"model" must be an alias such as opus or sonnet, or a full model name such as claude-opus-5-5, not "${modelValue}".`
    )
  }

  const effortValue = raw.get('effort')
  if (Array.isArray(effortValue)) return fail('"effort" is one level, not a list.')
  const effort = effortValue?.trim()
  if (effort !== undefined && !isEffort(effort)) {
    return fail(`"effort" must be ${joinOr(EFFORT_LEVELS)}, not "${effortValue}".`)
  }

  const brief = lines
    .slice(end + 1)
    .join('\n')
    .trim()
  if (brief === '') return fail('The brief, below the facts, is empty.')
  const placeholders = placeholdersOf(brief)

  return {
    ok: true,
    role: {
      name: name as string,
      title: title as string,
      description: description as string,
      step: step ?? null,
      editsFiles: editsFiles as boolean,
      readOnlyFromBar: readOnlyFromBar as boolean,
      approvalCounts: approvalCounts as boolean,
      skills: [...new Set(skillsValue)],
      model: modelValue === undefined ? null : modelValue.trim(),
      effort: effort ?? null,
      brief,
      placeholders
    }
  }
}

function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value)
}

function unquote(value: string): string {
  const quoted = /^(["'])(.*)\1$/.exec(value)
  return quoted ? (quoted[2] ?? '') : value
}
