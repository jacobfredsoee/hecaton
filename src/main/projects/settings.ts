// Checking a project's settings before they are saved. Pure apart from the
// file check, which is passed in. Messages are shown next to their field.

import { statSync } from 'node:fs'
import { effortProblem, type Effort } from '../../shared/effort'
import { MODEL_NAME } from '../../shared/models'
import {
  ALL_GATES_ON,
  type GateSwitches,
  type MergeMethod,
  type ProjectSettings,
  type SettingsField
} from '../../shared/projects'
import { ROLE_NAME, SKILL_NAME } from '../roles/format'
import { checkWikiFolder } from '../roles/wiki'

/** What is known about the token file, without reading it. */
export type FileCheck =
  | { exists: false }
  | {
      exists: true
      isFile: boolean
      /** Readable by the group or by others. */ sharedRead: boolean
    }

export type SettingsCheck =
  | { ok: true; settings: ProjectSettings; warnings: Partial<Record<SettingsField, string>> }
  | {
      ok: false
      errors: Partial<Record<SettingsField, string>>
      warnings: Partial<Record<SettingsField, string>>
      /** The role an error is about, by field, when it belongs in that role's row (#196). */
      errorRoles?: Partial<Record<SettingsField, string>>
    }

/**
 * Settings as the window sends them: an effort is any text until it is
 * checked. A project saved before #195 has no role switches, which is all
 * defaults, one saved before #196 has no more skills, one saved before #197
 * no gate switches, which is every gate on, and one saved before #214 no
 * wiki folder, which is the default.
 */
export type SettingsInput = Omit<
  ProjectSettings,
  'roleEfforts' | 'rolesOn' | 'roleSkills' | 'gates' | 'wikiFolder'
> & {
  roleEfforts?: Readonly<Record<string, string>>
  rolesOn?: Readonly<Record<string, boolean>>
  roleSkills?: Readonly<Record<string, readonly string[]>>
  gates?: Readonly<Partial<GateSwitches>>
  wikiFolder?: string
}

const MERGE_METHODS: readonly MergeMethod[] = ['squash', 'merge', 'rebase']
// A GitHub login, or a GitHub App's bot account (`name[bot]`).
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}(?:\[bot\])?$/
const MAX_LABELS = 50
const MAX_LABEL_LENGTH = 50
const MAX_MORE_SKILLS = 20

/**
 * Checks settings as the window sent them. `lockedRoles` holds the roles whose
 * switch cannot be changed, each with the reason (#195): switching one of them
 * off is refused. `ownSkills` holds the skills each role's file names (#196):
 * a more skill the role names itself is dropped.
 */
