// The project registry in projects.json: docs/wiki/data-on-disk.md and
// docs/wiki/projects-and-repos.md. Every change is written at once,
// atomically, and announced to the window.

import { realpath } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { z } from 'zod'
import type { AgentChoiceKey, BarRole } from '../../shared/agent-types'
import { EFFORT_LEVELS } from '../../shared/effort'
import type { LabelFilter } from '../../shared/issues'
import type { ModelAndEffort } from '../../shared/models'
import {
  DEFAULT_LEAVE_ALONE,
  DEFAULT_WIKI_FOLDER,
  type ProjectSettings,
  type ProjectsState,
  type ProjectView
} from '../../shared/projects'
import { slugify } from '../../shared/slug'
import { jsonFileWriter, readJsonOrSetAside } from '../platform/files'
import { agentChoices, withAgentChoice } from './agent-choices'
import { discoverRepos, type Discovery } from './discovery'
import { withSwitchesBefore326, type SwitchFacts } from './roles'

// The bounds here are looser than the limits of Teams at once and Maximum
// review rounds, which are `checkSettings`'s (PAIRS_AT_ONCE_MAX and
// MAX_ROUNDS_MAX): this only checks that a hand-edited file is sane. With the
// limits here, one value past them would fail the parse and set the whole file
// aside with every project in it.
export const settingsSchema = z.object({
  pairsAtOnce: z.number().int().min(1).max(20).default(1),
  autoMerge: z.boolean().default(false),
  mergeMethod: z.enum(['squash', 'merge', 'rebase']).default('squash'),
  firstPairUsesMainCheckout: z.boolean().default(false),
  // A project saved before #300 keeps its agents in their checkout too.
  keepInCheckout: z.boolean().default(true),
  reviewAccount: z.string().optional(),
  reviewTokenFile: z.string().optional(),
  hiddenLabels: z.array(z.string()).default([]),
  maxRounds: z.number().int().min(1).max(20).default(3),
  roleModels: z.record(z.string(), z.string()).default({}),
  roleEfforts: z.record(z.string(), z.enum(EFFORT_LEVELS)).default({}),
  // A project saved before #432 leaves models and effort to its settings.
  leadChoosesModels: z.boolean().default(false),
  // A role left out has its default (#195), so a role that joins the library
  // later changes no project's saved settings.
  rolesOn: z.record(z.string(), z.boolean()).default({}),
  // More skills per role (#196). A project saved before has none.
  roleSkills: z.record(z.string(), z.array(z.string())).default({}),
  // A project saved before #197 has every merge gate on.
  gates: z
    .object({
      approved: z.boolean().default(true),
      checks: z.boolean().default(true),
      blockers: z.boolean().default(true),
      mainHealthy: z.boolean().default(true)
    })
    .prefault({}),
  // A project saved before #214 keeps its wiki in the default folder.
  wikiFolder: z.string().default(DEFAULT_WIKI_FOLDER),
  // A project saved before #430 has auto queue off, and leaves the default labels alone.
  autoQueue: z.boolean().default(false),
  autoQueueLeaveAlone: z.array(z.string()).default(() => [...DEFAULT_LEAVE_ALONE]),
  // A project saved before #577 loaded no role pack. One saved with #577's
  // packs, another project's role by its name, keeps none of them (#600): no
  // project had any, and one would otherwise set the whole file aside.
  rolePacks: z
    .array(z.unknown())
    .default([])
    .transform((packs) => packs.filter(isRolePack).map(({ path }) => ({ path })))
})

/** A role pack as #600 saves it: the path of a role file. */
function isRolePack(value: unknown): value is { path: string } {
  return (
    typeof value === 'object' && value !== null && typeof Reflect.get(value, 'path') === 'string'
  )
}

export type { ProjectSettings }

const repoSchema = z.object({
  path: z.string(),
  folder: z.string(),
  owner: z.string(),
  name: z.string(),
  defaultBranch: z.string()
})

