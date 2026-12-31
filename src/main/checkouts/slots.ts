// Checkout slots: docs/wiki/checkout-slots.md. Every running team gets its own
// working copy, created only when needed and kept afterwards, and the repo's
// own checkout is never switched under unsaved work.

import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { errorMessage } from '../../shared/errors'
import type { Repo } from '../../shared/projects'
import { counted } from '../../shared/words'
import { CommandError, firstLine, run } from '../platform/exec'
import { fileExists, jsonFileWriter, readJsonOrSetAside } from '../platform/files'
import { isFullPath } from '../platform/full-paths'
import { issueBranch } from './branch'

export type SlotKind = 'worktree' | 'main'

const slotSchema = z.object({
  /** `main`, or `hecaton-<n>` for a worktree. */
  id: z.string(),
  kind: z.enum(['worktree', 'main']),
  path: z.string(),
  /** The team holding it, or null when free. */
  heldBy: z.string().nullable(),
  /** The issue branch prepared in it, while held. */
  branch: z.string().nullable()
})

export type Slot = z.infer<typeof slotSchema>

const registrySchema = z.object({
  version: z.literal(1),
  /** Slots by repo path. */
  repos: z.record(z.string(), z.array(slotSchema))
})

type Registry = z.infer<typeof registrySchema>

/** The repo already has as many slots as the project allows, all held. */
export class SlotLimitError extends Error {
  constructor(
    readonly repo: string,
    readonly limit: number
  ) {
    super(`All ${limit} checkout slots of ${repo} are in use.`)
    this.name = 'SlotLimitError'
  }
}

/** The issue branch moved on both here and on origin, so the app does not pick a side. */
export class DivergedBranchError extends Error {
  constructor(
    readonly branch: string,
    readonly ahead: number,
    readonly behind: number
  ) {
    super(
      `The branch ${branch} has diverged: ${counted(ahead, 'commit')} here ${ahead === 1 ? 'is' : 'are'} not on origin, and ${counted(behind, 'commit')} on origin ${behind === 1 ? 'is' : 'are'} not here. The app will not pick one side. Bring them together, then start again.`
    )
    this.name = 'DivergedBranchError'
  }
}

/** The repo's own checkout has changes, so it is not switched. */
export class DirtyCheckoutError extends Error {
  constructor(
    readonly repo: string,
    readonly changes: string[]
  ) {
    super(
      `${repo} has uncommitted changes, so the app will not switch it:\n${changes.map((line) => `  ${line}`).join('\n')}`
    )
    this.name = 'DirtyCheckoutError'
  }
}

/**
 * What releasing a worktree slot did to the repo's own folder (#578): it was
 * fast-forwarded to the merged default branch, or left as it is, because it
 * is on another branch (`null` when its HEAD is detached), has changes to
 * tracked files, or git refused, with the first line of git's error.
 */
export type FolderUpdate =
  | { updated: true }
  | { updated: false; reason: 'branch'; branch: string | null }
  | { updated: false; reason: 'changes' }
  | { updated: false; reason: 'refused'; error: string }

export interface AcquireOptions {
  repo: Repo
  /** The team that will use the slot. */
  team: string
  /** Chosen by the caller per team. The beta takes it from the project setting. */
  kind: SlotKind
  /** The project's `pairsAtOnce`. */
  limit: number
  /** Whether a team still exists. A slot held by one that does not is taken back. */
  isTeamAlive(team: string): boolean
}

export interface SlotManagerOptions {
  /** slots/<project>.json */
  file: string
  git?: (cwd: string, args: string[]) => Promise<string>
  /** Told when the registry could not be read and was set aside. */
  report?: (message: string) => void
}

const WORKTREES = join('.claude', 'worktrees')

export class SlotManager {
  private registry: Registry = { version: 1, repos: {} }
  private loaded = false
  private queue: Promise<unknown> = Promise.resolve()
  private readonly git: (cwd: string, args: string[]) => Promise<string>
  private readonly writeFile: (value: unknown) => Promise<void>

  constructor(private readonly options: SlotManagerOptions) {
    this.git = options.git ?? gitCommand
    this.writeFile = jsonFileWriter(options.file)
  }

  /** The slots of a repo, as recorded. */
  async slots(repo: Repo): Promise<Slot[]> {
    return this.serial(async () => structuredClone(this.registry.repos[repo.path] ?? []))
  }

