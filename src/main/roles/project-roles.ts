// Project roles (#533): role files in a repo of a project, at
// .hecaton/roles/<name>.md, each a variant of the built-in role at its step
// (docs/wiki/role-files.md). They are read from each repo's own folder, never a
// team's checkout, again after a change and every few seconds, as your roles
// folder is. Their own project has them, and any other project of the app
// that adds one as a role pack (#577).

import { join } from 'node:path'
import type { RolePack } from '../../shared/projects'
import { watchFolder } from '../platform/watch'
import { drawingFile, readDrawing, readDrawingFile, type DrawingRead } from './drawing'
import { parseProjectRoleFile, type ParsedProjectRole, type ProjectRoleFile } from './format'
import { readRoleFiles, RESERVED_NAMES, type LoadedRole, type LoadedRoles } from './loader'
import { readShippedSkills, shippedSkillProblem } from './skills'

/** Where a repo keeps its project roles, inside its own folder. */
export const PROJECT_ROLES_FOLDER = '.hecaton/roles'

/** A repo of a project, as its project roles are read from it. */
export interface RoleRepo {
  /** The folder's name, which says where a role comes from, such as `godot`. */
  folder: string
  /** Absolute path of the repo's folder. */
  path: string
}

/** A project, as its project roles are read: its id, its name and its repos, in its order. */
export interface RoleProject {
  id: string
  /** What a role pack added from it says it comes from (#577), such as `godot`. */
  name: string
  repos: readonly RoleRepo[]
}

/**
 * The folder of the repo whose own skills a session of this role is given
 * (#538): the repo a project role comes from, found among the project's repos
 * by its folder's name, so the path is the project's and never one from a
 * role file. A role pack's repo (#577) is found the same way among the repos
 * of the project it was added from, as the app has them. Claude Code offers
 * the skills in a repo's `.claude/skills/` only to a session that starts in
 * that repo, and every session of a project starts in its base folder
 * (docs/wiki/claude-code-plugins.md). Null for a role that is not a project
 * role, for a repo the project no longer has, and for a repo that is the base
 * folder, whose skills Claude Code finds itself. Pure.
 */
export function roleSkillsRepo(
  role: Pick<LoadedRole, 'repo' | 'addedFrom'> | undefined,
  project: { baseFolder: string; repos?: readonly RoleRepo[] }
): string | null {
  if (role?.repo === undefined) return null
  const repos = role.addedFrom?.repos ?? project.repos
  const repo = repos?.find((candidate) => candidate.folder === role.repo)
  if (!repo || repo.path === project.baseFolder) return null
  return repo.path
}

/** A file in a repo's `.hecaton/roles/`, parsed, with the drawing next to it. */
export interface ProjectRoleText {
  /** The file's path in its repo, such as `.hecaton/roles/game-dev.md`. */
  file: string
  parsed: ParsedProjectRole
  /** Its role's icon (#534), from `game-dev.svg` next to `game-dev.md`, or why it shows its letter. */
  drawing: DrawingRead
}

/** The project role files of one repo of a project, by the repo's folder name. */
export interface RepoRoles {
  folder: string
  files: readonly ProjectRoleText[]
}

/** Where a project role's file is, as its errors name it: `.hecaton/roles/game-dev.md in godot`. */
function whereIs(file: string, folder: string): string {
  return `${file} in ${folder}`
}

/**
 * Why a project role cannot be loaded, or null when it can (#533): it has a
 * brief of its own, where it runs on that of `base`, the built-in role at its
 * step, or its name is taken by a built-in role, a reserved name, a role in
 * your roles folder or another project role of the project, since session
 * names come from a role's name.
 */
export function projectRuleBroken(
  role: ProjectRoleFile,
  base: Pick<LoadedRole, 'title'>,
  taken: readonly Pick<LoadedRole, 'name' | 'source'>[]
): string | null {
  if (role.brief !== '') {
    return `A project role has no brief of its own. It runs on the ${base.title}'s. Put what it knows in a skill.`
  }
  const other = taken.find((candidate) => candidate.name === role.name)
  if (other?.source === 'built-in') {
    return `"${role.name}" is the name of a built-in role. Choose another name.`
  }
  if (RESERVED_NAMES.includes(role.name)) return `"${role.name}" is reserved. Choose another name.`
  if (other?.source === 'yours') {
    return `"${role.name}" is the name of a role in your roles folder. Choose another name.`
  }
  if (other) return `Another project role of this project is named "${role.name}".`
  return null
}

/**
 * A project role as the app runs it (#533): the built-in role at its step,
 * with its own name, title, description, model and effort, and its own skills
 * after that role's. Whether it changes files, whether its approval counts,
 * whether it is read-only from the agent bar and its brief are that role's.
 */
export function variantRole(
  role: ProjectRoleFile,
  base: LoadedRole,
  where: { folder: string; file: string }
): LoadedRole {
  return {
    name: role.name,
    title: role.title,
    description: role.description,
    step: role.step,
    editsFiles: base.editsFiles,
    readOnlyFromBar: base.readOnlyFromBar,
    approvalCounts: base.approvalCounts,
    skills: [...new Set([...base.skills, ...role.skills])],
    model: role.model,
    effort: role.effort,
    brief: base.brief,
    placeholders: [...base.placeholders],
    source: 'project',
    file: where.file,
    repo: where.folder
  }
}