const unusableSchema = z.object({ path: z.string(), folder: z.string(), reason: z.string() })

/** The issue list's label filter (#76). Not a setting: the issues pane sets it, one label at a time. */
const labelFilterSchema = z.object({
  only: z.array(z.string()).default([]),
  hide: z.array(z.string()).default([])
})

const projectSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  name: z.string(),
  baseFolder: z.string(),
  repos: z.array(repoSchema).default([]),
  unusable: z.array(unusableSchema).default([]),
  settings: settingsSchema.prefault({}),
  labelFilter: labelFilterSchema.prefault({}),
  /**
   * The model and effort chosen under each icon of the agent bar (#113): by
   * agent type, and by `role:<name>` for a role (#201). Not a setting: the
   * bar sets them, one icon at a time. Read through `agentChoice`, so a value
   * it does not know is Default, never a broken file.
   */
  agentChoices: z.record(z.string(), z.unknown()).catch({})
})

const registrySchema = z.object({
  version: z.literal(1),
  selectedProjectId: z.string().nullable().default(null),
  projects: z.array(projectSchema).default([]),
  /**
   * Whether the projects added before #326 have saved the role switches they
   * had then. A file written before has not, so they are saved once, on load.
   */
  roleSwitchesSaved: z.boolean().default(false),
  /**
   * Whether `needs:jacob` has been replaced with `needs:human` in the labels of
   * the projects saved before #552. A file written before has not, so it is
   * done once, on load.
   */
  needsJacobReplaced: z.boolean().default(false)
})

/**
 * The labels with `needs:jacob` replaced by `needs:human` (#552): each other
 * label in its place, and `needs:human` once, where it was first.
 */
function withNeedsHuman(labels: readonly string[]): string[] {
  const replaced = labels.map((label) => (label === 'needs:jacob' ? 'needs:human' : label))
  return replaced.filter(
    (label, index) => label !== 'needs:human' || replaced.indexOf(label) === index
  )
}

export type Project = z.infer<typeof projectSchema>
type Registry = z.infer<typeof registrySchema>

export class UnknownProjectError extends Error {
  constructor(readonly id: string) {
    super(`No project ${id}`)
    this.name = 'UnknownProjectError'
  }
}

/** A place in the tab order that does not exist (#183). */
export class ProjectIndexError extends Error {
  constructor(
    readonly index: number,
    readonly count: number
  ) {
    super(
      count === 1
        ? `Place ${index} is out of range: there is 1 project.`
        : `Place ${index} is out of range: there are ${count} projects.`
    )
    this.name = 'ProjectIndexError'
  }
}

export interface ProjectStoreOptions {
  discover?: (baseFolder: string) => Promise<Discovery>
  /**
   * The roles a project has in its agent bar (#201): the pure `barRoles` over
   * the roles it has, the library's and its own project roles (#533), and its
   * switches. None when left out.
   */
  barRoles?: (project: Pick<Project, 'id' | 'settings'>) => BarRole[]
  /**
   * The roles in the library, for the one-time save of the role switches of
   * the projects added before #326. Without it nothing is saved.
   */
  roles?: () => readonly SwitchFacts[]
  /** Called with the new state after every change. */
  onChange?: (state: ProjectsState) => void
  log?: (message: string) => void
}

export class ProjectStore {
  // With no file there is no project added before #326 to save the switches of,
  // nor one saved before #552 to replace needs:jacob in.
  private registry: Registry = {
    version: 1,
    selectedProjectId: null,
    projects: [],
    roleSwitchesSaved: true,
    needsJacobReplaced: true
  }
  private readonly writeFile: (value: unknown) => Promise<void>
  private readonly discover: (baseFolder: string) => Promise<Discovery>

  constructor(
    private readonly file: string,
    private readonly options: ProjectStoreOptions = {}
  ) {
    this.writeFile = jsonFileWriter(file)
    this.discover = options.discover ?? discoverRepos
  }