  /**
   * Gives the team a slot of the kind asked for: a free one if there is one,
   * one held by a team that is gone, or a new worktree while under the limit.
   */
  async acquire(options: AcquireOptions): Promise<Slot> {
    return this.serial(async () => {
      const { repo, team, kind, limit } = options
      const slots = (this.registry.repos[repo.path] ??= [])
      const free = (slot: Slot): boolean =>
        slot.heldBy === null || slot.heldBy === team || !options.isTeamAlive(slot.heldBy)

      let slot = slots.find((candidate) => candidate.kind === kind && free(candidate))
      if (!slot && kind === 'main' && !slots.some((candidate) => candidate.kind === 'main')) {
        if (slots.length >= limit) throw new SlotLimitError(repo.path, limit)
        slot = { id: 'main', kind: 'main', path: repo.path, heldBy: null, branch: null }
        slots.push(slot)
      }
      if (!slot && kind === 'worktree') {
        if (slots.length >= limit) throw new SlotLimitError(repo.path, limit)
        slot = await this.createWorktree(repo, slots)
        slots.push(slot)
      }
      if (!slot) throw new SlotLimitError(repo.path, limit)

      slot.heldBy = team
      await this.save()
      return structuredClone(slot)
    })
  }

  /**
   * Gets a slot ready for an issue, on its branch (decided by Jacob on
   * 2026-12-12, #64). An existing branch is continued as it is, never reset:
   * local only, or ahead of origin, is checked out; only on origin, or behind
   * it, is checked out at origin's tip; moved on both sides is refused. With
   * no branch anywhere, it branches from the default branch. A worktree is the
   * app's own, so untracked files that are not ignored are removed and local
   * changes are dropped. A worktree slot that is not a worktree any more, for
   * example removed by hand, is created again at the same path first (#187);
   * one with files still in its folder fails instead, since they are not the
   * app's to change. The repo's own checkout is refused when it has any
   * change, and the error lists them.
   */
  async prepare(
    slot: Slot,
    repo: Repo,
    issue: { number: number; title: string }
  ): Promise<{ branch: string; continued: boolean }> {
    return this.serial(async () => {
      const branch = issueBranch(issue.number, issue.title)
      // --prune: a branch deleted on GitHub (after a merge) must not be
      // continued from the stale origin/ ref it left here.
      await this.git(repo.path, ['fetch', '--quiet', '--prune', 'origin'])
      const start = await this.startingPoint(repo, branch)
      if (slot.kind === 'worktree') {
        if (!(await isWorktree(slot.path))) {
          await this.forgetMissingWorktrees(repo.path)
          // Refused with "already exists" when files are left in the folder.
          await this.addWorktree(repo, slot.path)
        }
        await this.git(slot.path, ['clean', '--force', '-d', '--quiet'])
        await this.git(slot.path, ['checkout', '--quiet', '--force', '-B', branch, start.commit])
      } else {
        const changes = (await this.git(slot.path, ['status', '--porcelain']))
          .split('\n')
          .filter((line) => line.trim() !== '')
        if (changes.length > 0) throw new DirtyCheckoutError(repo.path, changes)
        await this.git(slot.path, ['checkout', '--quiet', '-B', branch, start.commit])
      }
      this.recorded(slot, repo).branch = branch
      await this.save()
      return { branch, continued: start.continued }
    })
  }

  /** Where the issue branch starts: its own work if it has any, else the default branch. */
  private async startingPoint(
    repo: Repo,
    branch: string
  ): Promise<{ commit: string; continued: boolean }> {
    const commitOf = (ref: string): Promise<string | null> =>
      this.git(repo.path, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).then(
        (sha) => sha || null,
        () => null
      )
    const local = await commitOf(`refs/heads/${branch}`)
    const remote = await commitOf(`refs/remotes/origin/${branch}`)
    if (!local && !remote) return { commit: `origin/${repo.defaultBranch}`, continued: false }
    if (!remote || local === remote) return { commit: local ?? '', continued: true }
    if (!local) return { commit: remote, continued: true }
    const count = async (range: string): Promise<number> =>
      Number(await this.git(repo.path, ['rev-list', '--count', range])) || 0
    const ahead = await count(`${remote}..${local}`)
    const behind = await count(`${local}..${remote}`)
    if (ahead > 0 && behind > 0) throw new DivergedBranchError(branch, ahead, behind)
    // Ahead: the local work is newer. Behind: origin's is, and nothing local is lost.
    return { commit: ahead > 0 ? local : remote, continued: true }
  }