/**
 * A project's own roles from its repos' files (#533), checked against the
 * library of built-in roles and yours: each valid file as a variant of the
 * built-in role at its step, with its icon (#534), in the order of the repos
 * and then of the files, and each other file with the reason. With the app's
 * skills, a role that names a skill as the app's own that the app does not
 * ship is invalid, as in any role file. A drawing never makes a role invalid:
 * without one the role shows its letter. Pure.
 */
export function projectRolesFrom(
  repos: readonly RepoRoles[],
  library: readonly LoadedRole[],
  shipped: ReadonlySet<string> | null
): LoadedRoles {
  const roles: LoadedRole[] = []
  const invalid: LoadedRoles['invalid'] = []
  for (const { folder, files } of repos) {
    for (const { file, parsed, drawing } of files) {
      if (!parsed.ok) {
        invalid.push({ source: 'project', file, reason: parsed.error })
        continue
      }
      const role = parsed.role
      const base = library.find(
        (candidate) => candidate.source === 'built-in' && candidate.step === role.step
      )
      const broken = base
        ? (projectRuleBroken(role, base, [...library, ...roles]) ??
          (shipped ? shippedSkillProblem(role.skills, shipped) : null))
        : `No built-in role at the ${role.step} step is loaded for it to be a variant of.`
      if (broken !== null || !base) {
        invalid.push({ source: 'project', file, reason: `${whereIs(file, folder)}: ${broken}` })
      } else {
        roles.push({ ...variantRole(role, base, { folder, file }), icon: drawing })
      }
    }
  }
  return { roles, invalid }
}

/** A role pack a project added that cannot run (#577), and why. */
export interface BrokenPack extends RolePack {
  reason: string
}

/**
 * A project's roles: the library's, its own project roles and the role packs
 * it added (#577), with the files that are not roles and the packs that
 * cannot run.
 */
export interface ProjectRoles extends LoadedRoles {
  brokenPacks: BrokenPack[]
}

/** A project role of another project, as a role pack added from it (#577). */
export type PackRole = LoadedRole & { addedFrom: NonNullable<LoadedRole['addedFrom']> }

/** Another project of the app, as a role pack added from it is read (#577): its name, repos and own roles. */
export interface PackSource {
  name: string
  repos: readonly RoleRepo[]
  /** Its own project roles, from its repos, never the packs it added. */
  roles: readonly LoadedRole[]
}

/**
 * The role packs a project added (#577), each the project role of that name
 * in the other project, as that project has it, with where it was added
 * from. A pack whose project is no longer in the app, whose role is no longer
 * among that project's roles, its file gone or invalid, or whose name the
 * project has already, by a project role of its own or a pack added before
 * it, cannot run, and says why. Pure.
 */
export function packRolesFrom(
  packs: readonly RolePack[],
  sources: ReadonlyMap<string, PackSource>,
  own: readonly Pick<LoadedRole, 'name'>[]
): { roles: LoadedRole[]; broken: BrokenPack[] } {
  const roles: LoadedRole[] = []
  const broken: BrokenPack[] = []
  for (const pack of packs) {
    const why = (reason: string): void => void broken.push({ ...pack, reason })
    const source = sources.get(pack.project)
    const role = source?.roles.find((candidate) => candidate.name === pack.role)
    if (!source) why(`The project ${pack.project} is no longer in the app.`)
    else if (!role) why(`${pack.role} is no longer in ${source.name}.`)
    else if (own.some((candidate) => candidate.name === role.name)) {
      why(`This project has a project role of its own named "${role.name}".`)
    } else if (roles.some((candidate) => candidate.name === role.name)) {
      why(`Another role pack of this project is named "${role.name}".`)
    } else {
      roles.push({
        ...role,
        addedFrom: { id: pack.project, name: source.name, repos: source.repos }
      })
    }
  }
  return { roles, broken }
}

export interface ProjectRoleLibraryOptions {
  /** The library of built-in roles and yours, as it is now. */
  library(): LoadedRoles
  /** The skills that ship with the app, which a role may name as `hecaton:<name>`. */
  skillsDir?: string
  /** Called after a repo's project role files changed, or a project's repos did. */
  onChange?(): void
  /** How long to wait after a file change before reading, so a save is read once. */
  debounceMs?: number
  /** How often to read anyway, as for your roles folder. */
  pollMs?: number
}

interface WatchedRepo {
  folder: string
  /** The files as last read, to tell a change. */
  read: string
  files: ProjectRoleText[]
  stop(): void
}

/**
 * Each project's roles (#533): the library's, then its own from the
 * `.hecaton/roles/` folder of each of its repos, then the role packs it added
 * from other projects (#577). Each repo's folder is watched, with a poll, and
 * read again after a change, so a change to a pack reaches every project that
 * added it.
 */
