// Project roles (#533): role files in a repo of a project, at
// .hecaton/roles/<name>.md, each a variant of the built-in role at its step
// (docs/wiki/role-files.md). They are read from each repo's own folder, never a
// team's checkout, again after a change and every few seconds, as your roles
// folder is. Only their own project has them. A project can also load a role
// file from anywhere on this Mac, as a role pack (#600): only that project has
// it, and it is read from its file as it is, again after a change.

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, sep } from 'node:path'
import type { RolePack } from '../../shared/projects'
import { fileExists } from '../platform/files'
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

/**
 * A project, as its project roles are read: its id and its repos, in its
 * order, and the paths of the role files it loaded (#600).
 */
export interface RoleProject {
  id: string
  repos: readonly RoleRepo[]
  packs?: readonly string[]
}

/**
 * The folder whose own skills, in its `.claude/skills/`, a session of this
 * role is given (#538): the repo a project role comes from, found among the
 * project's repos by its folder's name, so the path is the project's and
 * never one from a role file. A role pack's (#600) is the folder found above
 * its file when it was read (`skillsFolderAbove`). Claude Code offers the
 * skills in a folder's `.claude/skills/` only to a session that starts in
 * that folder, and every session of a project starts in its base folder
 * (docs/wiki/claude-code-plugins.md). Null for a role that is not a project
 * role or a pack, for a repo the project no longer has, for a pack with no
 * such folder, and for the base folder, whose skills Claude Code finds
 * itself. Pure.
 */
export function roleSkillsRepo(
  role: Pick<LoadedRole, 'repo' | 'pack'> | undefined,
  project: { baseFolder: string; repos?: readonly RoleRepo[] }
): string | null {
  const repo = role?.repo
  const folder = role?.pack
    ? role.pack.skillsFolder
    : (project.repos?.find((candidate) => repo !== undefined && candidate.folder === repo)?.path ??
      null)
  return folder === project.baseFolder ? null : folder
}

/**
 * The folder whose `.claude/skills/` a role pack's sessions get (#600): the
 * nearest above its file that has one, in a git repo or not, stopping before
 * the home folder, whose `~/.claude/skills` reaches every session already.
 * Null for none: the pack then has the skills of the built-in role at its
 * step and yours alone.
 */
export async function skillsFolderAbove(
  file: string,
  home: string,
  exists: (path: string) => Promise<boolean> = fileExists
): Promise<string | null> {
  for (let folder = dirname(file); folder !== home; folder = dirname(folder)) {
    if (await exists(join(folder, '.claude', 'skills'))) return folder
    if (dirname(folder) === folder) return null
  }
  return null
}