  /**
   * Gives the slot back after a merge. A worktree is left detached on the
   * default branch, and the repo's own folder is fast-forwarded to it when it
   * safely can be (#578), which `folder` says; the repo's own checkout, as a
   * main slot, is switched to the default branch and fast-forwarded, and
   * `folder` is null. The issue branch is deleted only if everything on it
   * was merged: its tip is `mergedHead`, the merged pull request's head, or
   * comes before it. Otherwise it is kept, and the result says why. A worktree
   * slot that is not a worktree any more is not checked out; the next
   * `prepare` creates it again.
   */
  async release(
    slot: Slot,
    repo: Repo,
    { mergedHead }: { mergedHead: string | null }
  ): Promise<{ branch: string | null; deleted: boolean; folder: FolderUpdate | null }> {
    return this.serial(async () => {
      const recorded = this.recorded(slot, repo)
      const base = `origin/${repo.defaultBranch}`
      await this.git(repo.path, ['fetch', '--quiet', 'origin'])
      let folder: FolderUpdate | null = null
      if (slot.kind === 'worktree') {
        if (await isWorktree(slot.path)) {
          await this.git(slot.path, ['checkout', '--quiet', '--force', '--detach', base])
        } else {
          // git refuses to delete a branch still checked out in a worktree it
          // lists, even one whose folder was deleted.
          await this.forgetMissingWorktrees(repo.path)
        }
        folder = await this.fastForwardFolder(repo, base)
      } else {
        await this.git(slot.path, ['checkout', '--quiet', repo.defaultBranch])
        await this.git(slot.path, ['merge', '--quiet', '--ff-only', base])
      }
      const branch = recorded.branch
      let deleted = false
      if (branch && mergedHead && (await this.merged(repo, branch, mergedHead))) {
        await this.git(repo.path, ['branch', '--quiet', '-D', branch])
        deleted = true
      }
      recorded.branch = null
      recorded.heldBy = null
      await this.save()
      return { branch, deleted, folder }
    })
  }

  /**
   * Fast-forwards the repo's own folder to `base`, the default branch on
   * origin as just fetched, so a merged project role reaches every project
   * that has it without a pull (decided by Jacob on 2026-12-31, #578). Only
   * when the folder is on the default branch with no changes to tracked
   * files, untracked ones being fine, and only a fast-forward: never a merge
   * commit, a reset, a stash or a checkout. Otherwise, or when git refuses,
   * the folder is left as it is. It never fails the release.
   */
  private async fastForwardFolder(repo: Repo, base: string): Promise<FolderUpdate> {
    try {
      // Empty when HEAD is detached.
      const branch = await this.git(repo.path, ['branch', '--show-current'])
      if (branch !== repo.defaultBranch) {
        return { updated: false, reason: 'branch', branch: branch || null }
      }
      const changes = await this.git(repo.path, ['status', '--porcelain', '--untracked-files=no'])
      if (changes !== '') return { updated: false, reason: 'changes' }
      await this.git(repo.path, ['merge', '--quiet', '--ff-only', base])
      return { updated: true }
    } catch (error) {
      return { updated: false, reason: 'refused', error: gitError(error) }
    }
  }

  /** Whether everything on a local branch is in a commit: its tip is that commit or comes before it. */
  private async merged(repo: Repo, branch: string, commit: string): Promise<boolean> {
    if (!/^[0-9a-f]{7,40}$/i.test(commit)) return false
    // A commit that is not here at all (never fetched) answers no: the branch is kept.
    return this.git(repo.path, ['merge-base', '--is-ancestor', `refs/heads/${branch}`, commit])
      .then(() => true)
      .catch(() => false)
  }

  /**
   * Gives the slot back without resetting it: after a start that failed, or a
   * stop, whose branch may hold commits not pushed yet. A worktree's HEAD is
   * detached, with its files and changes left as they are, so another
   * worktree can check that branch out later. The main checkout is left
   * exactly as it is.
   */
  async free(slot: Slot, repo: Repo): Promise<void> {
    return this.serial(async () => {
      const recorded = this.recorded(slot, repo)
      if (recorded.kind === 'worktree') await this.detach(repo.path, recorded.path)
      recorded.heldBy = null
      recorded.branch = null
      await this.save()
    })
  }

  private async createWorktree(repo: Repo, slots: Slot[]): Promise<Slot> {
    const taken = new Set(slots.map((slot) => slot.id))
    // A folder already on disk is never reused, for example a worktree left
    // from before the registry was lost: its files are not the app's to change.
    const onDisk = (id: string): Promise<boolean> => fileExists(join(repo.path, WORKTREES, id))
    let n = 1
    while (taken.has(`hecaton-${n}`) || (await onDisk(`hecaton-${n}`))) n++
    const id = `hecaton-${n}`
    const path = join(repo.path, WORKTREES, id)
    await this.git(repo.path, ['fetch', '--quiet', 'origin'])
    await this.addWorktree(repo, path)
    return { id, kind: 'worktree', path, heldBy: null, branch: null }
  }

