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
/** A file's facts as written, by name, before each is read by its rule. */
type RawFacts = Map<string, RawValue>
type Failure = { error: string }

/**
 * The steps a project role can be a variant of the built-in role at (#533):
 * every step but `lead`, so a project role never leads an issue.
 */
export const PROJECT_ROLE_STEPS = [
  'before',
  'build',
  'review',
  'after'
] as const satisfies readonly Step[]
export type ProjectRoleStep = (typeof PROJECT_ROLE_STEPS)[number]

/**
 * A project role's file (#533): a role file in a repo of the project, a
 * variant of the built-in role at its step. It gives no `edits-files`,
 * `approval-counts` or `read-only-from-bar`: those come from that role.
 */
export interface ProjectRoleFile extends Pick<
  RoleFacts,
  'name' | 'title' | 'description' | 'skills' | 'model' | 'effort'
> {
  step: ProjectRoleStep
  /**
   * The text after the facts, which must be empty: a project role runs on the
   * brief of the built-in role at its step. The loader refuses a file with
   * any, naming that role.
   */
  brief: string
}

export type ParsedProjectRole = { ok: true; role: ProjectRoleFile } | { ok: false; error: string }

/** The facts a project role takes from the built-in role at its step (#533), so its file does not give them. */
const FROM_THE_BUILT_IN_ROLE: readonly FactKey[] = [
  'edits-files',
  'approval-counts',
  'read-only-from-bar'
]
const REQUIRED_OF_A_PROJECT_ROLE: readonly FactKey[] = ['name', 'title', 'description']

export function parseRoleFile(text: string, file: string): ParsedRole {
  const fail = (message: string): ParsedRole => ({ ok: false, error: `${file}: ${message}` })
  const block = readFactBlock(text)
  if ('error' in block) return fail(block.error)
  const raw = block.facts

  for (const key of REQUIRED) {
    if (!raw.has(key)) return fail(`The fact "${key}" is missing.`)
  }

  const named = namingFacts(raw)
  if ('error' in named) return fail(named.error)
  const editsFiles = flagFact(raw, 'edits-files')
  const approvalCounts = flagFact(raw, 'approval-counts')
  // An optional flag (#214): left out, it is false.
  const readOnlyFromBar = raw.has('read-only-from-bar')
    ? flagFact(raw, 'read-only-from-bar')
    : false
  for (const value of [editsFiles, approvalCounts, readOnlyFromBar]) {
    if (typeof value === 'object') return fail(value.error)
  }

  const step = stepFact(raw)
  if (typeof step === 'object') return fail(step.error)
  if (step === '') return fail('"step" needs a value. For a role with no step, leave the line out.')
  if (step !== undefined && !isStep(step)) {
    return fail(`"step" must be ${joinOr(STEPS)}, not "${step}".`)
  }

  const runs = runningFacts(raw)
  if ('error' in runs) return fail(runs.error)

  if (block.brief === '') return fail('The brief, below the facts, is empty.')

  return {
    ok: true,
    role: {
      ...named,
      step: step ?? null,
      editsFiles: editsFiles as boolean,
      readOnlyFromBar: readOnlyFromBar as boolean,
      approvalCounts: approvalCounts as boolean,
      ...runs,
      brief: block.brief,
      placeholders: placeholdersOf(block.brief)
    }
  }
}

/**
 * A project role's file (#533), by the format of every role file, with its
 * own rules: `name`, `title`, `description` and `step` are required, `step`
 * is not `lead`, and the facts it takes from the built-in role at its step
 * are not given. Whether the text after the facts is empty, and whether its
 * name is free, the loader checks.
 */
export function parseProjectRoleFile(text: string, file: string): ParsedProjectRole {
  const fail = (message: string): ParsedProjectRole => ({ ok: false, error: `${file}: ${message}` })
  const block = readFactBlock(text)
  if ('error' in block) return fail(block.error)
  const raw = block.facts

  const given = FROM_THE_BUILT_IN_ROLE.find((key) => raw.has(key))
  if (given) {
    return fail(
      `A project role takes "${given}" from the built-in role at its step. Remove the line.`
    )
  }
  for (const key of REQUIRED_OF_A_PROJECT_ROLE) {
    if (!raw.has(key)) return fail(`The fact "${key}" is missing.`)
  }
  const named = namingFacts(raw)
  if ('error' in named) return fail(named.error)

  const step = stepFact(raw)
  if (typeof step === 'object') return fail(step.error)
  if (step === undefined || step === '') {
    return fail(
      `A project role needs a "step": ${joinOr(PROJECT_ROLE_STEPS)}. It is a variant of the built-in role at that step.`
    )
  }
  if (step === 'lead') {
    return fail(
      `A project role cannot lead an issue: "step" must be ${joinOr(PROJECT_ROLE_STEPS)}.`
    )
  }
  if (!isProjectRoleStep(step)) {
    return fail(`"step" must be ${joinOr(PROJECT_ROLE_STEPS)}, not "${step}".`)
  }

  const runs = runningFacts(raw)
  if ('error' in runs) return fail(runs.error)

  return { ok: true, role: { ...named, step, ...runs, brief: block.brief } }
}

/**
 * The facts between the two lines of three dashes, as written, and the text
 * after them, trimmed: every rule of the format but the values of the facts.
 */
