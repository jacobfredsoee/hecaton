// Projects and repos as the main process and the window both see them.

export interface Repo {
  /** Absolute path of the repo's folder. */
  path: string
  /** The folder's name. */
  folder: string
  owner: string
  name: string
  defaultBranch: string
}

/** A folder that looked like a repo but cannot be used, and why. */
export interface UnusableRepo {
  path: string
  folder: string
  reason: string
}

/** A project as the window shows it. */
export interface ProjectView {
  id: string
  name: string
  baseFolder: string
  repos: Repo[]
  unusable: UnusableRepo[]
  /**
   * The roles this project has on, which the agent bar shows after Generalist
   * (#201), in the order of the Roles part of its settings. The main process
   * works them out from the library and `rolesOn`.
   */
  barRoles: BarRole[]
  /**
   * The model and effort chosen under each icon of the agent bar (#113), by
   * the icon's key: `general`, and `role:<name>` for each role in `barRoles`
   * (#201). Null is Default.
   */
  agentChoices: Record<AgentChoiceKey, ModelAndEffort>
}

export interface ProjectsState {
  projects: ProjectView[]
  /** The project whose tab is selected. Remembered across restarts. */
  selectedProjectId: string | null
}

import type { AgentChoiceKey, BarRole } from './agent-types'
import type { Effort } from './effort'
import type { ModelAndEffort } from './models'

export type MergeMethod = 'squash' | 'merge' | 'rebase'

/**
 * What a project saved for a role, by the role's name, if anything. A name
 * such as `constructor` is never read off the prototype: the one rule for
 * reading a saved role setting, in the main process and the window alike.
 */
export function roleSetting<T>(
  saved: Readonly<Record<string, T>> | undefined,
  role: string
): T | undefined {
  return saved && Object.hasOwn(saved, role) ? saved[role] : undefined
}

/**
 * Whether each merge gate (docs/wiki/merge-gates.md) is on in a project
 * (#197). A gate that is off is left out, for the Merge button and for
 * auto-merge alike; a gate that is on can still not be bypassed.
 */
export interface GateSwitches {
  approved: boolean
  checks: boolean
  blockers: boolean
  mainHealthy: boolean
}

/** Every gate on: a new project, and one saved before #197. */
export const ALL_GATES_ON: Readonly<GateSwitches> = {
  approved: true,
  checks: true,
  blockers: true,
  mainHealthy: true
}

/** Where each repo of a project keeps its wiki, inside the repo, when nothing else is saved (#214). */
export const DEFAULT_WIKI_FOLDER = 'docs/wiki'

/** The most Teams at once a project can have (#389). One limit, read by the check and the dialog. */
export const PAIRS_AT_ONCE_MAX = 8

/** The most Maximum review rounds a project can have (#389). One limit, read by the check and the dialog. */
export const MAX_ROUNDS_MAX = 10

/**
 * The labels auto queue leaves alone when nothing else is saved (#430): ideas
 * and issues that wait on a person (#552).
 */
export const DEFAULT_LEAVE_ALONE: readonly string[] = ['idea', 'needs:human']

/** A project's settings: docs/wiki/project-settings.md. */
export interface ProjectSettings {
  pairsAtOnce: number
  autoMerge: boolean
  mergeMethod: MergeMethod
  firstPairUsesMainCheckout: boolean
  /**
   * Whether a team's agents may edit files only inside the team's checkout
   * (#300): their Edit, Write and NotebookEdit outside it, the temp folder and
   * `~/.claude` are refused by the guard. Shell commands are not checked. On
   * by default, also for a project saved before it existed. It counts from an
   * agent's next start.
   */
  keepInCheckout: boolean
  /**
   * The GitHub login whose review counts (docs/wiki/approval.md). Set together
   * with the token file.
   */
  reviewAccount?: string | undefined
  /** The path of a file holding that account's token. The app never reads it into the window. */
  reviewTokenFile?: string | undefined
  hiddenLabels: string[]
  maxRounds: number
  /**
   * The model each role runs on in this project, by role name: an alias or a
   * full model name. It overrides the role file; a role left out uses the
   * role file's model, or your Claude Code default (#39).
   */
  roleModels: Record<string, string>
  /**
   * The effort each role runs at in this project, by role name (#103). It
   * overrides the role file; a role left out uses the role file's effort, or
   * your Claude Code default.
   */
  roleEfforts: Record<string, Effort>
  /**
   * Whether the role that leads an issue, the taskmaster, may choose the model
   * and effort of the agents of its team whose role this project leaves at
   * Default (#432). Off by default: the project's settings hold (decision 35).
   * A role with its model or effort set keeps it.
   */
  leadChoosesModels: boolean
  /**
   * Whether each role is on in this project, by role name (#195). A role left
   * out has its default (#326): every built-in role is on, every role of your
   * own is off. The role at build is always on, whatever is saved.
   */
  rolesOn: Record<string, boolean>
  /**
   * More skills for each role in this project, by role name (#196, decision
   * 41): skill names added to the role's own in its brief. A project only
   * adds; a role left out has its own skills alone.
   */
  roleSkills: Record<string, string[]>
  /** Whether each merge gate is on in this project (#197). All on by default. */
  gates: GateSwitches
  /**
   * Auto queue (#430): whether the app queues every open issue a team can
   * take, also new ones, without anyone pressing Start. Off by default.
   */
  autoQueue: boolean
  /** The labels whose issues auto queue never queues (#430). `DEFAULT_LEAVE_ALONE` by default. */
  autoQueueLeaveAlone: string[]
  /**
   * The folder inside each repo of the project where it keeps its wiki
   * (#214), the same for all of them. `docs/wiki` by default.
   */
  wikiFolder: string
  /**
   * The role packs this project loaded (#600): role files from anywhere on
   * this Mac, each by its path, in the order loaded. None by default.
   */
  rolePacks: RolePack[]
}

