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
   * The model and effort chosen under each icon of the agent bar, by agent
   * type (#113). Null is Default: your Claude Code default.
   */
  agentChoices: Record<AgentTypeId, ModelAndEffort>
}

export interface ProjectsState {
  projects: ProjectView[]
  /** The project whose tab is selected. Remembered across restarts. */
  selectedProjectId: string | null
}

import type { AgentTypeId } from './agent-types'
import type { Effort } from './effort'
import type { ModelAndEffort } from './models'

export type MergeMethod = 'squash' | 'merge' | 'rebase'

/** A project's settings: design section 6. */
export interface ProjectSettings {
  pairsAtOnce: number
  autoMerge: boolean
  mergeMethod: MergeMethod
  firstPairUsesMainCheckout: boolean
  /** The GitHub login whose review counts (section 14). Set together with the token file. */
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
}

export type SettingsField = keyof ProjectSettings

/** What saving settings gave: saved, or a message per field that is wrong. */
export interface SettingsResult {
  saved: boolean
  settings: ProjectSettings
  errors: Partial<Record<SettingsField, string>>
  warnings: Partial<Record<SettingsField, string>>
}