export class ProjectRoleLibrary {
  /** Each project followed, by its id, with its name and repos. */
  private projects = new Map<string, RoleProject>()
  /** Each repo followed, by its path. */
  private readonly repos = new Map<string, WatchedRepo>()
  /** The app's skills ship with it, so they are read once. */
  private shipped: Promise<ReadonlySet<string> | null> | undefined
  private shippedNow: ReadonlySet<string> | null = null

  constructor(private readonly options: ProjectRoleLibraryOptions) {}

  /**
   * Follows these projects' repos: a repo not followed yet is read now and
   * watched, and one no project has any more is let go. A change to which
   * repos a project has is announced, since its roles change with them.
   */
  watch(projects: readonly RoleProject[]): void {
    const before = JSON.stringify([...this.projects])
    this.projects = new Map(
      projects.map(({ id, name, repos }) => [id, { id, name, repos: [...repos] }])
    )
    const wanted = new Map(
      projects.flatMap((project) => project.repos.map((repo) => [repo.path, repo.folder] as const))
    )
    for (const [path, repo] of this.repos) {
      if (wanted.has(path)) continue
      repo.stop()
      this.repos.delete(path)
    }
    for (const [path, folder] of wanted) {
      if (this.repos.has(path)) continue
      const repo: WatchedRepo = { folder, read: '[]', files: [], stop: () => {} }
      this.repos.set(path, repo)
      repo.stop = watchFolder(join(path, PROJECT_ROLES_FOLDER), () => void this.read(path), {
        debounceMs: this.options.debounceMs ?? 100,
        pollMs: this.options.pollMs ?? 5_000
      })
      void this.read(path)
    }
    if (JSON.stringify([...this.projects]) !== before) this.options.onChange?.()
  }

  /**
   * The roles a project has: every role in the library, then its own, then
   * the role packs it added (#577), with the files that are not roles and the
   * packs that cannot run.
   */
  rolesOf(projectId: string, packs: readonly RolePack[] = []): ProjectRoles {
    const library = this.options.library()
    const own = this.ownRoles(projectId, library.roles)
    const sources = new Map<string, PackSource>()
    for (const { project: id } of packs) {
      const project = this.projects.get(id)
      if (!project || sources.has(id)) continue
      const { roles } = this.ownRoles(id, library.roles)
      sources.set(id, { name: project.name, repos: project.repos, roles })
    }
    const added = packRolesFrom(packs, sources, own.roles)
    return {
      roles: [...library.roles, ...own.roles, ...added.roles],
      invalid: [...library.invalid, ...own.invalid],
      brokenPacks: added.broken
    }
  }

  /**
   * The project roles a project can add as role packs (#577): those of every
   * other project of the app, each as it would be added, but none from a repo
   * of the project itself and none it added already.
   */
  offers(projectId: string, packs: readonly RolePack[]): PackRole[] {
    const library = this.options.library().roles
    const mine = new Set(this.projects.get(projectId)?.repos.map((repo) => repo.path))
    const offered: PackRole[] = []
    for (const project of this.projects.values()) {
      if (project.id === projectId) continue
      for (const role of this.ownRoles(project.id, library).roles) {
        const repo = project.repos.find((candidate) => candidate.folder === role.repo)
        if (!repo || mine.has(repo.path)) continue
        if (packs.some((pack) => pack.project === project.id && pack.role === role.name)) continue
        offered.push({
          ...role,
          addedFrom: { id: project.id, name: project.name, repos: project.repos }
        })
      }
    }
    return offered
  }

  /** A project's own project roles, from its repos' files, checked against the library. */
  private ownRoles(projectId: string, library: readonly LoadedRole[]): LoadedRoles {
    return projectRolesFrom(
      (this.projects.get(projectId)?.repos ?? []).map((repo) => ({
        folder: repo.folder,
        files: this.repos.get(repo.path)?.files ?? []
      })),
      library,
      this.shippedNow
    )
  }

  /**
   * Reads a repo's project role files again, each with the drawing next to
   * it (#534), and announces a change.
   */
  async read(path: string): Promise<void> {
    if (this.options.skillsDir !== undefined) {
      this.shipped ??= readShippedSkills(this.options.skillsDir)
      this.shippedNow = await this.shipped
    }
    const folder = join(path, PROJECT_ROLES_FOLDER)
    const texts = await Promise.all(
      (await readRoleFiles(folder)).map(async ({ file, text }) => {
        const drawing = drawingFile(file)
        return {
          file,
          text,
          drawing: readDrawing(await readDrawingFile(join(folder, drawing)), drawing)
        }
      })
    )
    const repo = this.repos.get(path)
    const read = JSON.stringify(texts)
    if (!repo || read === repo.read) return
    repo.read = read
    repo.files = texts.map(({ file, text, drawing }) => {
      const where = `${PROJECT_ROLES_FOLDER}/${file}`
      return {
        file: where,
        parsed: parseProjectRoleFile(text, whereIs(where, repo.folder)),
        drawing
      }
    })
    this.options.onChange?.()
  }

  /** Stops watching every repo. */
  stop(): void {
    for (const repo of this.repos.values()) repo.stop()
    this.repos.clear()
    this.projects.clear()
  }
}