function readFactBlock(text: string): { facts: RawFacts; brief: string } | Failure {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') {
    return { error: 'A role file starts with a line of three dashes (---), then its facts.' }
  }
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---')
  if (end === -1) return { error: 'The facts must end with a line of three dashes (---).' }

  const raw: RawFacts = new Map()
  let listKey: string | null = null
  for (const [index, line] of lines.slice(1, end).entries()) {
    const lineNumber = index + 2
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const item = /^\s+-\s*(.*)$/.exec(line)
    if (item) {
      const list = listKey ? raw.get(listKey) : undefined
      if (!listKey || !Array.isArray(list)) {
        return { error: `Line ${lineNumber}: a list item must follow a fact such as "skills:".` }
      }
      list.push(unquote(item[1] ?? ''))
      continue
    }
    const fact = /^([A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*)$/.exec(line)
    if (!fact) return { error: `Line ${lineNumber}: write each fact as "name: value".` }
    const key = fact[1] ?? ''
    const value = (fact[2] ?? '').trim()
    if (!(ALL_FACTS as readonly string[]).includes(key) && !RETIRED_FACTS.includes(key)) {
      return { error: `Unknown fact "${key}". The facts are: ${ALL_FACTS.join(', ')}.` }
    }
    if (raw.has(key)) return { error: `The fact "${key}" is given twice.` }
    if (value === '') {
      raw.set(key, [])
      listKey = key
    } else if (value.startsWith('[')) {
      if (!value.endsWith(']'))
        return { error: `"${key}" opens a list with [ but does not close it with ].` }
      const inner = value.slice(1, -1).trim()
      raw.set(key, inner === '' ? [] : inner.split(',').map((part) => unquote(part.trim())))
      listKey = null
    } else {
      raw.set(key, unquote(value))
      listKey = null
    }
  }
  return {
    facts: raw,
    brief: lines
      .slice(end + 1)
      .join('\n')
      .trim()
  }
}

/** A role's name, title and description, each given, and a name by `ROLE_NAME`. */
function namingFacts(raw: RawFacts): Pick<RoleFacts, 'name' | 'title' | 'description'> | Failure {
  const name = textFact(raw, 'name')
  const title = textFact(raw, 'title')
  const description = textFact(raw, 'description')
  for (const value of [name, title, description]) {
    if (typeof value === 'object') return value
  }
  if (!ROLE_NAME.test(name as string)) {
    return {
      error: `"name" must be lower-case letters, digits and dashes, not "${name as string}".`
    }
  }
  return { name: name as string, title: title as string, description: description as string }
}

/** The skills a role uses and the model and effort it runs on, each optional. */
function runningFacts(raw: RawFacts): Pick<RoleFacts, 'skills' | 'model' | 'effort'> | Failure {
  const skillsValue = raw.get('skills') ?? []
  if (!Array.isArray(skillsValue)) {
    return { error: '"skills" must be a list, for example [] or [grill-me].' }
  }
  for (const skill of skillsValue) {
    if (!SKILL_NAME.test(skill)) return { error: `"${skill}" is not a skill name.` }
  }

  const modelValue = raw.get('model')
  if (Array.isArray(modelValue)) return { error: '"model" is one model, not a list.' }
  if (modelValue !== undefined && !MODEL_NAME.test(modelValue.trim())) {
    return {
      error: `"model" must be an alias such as opus or sonnet, or a full model name such as claude-opus-5-5, not "${modelValue}".`
    }
  }

  const effortValue = raw.get('effort')
  if (Array.isArray(effortValue)) return { error: '"effort" is one level, not a list.' }
  const effort = effortValue?.trim()
  if (effort !== undefined && !isEffort(effort)) {
    return { error: `"effort" must be ${joinOr(EFFORT_LEVELS)}, not "${effortValue}".` }
  }

  return {
    skills: [...new Set(skillsValue)],
    model: modelValue === undefined ? null : modelValue.trim(),
    effort: effort ?? null
  }
}

/**
 * The step as written, trimmed: undefined when the line is left out, and ''
 * for `step:` with nothing after it, which is read as an empty list.
 */
function stepFact(raw: RawFacts): string | undefined | Failure {
  const value = raw.get('step')
  if (Array.isArray(value) && value.length > 0) return { error: '"step" is one step, not a list.' }
  return Array.isArray(value) ? '' : value?.trim()
}

function textFact(raw: RawFacts, key: FactKey): string | Failure {
  const value = raw.get(key)
  if (typeof value !== 'string' || value.trim() === '') return { error: `"${key}" needs a value.` }
  return value.trim()
}

function flagFact(raw: RawFacts, key: FactKey): boolean | Failure {
  const value = textFact(raw, key)
  if (typeof value !== 'string') return value
  if (value !== 'true' && value !== 'false') {
    return { error: `"${key}" must be true or false, not "${value}".` }
  }
  return value === 'true'
}

function isProjectRoleStep(value: string): value is ProjectRoleStep {
  return (PROJECT_ROLE_STEPS as readonly string[]).includes(value)
}

function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value)
}

function unquote(value: string): string {
  const quoted = /^(["'])(.*)\1$/.exec(value)
  return quoted ? (quoted[2] ?? '') : value
}