/** A role pack's path as its row shows it (#600): with the home folder as `~`. Pure. */
export function homeShown(path: string, home: string): string {
  if (path === home) return '~'
  return path.startsWith(`${home}${sep}`) ? `~${path.slice(home.length)}` : path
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
  where: { folder?: string; file: string }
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
    ...(where.folder !== undefined ? { repo: where.folder } : {})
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

/** A role pack a project loaded that cannot run (#600), with its path as its row shows it, and why. */
export interface BrokenPack extends RolePack {
  shown: string
  reason: string
}

/**
 * A project's roles: the library's, its own project roles and the role packs
 * it loaded (#600), with the files that are not roles and the packs that
 * cannot run.
 */
export interface ProjectRoles extends LoadedRoles {
  brokenPacks: BrokenPack[]
}

/**
 * A role file a project loaded (#600), as last read: parsed, or null when it
 * is gone or cannot be read, with the drawing next to it, its path as its
 * row shows it, and the folder whose skills its sessions get.
 */
export interface PackText {
  parsed: ParsedProjectRole | null
  drawing: DrawingRead
  shown: string
  skillsFolder: string | null
}

/**
 * Reads a role file a project loaded (#600), in a project role's format, with
 * the drawing next to it (#534) and the folder above it whose skills its
 * sessions get.
 */
export async function readPackText(path: string, home: string): Promise<PackText> {
  const name = basename(path)
  const drawing = drawingFile(name)
  const text = await readFile(path, 'utf8').catch(() => null)
  return {
    parsed: text === null ? null : parseProjectRoleFile(text, name),
    drawing: readDrawing(await readDrawingFile(join(dirname(path), drawing)), drawing),
    shown: homeShown(path, home),
    skillsFolder: await skillsFolderAbove(path, home)
  }
}

/**
 * The role packs a project loaded (#600), each the role in its file as a
 * variant of the built-in role at its step, with its icon, where its row
 * says it comes from and its skills' folder, in the order loaded. A pack
 * whose file is gone or is not a valid project role, or whose name the
 * project has already, by a project role of its own or a pack loaded before
 * it, cannot run, and says why. A pack not read yet is left out. Pure.
 */
export function packRolesFrom(
  packs: readonly RolePack[],
  texts: ReadonlyMap<string, PackText>,
  library: readonly LoadedRole[],
  own: readonly Pick<LoadedRole, 'name'>[],
  shipped: ReadonlySet<string> | null
): { roles: LoadedRole[]; broken: BrokenPack[] } {
  const roles: LoadedRole[] = []
  const broken: BrokenPack[] = []
  for (const { path } of packs) {
    const text = texts.get(path)
    if (!text) continue
    const why = (reason: string): void => void broken.push({ path, shown: text.shown, reason })
    if (text.parsed === null) {
      why('The file is gone, or cannot be read.')
      continue
    }
    if (!text.parsed.ok) {
      why(text.parsed.error)
      continue
    }
    const role = text.parsed.role
    const base = library.find(
      (candidate) => candidate.source === 'built-in' && candidate.step === role.step
    )
    if (!base) {
      why(`No built-in role at the ${role.step} step is loaded for it to be a variant of.`)
      continue
    }
    const broke =
      projectRuleBroken(role, base, library) ??
      (shipped ? shippedSkillProblem(role.skills, shipped) : null)
    if (broke !== null) why(broke)
    else if (own.some((candidate) => candidate.name === role.name)) {
      why(`This project has a project role of its own named "${role.name}".`)
    } else if (roles.some((candidate) => candidate.name === role.name)) {
      why(`Another role this project loaded is named "${role.name}".`)
    } else {
      roles.push({
        ...variantRole(role, base, { file: path }),
        icon: text.drawing,
        pack: { shown: text.shown, skillsFolder: text.skillsFolder }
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
  /** The home folder, above which a role pack's skills are not looked for (#600). */
  homeDir?: string
}

interface WatchedRepo {
  folder: string
  /** The files as last read, to tell a change. */
  read: string
  files: ProjectRoleText[]
  stop(): void
}

interface WatchedPack {
  /** The file as last read; undefined until its first read ends. */
  text: PackText | undefined
  stop(): void
}

/**
 * Each project's roles (#533): the library's, then its own from the
 * `.hecaton/roles/` folder of each of its repos, then the role files it
 * loaded from anywhere, as role packs (#600). Each repo's folder, and the
 * folder of each loaded file, is watched, with a poll, and read again after a
 * change, so a change to a pack reaches every project that loaded it.
 */
export class ProjectRoleLibrary {
  /** Each project followed, by its id, with its repos. */
  private projects = new Map<string, RoleProject>()
  /** Each repo followed, by its path. */
  private readonly repos = new Map<string, WatchedRepo>()
  /** Each role file a project loaded, by its path (#600). */
  private readonly packs = new Map<string, WatchedPack>()
  /** Role files loaded in a project's settings and not saved yet, as last read, by path (#600). */
  private readonly picked = new Map<string, PackText>()
  /** The app's skills ship with it, so they are read once. */
  private shipped: Promise<ReadonlySet<string> | null> | undefined
  private shippedNow: ReadonlySet<string> | null = null

  constructor(private readonly options: ProjectRoleLibraryOptions) {}

  /**
   * Follows these projects' repos and the role files they loaded (#600): one
   * not followed yet is read now and watched, and one no project has any
   * more is let go. A change to which repos a project has is announced, since
   * its roles change with them.
   */
  watch(projects: readonly RoleProject[]): void {
    const before = JSON.stringify([...this.projects])
    this.projects = new Map(projects.map(({ id, repos }) => [id, { id, repos: [...repos] }]))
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
    this.followPacks(new Set(projects.flatMap((project) => project.packs ?? [])))
    if (JSON.stringify([...this.projects]) !== before) this.options.onChange?.()
  }

  /** Follows these role files (#600), each by the folder it is in, and lets the others go. */
  private followPacks(wanted: ReadonlySet<string>): void {
    for (const [path, pack] of this.packs) {
      if (wanted.has(path)) continue
      pack.stop()
      this.packs.delete(path)
    }
    for (const path of wanted) {
      if (this.packs.has(path)) continue
      const pack: WatchedPack = { text: undefined, stop: () => {} }
      this.packs.set(path, pack)
      pack.stop = watchFolder(dirname(path), () => void this.readPack(path), {
        debounceMs: this.options.debounceMs ?? 100,
        pollMs: this.options.pollMs ?? 5_000
      })
      void this.readPack(path)
    }
  }

  /**
   * The roles a project has: every role in the library, then its own, then
   * the role files it loaded (#600), with the files that are not roles and
   * the packs that cannot run. A pack is read from its file as it is, or, in
   * the settings before it is saved, as `load` read it.
   */
  rolesOf(projectId: string, packs: readonly RolePack[] = []): ProjectRoles {
    const library = this.options.library()
    const own = this.ownRoles(projectId, library.roles)
    const texts = new Map<string, PackText>()
    for (const { path } of packs) {
      const text = this.packs.get(path)?.text ?? this.picked.get(path)
      if (text) texts.set(path, text)
    }
    const loaded = packRolesFrom(packs, texts, library.roles, own.roles, this.shippedNow)
    return {
      roles: [...library.roles, ...own.roles, ...loaded.roles],
      invalid: [...library.invalid, ...own.invalid],
      brokenPacks: loaded.broken
    }
  }

  /**
   * Reads the role files loaded in a project's settings (#600) that are not
   * followed and read yet, such as one picked and not saved, so `rolesOf`
   * has them.
   */
  async load(paths: readonly string[]): Promise<void> {
    await this.readShipped()
    await Promise.all(
      paths
        .filter((path) => this.packs.get(path)?.text === undefined)
        .map(async (path) => void this.picked.set(path, await readPackText(path, this.home)))
    )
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
    await this.readShipped()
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

  /** Reads a role file a project loaded again (#600), and announces a change. */
  private async readPack(path: string): Promise<void> {
    await this.readShipped()
    const text = await readPackText(path, this.home)
    const pack = this.packs.get(path)
    if (!pack || JSON.stringify(text) === JSON.stringify(pack.text)) return
    pack.text = text
    this.options.onChange?.()
  }

  /** The app's skills, read once, for the check of a role that names one. */
  private async readShipped(): Promise<void> {
    if (this.options.skillsDir === undefined) return
    this.shipped ??= readShippedSkills(this.options.skillsDir)
    this.shippedNow = await this.shipped
  }

  private get home(): string {
    return this.options.homeDir ?? homedir()
  }

  /** Stops watching every repo and every loaded role file. */
  stop(): void {
    for (const repo of this.repos.values()) repo.stop()
    for (const pack of this.packs.values()) pack.stop()
    this.repos.clear()
    this.packs.clear()
    this.picked.clear()
    this.projects.clear()
  }
}