/**
 * A role pack a project loaded with Load role… (#600): a role file anywhere
 * on this Mac, in a project role's format, by its path in full, as picked.
 * Only that project has it. It is read from its file as it is, so a change to
 * it reaches every project that loaded it.
 */
export interface RolePack {
  path: string
}

/**
 * Where a role comes from: the app (`built-in`), your roles folder (`yours`),
 * or a repo of the project, as a variant of the built-in role at its step
 * (`project`, #533).
 */
export type RoleSource = 'built-in' | 'yours' | 'project'

/**
 * Whether a role is a custom role (#610): one that is not built in, a role of
 * yours, a project role (#533) or a role pack (#600). The agent bar draws them
 * after the built-in roles, behind a line, and Settings > Roles in a section
 * of their own: the one rule for both, in the main process and the window.
 */
export function isCustomRole(role: { source: RoleSource }): boolean {
  return role.source !== 'built-in'
}

/**
 * A row of the Roles part of a project's settings (#195). The main process
 * works it out; the window draws it.
 */
export interface RoleRow {
  name: string
  title: string
  description: string
  source: RoleSource
  /**
   * Where a project role comes from (#533), as its row says it, such as "From
   * godot: .hecaton/roles/game-dev.md", or a role pack (#600), such as "From
   * ~/workspace/gamedev-notes/roles/game-tester.md". Null for a built-in role
   * and yours.
   */
  from: string | null
  /**
   * Why a project role shows the letter shield and not its own icon (#534),
   * said on its row, such as "game-dev.svg is not 48 by 48, so the role shows
   * its letter." Null when it has its icon, and for a built-in role and yours.
   */
  iconFallback: string | null
  /** Whether the role is on in this project: what is saved, else its default. */
  on: boolean
  /** Why its switch cannot be changed, said next to it. Null when it can. */
  locked: string | null
  /** The model its role file names (#39). Null for your Claude Code default. */
  model: string | null
  /** The effort its role file names (#103). Null for your Claude Code default. */
  effort: Effort | null
  /** The skills its role file names (#196). A project's more skills come after them. */
  skills: string[]
  /** For a role pack the project loaded (#600), which one, so the row offers Remove. Null for any other role. */
  pack: RolePack | null
  /**
   * Why a role pack the project loaded cannot run (#600), said on its row,
   * such as "The file is gone, or cannot be read.". Null when it can, and for
   * any other role.
   */
  problem: string | null
}

/**
 * A role file that is not a valid role, and why: one in your roles folder
 * (#195), or a project role's in a repo of the project (#533).
 */
export interface InvalidRoleFile {
  file: string
  /**
   * Starts with where the file is, for example `planner.md: The fact "name"
   * is missing.`, or for a project role `.hecaton/roles/game-dev.md in godot: ...`.
   */
  reason: string
}

export type SettingsField = keyof ProjectSettings

/** What saving settings gave: saved, or a message per field that is wrong. */
export interface SettingsResult {
  saved: boolean
  settings: ProjectSettings
  errors: Partial<Record<SettingsField, string>>
  warnings: Partial<Record<SettingsField, string>>
  /**
   * For an error about one role's field, such as its more skills (#196): that
   * role's name, so the window shows the error next to the field in its row.
   */
  errorRoles?: Partial<Record<SettingsField, string>>
}