  /** Reads projects.json. A missing file is an empty registry. A broken one is set aside. */
  async load(): Promise<void> {
    const registry = await readJsonOrSetAside(this.file, registrySchema, (message) =>
      this.options.log?.(message)
    )
    if (!registry) return
    this.registry = registry
    await this.saveRoleSwitchesOnce()
    await this.replaceNeedsJacobOnce()
  }

  state(): ProjectsState {
    return {
      selectedProjectId: this.registry.selectedProjectId,
      projects: this.registry.projects.map((project) => this.toView(project))
    }
  }

  /** The full record of a project, settings included. */
  project(id: string): Project {
    return structuredClone(this.record(id))
  }

  /** The stored project itself, not a copy, or `UnknownProjectError`. The one place that throws it for an id. */
  private record(id: string): Project {
    const project = this.registry.projects.find((candidate) => candidate.id === id)
    if (!project) throw new UnknownProjectError(id)
    return project
  }

  /** Adds a base folder as a project and selects it. A folder already added is just selected. */
  async add(baseFolder: string): Promise<ProjectView> {
    // The real path, so the same folder reached through a symlink is one project.
    const folder = await realpath(resolve(baseFolder)).catch(() => resolve(baseFolder))
    const existing = this.registry.projects.find((project) => project.baseFolder === folder)
    if (existing) {
      this.registry.selectedProjectId = existing.id
      await this.save()
      return this.toView(existing)
    }
    const discovery = await this.discover(folder)
    const name = basename(folder) || folder
    const project: Project = {
      id: this.uniqueId(name),
      name,
      baseFolder: folder,
      ...discovery,
      settings: settingsSchema.parse({}),
      labelFilter: { only: [], hide: [] },
      agentChoices: {}
    }
    this.registry.projects.push(project)
    this.registry.selectedProjectId = project.id
    await this.save()
    return this.toView(project)
  }

  /** Forgets a project. Nothing in its folder is touched. */
  async remove(id: string): Promise<void> {
    this.record(id)
    this.registry.projects = this.registry.projects.filter((project) => project.id !== id)
    if (this.registry.selectedProjectId === id) {
      this.registry.selectedProjectId = this.registry.projects[0]?.id ?? null
    }
    await this.save()
  }

  /** Replaces a project's settings with ones already checked. Pairs started afterwards use them. */
  async updateSettings(id: string, settings: ProjectSettings): Promise<void> {
    const project = this.record(id)
    project.settings = settingsSchema.parse(settings)
    await this.save()
  }

  /** Turns the project's auto queue on or off (#430), from the switch at the top of its issue list. */
  async setAutoQueue(id: string, on: boolean): Promise<void> {
    const project = this.record(id)
    project.settings.autoQueue = on
    await this.save()
  }

  /** Replaces the project's label filter on its issue list (#76). */
  async setLabelFilter(id: string, filter: LabelFilter): Promise<void> {
    const project = this.record(id)
    project.labelFilter = labelFilterSchema.parse(filter)
    await this.save()
  }

  /**
   * Keeps the model and effort chosen under an icon in the agent bar (#113):
   * Generalist's, or a role's by `role:<name>` (#201).
   */
  async setAgentChoice(id: string, key: AgentChoiceKey, choice: ModelAndEffort): Promise<void> {
    const project = this.record(id)
    project.agentChoices = withAgentChoice(project.agentChoices, key, choice)
    await this.save()
  }

  /**
   * Announces the state again, with nothing changed on disk: when the role
   * library changed, a project's agent bar may have (#201).
   */
  notify(): void {
    this.options.onChange?.(this.state())
  }

