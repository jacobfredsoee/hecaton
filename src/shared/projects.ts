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
}

export interface ProjectsState {
  projects: ProjectView[]
  /** The project whose tab is selected. Remembered across restarts. */
  selectedProjectId: string | null
}