export function checkSettings(
  input: SettingsInput,
  checkFile: (path: string) => FileCheck,
  lockedRoles: ReadonlyMap<string, string> = new Map(),
  ownSkills: ReadonlyMap<string, readonly string[]> = new Map()
): SettingsCheck {
  const errors: Partial<Record<SettingsField, string>> = {}
  const warnings: Partial<Record<SettingsField, string>> = {}
  const errorRoles: Partial<Record<SettingsField, string>> = {}

  if (!Number.isInteger(input.pairsAtOnce) || input.pairsAtOnce < 1 || input.pairsAtOnce > 8) {
    errors.pairsAtOnce = 'Teams at once must be a whole number from 1 to 8.'
  }
  if (!Number.isInteger(input.maxRounds) || input.maxRounds < 1 || input.maxRounds > 10) {
    errors.maxRounds = 'Maximum review rounds must be a whole number from 1 to 10.'
  }
  if (!MERGE_METHODS.includes(input.mergeMethod)) {
    errors.mergeMethod = 'Choose squash, merge or rebase.'
  }

  const account = input.reviewAccount?.trim() || undefined
  const tokenFile = input.reviewTokenFile?.trim() || undefined
  if (account && !LOGIN.test(account)) {
    errors.reviewAccount = 'Enter a GitHub login, for example hansi-bot.'
  }
  if (account && !tokenFile) errors.reviewTokenFile = 'A review account needs a token file.'
  if (tokenFile && !account) errors.reviewAccount = 'A token file needs a review account.'
  if (tokenFile && !errors.reviewTokenFile) {
    if (!tokenFile.startsWith('/')) {
      errors.reviewTokenFile = 'Enter the full path of the token file, starting with /.'
    } else {
      const file = checkFile(tokenFile)
      if (!file.exists) errors.reviewTokenFile = 'There is no file at this path.'
      else if (!file.isFile) errors.reviewTokenFile = 'This path is not a file.'
      else if (file.sharedRead) {
        warnings.reviewTokenFile =
          'Other users on this computer can read this file. Run chmod 600 on it.'
      }
    }
  }

  const labels: string[] = []
  for (const raw of input.hiddenLabels) {
    const label = raw.trim()
    if (label === '') continue
    if (label.length > MAX_LABEL_LENGTH) {
      errors.hiddenLabels = `A label can be at most ${MAX_LABEL_LENGTH} characters: ${label.slice(0, 20)}...`
      break
    }
    if (!labels.includes(label)) labels.push(label)
  }
  if (labels.length > MAX_LABELS) errors.hiddenLabels = `At most ${MAX_LABELS} hidden labels.`

  // A role left at Default is left out.
  const roleModels: Record<string, string> = {}
  for (const [role, raw] of Object.entries(input.roleModels ?? {})) {
    const model = raw.trim()
    if (model === '') continue
    if (!ROLE_NAME.test(role)) {
      errors.roleModels = `"${role}" is not a role name.`
    } else if (!MODEL_NAME.test(model)) {
      errors.roleModels = `"${model}" is not a model. Use an alias such as opus, or a full model name such as claude-opus-5-5.`
    } else {
      roleModels[role] = model
    }
  }

  // Only the five levels; a role left at Default is left out (#103).
  const roleEfforts: Record<string, Effort> = {}
  for (const [role, raw] of Object.entries(input.roleEfforts ?? {})) {
    const effort = raw.trim()
    if (effort === '') continue
    const problem = effortProblem(effort)
    if (!ROLE_NAME.test(role)) {
      errors.roleEfforts = `"${role}" is not a role name.`
    } else if (problem) {
      errors.roleEfforts = problem
    } else {
      roleEfforts[role] = effort as Effort
    }
  }

  // On or off per role (#195). A role left out has its default.
  const rolesOn: Record<string, boolean> = {}
  for (const [role, on] of Object.entries(input.rolesOn ?? {})) {
    const lock = lockedRoles.get(role)
    if (!ROLE_NAME.test(role)) {
      errors.rolesOn = `"${role}" is not a role name.`
    } else if (lock !== undefined && !on) {
      errors.rolesOn = `${role}: ${lock}`
    } else {
      rolesOn[role] = on
    }
  }

  // More skills per role (#196): trimmed, each once, and none the role names
  // itself. Whether a skill of that name exists is not checked, as for a role
  // file. A role with none is left out.
  const roleSkills: Record<string, string[]> = {}
  for (const [role, raw] of Object.entries(input.roleSkills ?? {})) {
    if (!ROLE_NAME.test(role)) {
      errors.roleSkills ??= `"${role}" is not a role name.`
      continue
    }
    const checked = checkMoreSkills(raw, ownSkills.get(role) ?? [])
    if (typeof checked === 'string') {
      if (errors.roleSkills === undefined) {
        errors.roleSkills = checked
        errorRoles.roleSkills = role
      }
    } else if (checked.length > 0) {
      roleSkills[role] = checked
    }
  }

  // A folder inside each repo (#214). Empty is the default.
  const wiki = checkWikiFolder(input.wikiFolder ?? '')
  if ('error' in wiki) errors.wikiFolder = wiki.error

  if (Object.keys(errors).length > 0) {
    return Object.keys(errorRoles).length > 0
      ? { ok: false, errors, warnings, errorRoles }
      : { ok: false, errors, warnings }
  }
  return {
    ok: true,
    warnings,
    settings: {
      pairsAtOnce: input.pairsAtOnce,
      autoMerge: input.autoMerge,
      mergeMethod: input.mergeMethod,
      firstPairUsesMainCheckout: input.firstPairUsesMainCheckout,
      ...(account && tokenFile ? { reviewAccount: account, reviewTokenFile: tokenFile } : {}),
      hiddenLabels: labels,
      maxRounds: input.maxRounds,
      roleModels,
      roleEfforts,
      rolesOn,
      roleSkills,
      gates: gateSwitches(input.gates),
      wikiFolder: 'folder' in wiki ? wiki.folder : ''
    }
  }
}

/**
 * One role's more skills, as they are saved, or what is wrong with them. An
 * empty name, a second copy and a name the role names itself are dropped.
 */
function checkMoreSkills(raw: readonly string[], own: readonly string[]): string[] | string {
  const names: string[] = []
  for (const name of raw.map((value) => value.trim())) {
    if (name === '') continue
    if (!SKILL_NAME.test(name)) return `"${name}" is not a skill name.`
    if (!names.includes(name) && !own.includes(name)) names.push(name)
  }
  return names.length > MAX_MORE_SKILLS ? `At most ${MAX_MORE_SKILLS} more skills per role.` : names
}

/** The gate switches as sent, each gate left out being on (#197). */
function gateSwitches(sent: SettingsInput['gates']): GateSwitches {
  const on = (gate: keyof GateSwitches): boolean => sent?.[gate] ?? ALL_GATES_ON[gate]
  return {
    approved: on('approved'),
    checks: on('checks'),
    blockers: on('blockers'),
    mainHealthy: on('mainHealthy')
  }
}

/** Checks the token file with stat only. Its contents are never read. */
export function checkTokenFile(path: string): FileCheck {
  try {
    const stats = statSync(path)
    return { exists: true, isFile: stats.isFile(), sharedRead: (stats.mode & 0o044) !== 0 }
  } catch {
    return { exists: false }
  }
}