  /**
   * Moves a project to `index` in the tab order (#183), which is the order of
   * `projects` in projects.json. The others keep their order. The selection
   * stays as it is.
   */
  async move(id: string, index: number): Promise<void> {
    const from = this.registry.projects.indexOf(this.record(id))
    const count = this.registry.projects.length
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new ProjectIndexError(index, count)
    }
    if (index === from) return
    const projects = [...this.registry.projects]
    const [project] = projects.splice(from, 1)
    if (!project) return
    projects.splice(index, 0, project)
    this.registry.projects = projects
    await this.save()
  }

  async select(id: string): Promise<void> {
    this.record(id)
    this.registry.selectedProjectId = id
    await this.save()
  }

  /** Finds the project's repos again. */
  async rescan(id: string): Promise<void> {
    const { baseFolder } = this.record(id)
    const discovery = await this.discover(baseFolder)
    // The project may have been removed while discovery ran.
    const project = this.registry.projects.find((candidate) => candidate.id === id)
    if (!project) return
    project.repos = discovery.repos
    project.unusable = discovery.unusable
    await this.save()
  }

  /** Rescans every project, one at a time, so a start does not run git everywhere at once. */
  async rescanAll(): Promise<void> {
    for (const { id } of [...this.registry.projects]) {
      await this.rescan(id).catch((error: unknown) => {
        this.options.log?.(`Rescanning ${id} failed: ${String(error)}`)
      })
    }
  }

  /**
   * Once, on the first load since #326: every project in the file saves the
   * switch of each built-in role it has nothing saved for, as it was by
   * default before, so only projects added later start with the full suite.
   * A library with no built-in role, as when the roles could not be read,
   * saves nothing, and the next load tries again. Written without being
   * announced, as a load is not.
   */
  private async saveRoleSwitchesOnce(): Promise<void> {
    if (this.registry.roleSwitchesSaved) return
    const roles = this.options.roles?.() ?? []
    if (!roles.some((role) => role.source === 'built-in')) return
    for (const project of this.registry.projects) {
      project.settings.rolesOn = withSwitchesBefore326(roles, project.settings.rolesOn)
    }
    this.registry.roleSwitchesSaved = true
    await this.write()
  }

  /**
   * Once, on the first load since #552: the label `needs:jacob` was renamed
   * `needs:human`, so it is replaced in every project's labels auto queue
   * leaves alone and hidden labels, each other label kept in its place. The
   * file is written only when a label was replaced; else `needsJacobReplaced`
   * is written with the next change, so a `needs:jacob` saved later stays.
   * Not announced, as a load is not.
   */
  private async replaceNeedsJacobOnce(): Promise<void> {
    if (this.registry.needsJacobReplaced) return
    this.registry.needsJacobReplaced = true
    let replaced = false
    for (const { settings } of this.registry.projects) {
      for (const key of ['autoQueueLeaveAlone', 'hiddenLabels'] as const) {
        if (!settings[key].includes('needs:jacob')) continue
        settings[key] = withNeedsHuman(settings[key])
        replaced = true
      }
    }
    if (replaced) await this.write()
  }

  private uniqueId(name: string): string {
    const slug = slugify(name, 50) || 'project'
    const taken = new Set(this.registry.projects.map((project) => project.id))
    let id = slug
    for (let n = 2; taken.has(id); n++) id = `${slug}-${n}`
    return id
  }

  /** Writes the file and announces the new state. */
  private save(): Promise<void> {
    const write = this.write()
    this.options.onChange?.(this.state())
    return write
  }

  private write(): Promise<void> {
    return this.writeFile(this.registry)
  }

  /** A project as the window shows it, with the roles in its agent bar and the choices under each (#201). */
  private toView(project: Project): ProjectView {
    const barRoles = this.options.barRoles?.(project) ?? []
    return {
      id: project.id,
      name: project.name,
      baseFolder: project.baseFolder,
      repos: structuredClone(project.repos),
      unusable: structuredClone(project.unusable),
      barRoles,
      agentChoices: agentChoices(project.agentChoices, barRoles)
    }
  }
}