  /** Adds a worktree at `path`, detached on the default branch on origin as last fetched. */
  private async addWorktree(repo: Repo, path: string): Promise<void> {
    await this.excludeWorktrees(repo)
    await mkdir(dirname(path), { recursive: true })
    await this.git(repo.path, [
      'worktree',
      'add',
      '--quiet',
      '--detach',
      path,
      `origin/${repo.defaultBranch}`
    ])
  }

  /**
   * Makes git forget worktrees whose folder was deleted without
   * `git worktree remove`, so one can be added at that path again and the
   * branch it had checked out is free.
   */
  private async forgetMissingWorktrees(repoPath: string): Promise<void> {
    await this.git(repoPath, ['worktree', 'prune'])
  }

  /**
   * Detaches a worktree slot's HEAD, with its files and changes left as they
   * are, so another worktree can check its branch out later. One that is not a
   * worktree any more is forgotten instead, which frees its branch too. Neither
   * may fail a stop.
   */
  private async detach(repoPath: string, path: string): Promise<void> {
    if (await isWorktree(path)) {
      await this.git(path, ['checkout', '--quiet', '--detach']).catch(() => '')
    } else {
      await this.forgetMissingWorktrees(repoPath).catch(() => {})
    }
  }

  // `.claude/worktrees/` goes in the repo's local exclude file, which changes
  // nothing in the repo itself.
  private async excludeWorktrees(repo: Repo): Promise<void> {
    const gitDir = await this.git(repo.path, ['rev-parse', '--git-common-dir'])
    const exclude = excludeFile(repo.path, gitDir)
    const current = await readFile(exclude, 'utf8').catch(() => '')
    if (current.split('\n').some((line) => line.trim() === '.claude/worktrees/')) return
    await mkdir(join(exclude, '..'), { recursive: true })
    await appendFile(
      exclude,
      `${current === '' || current.endsWith('\n') ? '' : '\n'}.claude/worktrees/\n`
    )
  }

  private recorded(slot: Slot, repo: Repo): Slot {
    const recorded = this.registry.repos[repo.path]?.find((candidate) => candidate.id === slot.id)
    if (!recorded) throw new Error(`No slot ${slot.id} in ${repo.path}`)
    return recorded
  }

  // One operation at a time, so two teams never create the same worktree.
  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.queue.then(async () => {
      await this.load()
      return operation()
    })
    this.queue = next.catch(() => {})
    return next
  }

  /** No registry yet is an empty one. One that cannot be read is set aside and reported. */
  private async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    const registry = await readJsonOrSetAside(
      this.options.file,
      registrySchema,
      this.options.report ?? ((message) => console.warn(message))
    )
    if (registry) this.registry = registry
  }

  private async save(): Promise<void> {
    await this.writeFile(this.registry)
  }
}

/**
 * Whether a worktree slot's folder is still a worktree. Not whether the folder
 * exists: in a folder that lost its `.git` file, for example to an `rm -rf`
 * stopped partway, git finds the repo's own checkout above it and acts on that.
 */
function isWorktree(path: string): Promise<boolean> {
  return fileExists(join(path, '.git'))
}

async function gitCommand(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run('git', args, { cwd, timeoutMs: 120_000 })
    // Only the end: `status --porcelain` lines start with a meaningful space.
    return stdout.trimEnd()
  } catch (error) {
    if (error instanceof CommandError && error.kind === 'exited') {
      const stderr = firstLine(error.details.stderr ?? '')
      throw new Error(`git ${args[0]} failed in ${cwd}: ${stderr || error.message}`, {
        cause: error
      })
    }
    throw error
  }
}

/**
 * The first line of git's own error from `gitCommand`, after the `hint:`
 * lines git may print before it, such as for branches that diverged. Else
 * the error's message.
 */
function gitError(error: unknown): string {
  const cause = error instanceof Error ? error.cause : undefined
  const stderr = cause instanceof CommandError ? (cause.details.stderr ?? '') : ''
  const line = stderr
    .split('\n')
    .map((text) => text.trim())
    .find((text) => text !== '' && !text.startsWith('hint:'))
  return line ?? errorMessage(error)
}

/**
 * The repo's local exclude file, in the git dir that `git rev-parse
 * --git-common-dir` printed: a full path, which on Windows starts with a
 * drive such as `C:/` (#460), or a path relative to the repo.
 */
export function excludeFile(
  repoPath: string,
  gitDir: string,
  platform: NodeJS.Platform = process.platform
): string {
  return join(isFullPath(gitDir, platform) ? gitDir : join(repoPath, gitDir), 'info', 'exclude')
}
