// Checking a project's settings before they are saved. Pure apart from the
// file check, which is passed in. Messages are shown next to their field.

import type { Effort } from '../../shared/effort'
import { MODEL_NAME } from '../../shared/models'
import {
  MAX_ROUNDS_MAX,
  PAIRS_AT_ONCE_MAX,
  type ProjectSettings,
  type RolePack,
  type SettingsField
} from '../../shared/projects'
import { isFullPath, pathStyle, type PathStyle } from '../platform/full-paths'
import type { FileCheck } from '../platform/token-file'
import { ROLE_NAME, SKILL_NAME } from '../roles/format'
import { checkWikiFolder } from '../roles/wiki'

export type SettingsCheck =
  | { ok: true; settings: ProjectSettings; warnings: Partial<Record<SettingsField, string>> }
  | {
      ok: false
      errors: Partial<Record<SettingsField, string>>
      warnings: Partial<Record<SettingsField, string>>
      /** The role an error is about, by field, when it belongs in that role's row (#196). */
      errorRoles?: Partial<Record<SettingsField, string>>
    }

// A GitHub login, or a GitHub App's bot account (`name[bot]`).
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}(?:\[bot\])?$/
const MAX_LABELS = 50
const MAX_LABEL_LENGTH = 50
const MAX_MORE_SKILLS = 20

// What a full path looks like, by how the system writes its paths (#460).
const FULL_TOKEN_FILE: Record<PathStyle, string> = {
  posix: 'Enter the full path of the token file, starting with /.',
  windows: 'Enter the full path of the token file, such as C:\\Users\\you\\token'
}

/**
 * Checks settings as the window sent them. `lockedRoles` holds the roles whose
 * switch cannot be changed, each with the reason (#195): switching one of them
 * off is refused. `ownSkills` holds the skills each role's file names (#196):
 * a more skill the role names itself is dropped. `platform` tells what a full
 * path of the token file looks like (#460).
 */
export function checkSettings(
  input: ProjectSettings,
  checkFile: (path: string) => FileCheck,
  lockedRoles: ReadonlyMap<string, string> = new Map(),
  ownSkills: ReadonlyMap<string, readonly string[]> = new Map(),
  platform: NodeJS.Platform = process.platform
): SettingsCheck {
  const errors: Partial<Record<SettingsField, string>> = {}
  const warnings: Partial<Record<SettingsField, string>> = {}
  const errorRoles: Partial<Record<SettingsField, string>> = {}

  if (
    !Number.isInteger(input.pairsAtOnce) ||
    input.pairsAtOnce < 1 ||
    input.pairsAtOnce > PAIRS_AT_ONCE_MAX
  ) {
    errors.pairsAtOnce = `Teams at once must be a whole number from 1 to ${PAIRS_AT_ONCE_MAX}.`
  }
  if (
    !Number.isInteger(input.maxRounds) ||
    input.maxRounds < 1 ||
    input.maxRounds > MAX_ROUNDS_MAX
  ) {
    errors.maxRounds = `Maximum review rounds must be a whole number from 1 to ${MAX_ROUNDS_MAX}.`
  }

  const account = input.reviewAccount?.trim() || undefined
  const tokenFile = input.reviewTokenFile?.trim() || undefined
  if (account && !LOGIN.test(account)) {
    errors.reviewAccount = 'Enter a GitHub login, for example hansi-bot.'
  }
  if (account && !tokenFile) errors.reviewTokenFile = 'A review account needs a token file.'
  if (tokenFile && !account) errors.reviewAccount = 'A token file needs a review account.'
  if (tokenFile && !errors.reviewTokenFile) {
    if (!isFullPath(tokenFile, platform)) {
      errors.reviewTokenFile = FULL_TOKEN_FILE[pathStyle(platform)]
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

  const labels = checkLabels(input.hiddenLabels, 'hidden labels')
  if (typeof labels === 'string') errors.hiddenLabels = labels
  // The labels auto queue leaves alone (#430), by the same rule.
  const leaveAlone = checkLabels(input.autoQueueLeaveAlone, 'labels to leave alone')
  if (typeof leaveAlone === 'string') errors.autoQueueLeaveAlone = leaveAlone

  // A role left at Default is left out.
  const roleModels: Record<string, string> = {}
  for (const [role, raw] of Object.entries(input.roleModels)) {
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

  // The levels are an enum by now (#103); only the role name is checked.
  const roleEfforts: Record<string, Effort> = {}
  for (const [role, effort] of Object.entries(input.roleEfforts)) {
    if (!ROLE_NAME.test(role)) {
      errors.roleEfforts = `"${role}" is not a role name.`
    } else {
      roleEfforts[role] = effort
    }
  }

  // On or off per role (#195). A role left out has its default.
  const rolesOn: Record<string, boolean> = {}
  for (const [role, on] of Object.entries(input.rolesOn)) {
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
  for (const [role, raw] of Object.entries(input.roleSkills)) {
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
  const wiki = checkWikiFolder(input.wikiFolder)
  if ('error' in wiki) errors.wikiFolder = wiki.error

  if (
    Object.keys(errors).length > 0 ||
    typeof labels === 'string' ||
    typeof leaveAlone === 'string'
  ) {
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
      keepInCheckout: input.keepInCheckout,
      ...(account && tokenFile ? { reviewAccount: account, reviewTokenFile: tokenFile } : {}),
      hiddenLabels: labels,
      maxRounds: input.maxRounds,
      roleModels,
      roleEfforts,
      leadChoosesModels: input.leadChoosesModels,
      rolesOn,
      roleSkills,
      gates: input.gates,
      wikiFolder: 'folder' in wiki ? wiki.folder : '',
      autoQueue: input.autoQueue,
      autoQueueLeaveAlone: leaveAlone,
      rolePacks: uniquePacks(input.rolePacks)
    }
  }
}

/** The role packs a project added (#577), each once, in the order added. */
function uniquePacks(packs: readonly RolePack[]): RolePack[] {
  const kept: RolePack[] = []
  for (const { project, role } of packs) {
    if (!kept.some((pack) => pack.project === project && pack.role === role)) {
      kept.push({ project, role })
    }
  }
  return kept
}

/**
 * A list of labels as it is saved, or what is wrong with it: trimmed, an
 * empty one and a second copy dropped. `what` names the list in the message,
 * such as "hidden labels".
 */
function checkLabels(raw: readonly string[], what: string): string[] | string {
  const labels: string[] = []
  for (const each of raw) {
    const label = each.trim()
    if (label === '') continue
    if (label.length > MAX_LABEL_LENGTH) {
      return `A label can be at most ${MAX_LABEL_LENGTH} characters: ${label.slice(0, 20)}...`
    }
    if (!labels.includes(label)) labels.push(label)
  }
  return labels.length > MAX_LABELS ? `At most ${MAX_LABELS} ${what}.` : labels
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
