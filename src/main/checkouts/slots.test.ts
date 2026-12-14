// Each test runs many git commands, so it takes the longer timeout of the git
// tag, which says why in vitest.config.mts (#177).
// @module-tag git

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createRepoWithOrigin,
  git,
  tempFolder,
  type RepoWithOrigin
} from '../../../test/helpers/git'
import type { Repo } from '../../shared/projects'
import { DirtyCheckoutError, DivergedBranchError, SlotLimitError, SlotManager } from './slots'

let base: { path: string; cleanup(): void }
let origin: RepoWithOrigin
let repo: Repo
let file: string
const alive = new Set<string>()
const isTeamAlive = (team: string) => alive.has(team)

beforeEach(() => {
  base = tempFolder('hecaton-slots-')
  origin = createRepoWithOrigin(base.path)
  repo = { path: origin.work, folder: 'work', owner: 'o', name: 'work', defaultBranch: 'main' }
  file = join(base.path, 'data', 'slots', 'p.json')
  alive.clear()
})
afterEach(() => base.cleanup())

function manager(): SlotManager {
  return new SlotManager({ file })
}

describe('SlotManager', () => {
  it('creates a worktree slot when first needed, and excludes the worktrees folder', async () => {
    alive.add('team-1')
    const slot = await manager().acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    expect(slot).toEqual({
      id: 'hecaton-1',
      kind: 'worktree',
      path: join(repo.path, '.claude', 'worktrees', 'hecaton-1'),
      heldBy: 'team-1',
      branch: null
    })
    expect(existsSync(join(slot.path, 'README.md'))).toBe(true)
    expect(readFileSync(join(repo.path, '.git', 'info', 'exclude'), 'utf8')).toContain(
      '.claude/worktrees/\n'
    )
    expect(git(repo.path, 'status', '--porcelain')).toBe('')
  })

  it('reuses a released worktree instead of making another, and keeps the registry', async () => {
    alive.add('team-1').add('team-2')
    const first = manager()
    const slot = await first.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    await first.release(slot, repo, { mergedHead: null })

    // A new manager reads the same registry, as after a restart.
    const second = manager()
    const again = await second.acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    expect(again.id).toBe('hecaton-1')
    expect(await second.slots(repo)).toHaveLength(1)
  })

  it('prepares a worktree for an issue twice: ignored files survive, untracked files go', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    expect(await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })).toEqual({
      branch: 'hecaton/12-mirror-figure',
      continued: false
    })
    expect(git(slot.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('hecaton/12-mirror-figure')

    writeFileSync(join(slot.path, 'build.log'), 'cache')
    writeFileSync(join(slot.path, 'stray.txt'), 'left behind')
    writeFileSync(join(slot.path, 'README.md'), 'edited and not committed')
    origin.pushToOrigin('NEW.md', 'from origin')

    await slots.prepare(slot, repo, { number: 13, title: 'Next issue' })
    expect(git(slot.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('hecaton/13-next-issue')
    expect(existsSync(join(slot.path, 'build.log'))).toBe(true)
    expect(existsSync(join(slot.path, 'stray.txt'))).toBe(false)
    expect(readFileSync(join(slot.path, 'README.md'), 'utf8')).toBe('# Test\n')
    // Branched from the default branch on origin, after a fetch.
    expect(existsSync(join(slot.path, 'NEW.md'))).toBe(true)
  })

  it('refuses the main checkout when it has uncommitted changes, and lists them', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({ repo, team: 'team-1', kind: 'main', limit: 1, isTeamAlive })
    expect(slot).toMatchObject({ id: 'main', kind: 'main', path: repo.path })
    writeFileSync(join(repo.path, 'README.md'), 'my unsaved work')
    writeFileSync(join(repo.path, 'notes.txt'), 'new')

    const error = await slots
      .prepare(slot, repo, { number: 3, title: 'X' })
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(DirtyCheckoutError)
    expect((error as DirtyCheckoutError).changes).toEqual([' M README.md', '?? notes.txt'])
    expect((error as Error).message).toContain('has uncommitted changes')
    expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
    expect(readFileSync(join(repo.path, 'README.md'), 'utf8')).toBe('my unsaved work')
  })

  it('releases a worktree detached on the default branch, and deletes the issue branch', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    const { branch } = await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })
    writeFileSync(join(slot.path, 'feature.txt'), 'work')
    git(slot.path, 'add', 'feature.txt')
    git(slot.path, 'commit', '--quiet', '-m', 'Work')
    const head = git(slot.path, 'rev-parse', 'HEAD')
    origin.pushToOrigin('AFTER.md', 'merged')

    expect(await slots.release(slot, repo, { mergedHead: head })).toEqual({ branch, deleted: true })
    expect(git(slot.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD')
    expect(git(slot.path, 'rev-parse', 'HEAD')).toBe(git(repo.path, 'rev-parse', 'origin/main'))
    expect(git(repo.path, 'branch', '--list', 'hecaton/*')).toBe('')
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
  })

  it('releases the main checkout back to the default branch, fast-forwarded', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({ repo, team: 'team-1', kind: 'main', limit: 1, isTeamAlive })
    const { branch } = await slots.prepare(slot, repo, { number: 4, title: 'Main slot' })
    const head = git(repo.path, 'rev-parse', branch)
    origin.pushToOrigin('MERGED.md', 'merged')

    await slots.release(slot, repo, { mergedHead: head })
    expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
    expect(existsSync(join(repo.path, 'MERGED.md'))).toBe(true)
    expect(git(repo.path, 'branch', '--list', 'hecaton/*')).toBe('')
  })

  it('never has more slots than the limit, and one team per slot', async () => {
    alive.add('team-1').add('team-2').add('team-3')
    const slots = manager()
    const a = await slots.acquire({ repo, team: 'team-1', kind: 'worktree', limit: 2, isTeamAlive })
    const b = await slots.acquire({ repo, team: 'team-2', kind: 'worktree', limit: 2, isTeamAlive })
    expect(new Set([a.id, b.id])).toEqual(new Set(['hecaton-1', 'hecaton-2']))
    await expect(
      slots.acquire({ repo, team: 'team-3', kind: 'worktree', limit: 2, isTeamAlive })
    ).rejects.toBeInstanceOf(SlotLimitError)
    // The main checkout counts toward the limit too.
    await expect(
      slots.acquire({ repo, team: 'team-3', kind: 'main', limit: 2, isTeamAlive })
    ).rejects.toThrow('All 2 checkout slots')
  })

  it('creates one worktree each when teams ask at the same moment', async () => {
    alive.add('team-1').add('team-2')
    const slots = manager()
    const [a, b] = await Promise.all([
      slots.acquire({ repo, team: 'team-1', kind: 'worktree', limit: 2, isTeamAlive }),
      slots.acquire({ repo, team: 'team-2', kind: 'worktree', limit: 2, isTeamAlive })
    ])
    expect(a?.id).not.toBe(b?.id)
  })

  it('takes back a slot held by a team that no longer exists', async () => {
    alive.add('team-1')
    const slots = manager()
    await slots.acquire({ repo, team: 'team-1', kind: 'worktree', limit: 1, isTeamAlive })
    alive.delete('team-1')
    alive.add('team-2')

    // Either when a team needs it...
    const taken = await slots.acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    expect(taken).toMatchObject({ id: 'hecaton-1', heldBy: 'team-2' })

    // ...or all at once.
    alive.delete('team-2')
    expect(await slots.reclaim(isTeamAlive)).toMatchObject([{ id: 'hecaton-1', heldBy: null }])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null }])
  })

  it('frees a worktree by detaching it, leaving its files, changes and branch', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    await slots.prepare(slot, repo, { number: 3, title: 'X' })
    writeFileSync(join(slot.path, 'work.txt'), 'not committed')

    await slots.free(slot, repo)
    expect(git(slot.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD')
    expect(readFileSync(join(slot.path, 'work.txt'), 'utf8')).toBe('not committed')
    expect(git(repo.path, 'branch', '--list', 'hecaton/3-x')).toContain('hecaton/3-x')
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
  })

  describe('starting an issue again (decided on #64)', () => {
    const acquire = (slots: SlotManager, team: string) => {
      alive.add(team)
      return slots.acquire({ repo, team, kind: 'worktree', limit: 2, isTeamAlive })
    }
    const commit = (cwd: string, file: string): string => {
      writeFileSync(join(cwd, file), file)
      git(cwd, 'add', file)
      git(cwd, 'commit', '--quiet', '-m', file)
      return git(cwd, 'rev-parse', 'HEAD')
    }

    it('continues a kept local branch with commits not on origin, as it is', async () => {
      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      const { branch } = await slots.prepare(slot, repo, { number: 3, title: 'X' })
      const tip = commit(slot.path, 'not-pushed.txt')
      await slots.free(slot, repo)

      // The same issue again, in another worktree: another team has the first one now.
      await acquire(slots, 'team-3')
      const again = await acquire(slots, 'team-2')
      expect(again.id).not.toBe(slot.id)
      expect(await slots.prepare(again, repo, { number: 3, title: 'X' })).toEqual({
        branch,
        continued: true
      })
      expect(git(again.path, 'rev-parse', 'HEAD')).toBe(tip)
      expect(git(again.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe(branch)
    })

    it("checks out a branch that is only on origin at origin's tip", async () => {
      git(repo.path, 'checkout', '--quiet', '-b', 'hecaton/9-x')
      const tip = commit(repo.path, 'pushed.txt')
      git(repo.path, 'push', '--quiet', 'origin', 'hecaton/9-x')
      git(repo.path, 'checkout', '--quiet', 'main')
      git(repo.path, 'branch', '--quiet', '-D', 'hecaton/9-x')

      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      expect(await slots.prepare(slot, repo, { number: 9, title: 'X' })).toEqual({
        branch: 'hecaton/9-x',
        continued: true
      })
      expect(git(slot.path, 'rev-parse', 'HEAD')).toBe(tip)
    })

    it("moves a local branch that is behind origin up to origin's tip", async () => {
      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      const { branch } = await slots.prepare(slot, repo, { number: 4, title: 'X' })
      commit(slot.path, 'one.txt')
      git(slot.path, 'push', '--quiet', 'origin', branch)
      const tip = commit(slot.path, 'two.txt')
      git(slot.path, 'push', '--quiet', 'origin', branch)
      git(slot.path, 'reset', '--quiet', '--hard', 'HEAD~1')
      await slots.free(slot, repo)

      const again = await acquire(slots, 'team-2')
      await slots.prepare(again, repo, { number: 4, title: 'X' })
      expect(git(again.path, 'rev-parse', 'HEAD')).toBe(tip)
    })

    it('refuses a branch that moved on both sides, names it, and changes nothing', async () => {
      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      const { branch } = await slots.prepare(slot, repo, { number: 5, title: 'X' })
      commit(slot.path, 'shared.txt')
      git(slot.path, 'push', '--quiet', 'origin', branch)
      commit(slot.path, 'remote-only.txt')
      git(slot.path, 'push', '--quiet', 'origin', branch)
      git(slot.path, 'reset', '--quiet', '--hard', 'HEAD~1')
      const local = commit(slot.path, 'local-only.txt')
      await slots.free(slot, repo)

      const again = await acquire(slots, 'team-2')
      const error = await slots
        .prepare(again, repo, { number: 5, title: 'X' })
        .catch((reason: unknown) => reason)
      expect(error).toBeInstanceOf(DivergedBranchError)
      expect((error as Error).message).toBe(
        `The branch ${branch} has diverged: 1 commit here is not on origin, and 1 commit on origin is not here. The app will not pick one side. Bring them together, then start again.`
      )
      expect(git(repo.path, 'rev-parse', branch)).toBe(local)
    })

    it('does not continue a branch that was deleted on GitHub, from its stale origin ref', async () => {
      git(repo.path, 'checkout', '--quiet', '-b', 'hecaton/10-x')
      commit(repo.path, 'merged.txt')
      git(repo.path, 'push', '--quiet', 'origin', 'hecaton/10-x')
      git(repo.path, 'checkout', '--quiet', 'main')
      git(repo.path, 'branch', '--quiet', '-D', 'hecaton/10-x')
      // Merged and deleted on GitHub; the origin/ ref stays here until a pruning fetch.
      git(origin.origin, 'branch', '--quiet', '-D', 'hecaton/10-x')
      expect(git(repo.path, 'branch', '--remotes', '--list', 'origin/hecaton/10-x')).toContain(
        'hecaton/10-x'
      )

      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      expect(await slots.prepare(slot, repo, { number: 10, title: 'X' })).toEqual({
        branch: 'hecaton/10-x',
        continued: false
      })
      expect(git(slot.path, 'rev-parse', 'HEAD')).toBe(git(repo.path, 'rev-parse', 'origin/main'))
    })

    it('branches from the default branch when there is no branch yet', async () => {
      const slots = manager()
      const slot = await acquire(slots, 'team-1')
      expect(await slots.prepare(slot, repo, { number: 6, title: 'Y' })).toEqual({
        branch: 'hecaton/6-y',
        continued: false
      })
      expect(git(slot.path, 'rev-parse', 'HEAD')).toBe(git(repo.path, 'rev-parse', 'origin/main'))
    })
  })

  it('keeps the issue branch when it has work the merged pull request did not have', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    const { branch } = await slots.prepare(slot, repo, { number: 5, title: 'X' })
    const commit = (name: string): string => {
      writeFileSync(join(slot.path, name), name)
      git(slot.path, 'add', name)
      git(slot.path, 'commit', '--quiet', '-m', name)
      return git(slot.path, 'rev-parse', 'HEAD')
    }
    const merged = commit('a.txt')
    commit('b.txt')

    expect(await slots.release(slot, repo, { mergedHead: merged })).toEqual({
      branch,
      deleted: false
    })
    expect(git(repo.path, 'log', '--format=%s', '-1', branch)).toBe('b.txt')
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
  })

  it('keeps the issue branch when the merged commit is not known here, or not given', async () => {
    alive.add('team-1').add('team-2')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    const { branch } = await slots.prepare(slot, repo, { number: 6, title: 'Y' })
    expect(
      await slots.release(slot, repo, { mergedHead: 'abc1234567890abcdef1234567890abcdef12345' })
    ).toEqual({ branch, deleted: false })
    expect(git(repo.path, 'branch', '--list', branch)).toContain(branch)

    const again = await slots.acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 1,
      isTeamAlive
    })
    const { branch: other } = await slots.prepare(again, repo, { number: 7, title: 'Z' })
    expect(await slots.release(again, repo, { mergedHead: null })).toEqual({
      branch: other,
      deleted: false
    })
  })

  it('sets an unreadable registry aside and says so, rather than replacing it', async () => {
    mkdirSync(join(base.path, 'data', 'slots'), { recursive: true })
    writeFileSync(file, '{ not json')
    const reports: string[] = []
    const slots = new SlotManager({ file, report: (message) => reports.push(message) })
    alive.add('team-1')
    await slots.acquire({ repo, team: 'team-1', kind: 'worktree', limit: 1, isTeamAlive })
    expect(reports).toEqual([
      expect.stringMatching(/^p\.json could not be read\. It was moved to .*p\.json\.broken-\d+\.$/)
    ])
    const aside = readdirSync(join(base.path, 'data', 'slots')).filter((name) =>
      name.includes('.broken-')
    )
    expect(aside).toHaveLength(1)
    expect(readFileSync(join(base.path, 'data', 'slots', aside[0] ?? ''), 'utf8')).toBe(
      '{ not json'
    )
  })

  it('never reuses a worktree folder already on disk, as after the registry was lost', async () => {
    alive.add('team-1').add('team-2')
    const first = await manager().acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    writeFileSync(join(first.path, 'left.txt'), 'work from before')
    rmSync(file)
    const slot = await manager().acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    expect(slot.id).toBe('hecaton-2')
    expect(readFileSync(join(first.path, 'left.txt'), 'utf8')).toBe('work from before')
  })

  it('detaches a reclaimed worktree, so another worktree can check its branch out', async () => {
    alive.add('team-1')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    const { branch } = await slots.prepare(slot, repo, { number: 8, title: 'Reclaim' })
    alive.delete('team-1')
    expect(await slots.reclaim(isTeamAlive)).toMatchObject([{ id: 'hecaton-1', heldBy: null }])
    expect(git(slot.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD')

    alive.add('team-2')
    const other = await slots.acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    const second = await slots.acquire({
      repo,
      team: 'team-3',
      kind: 'worktree',
      limit: 2,
      isTeamAlive: () => true
    })
    const target = other.id === 'hecaton-1' ? second : other
    git(target.path, 'checkout', '--quiet', branch)
    expect(git(target.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe(branch)
  })

  describe('a worktree slot whose folder is gone (#187)', () => {
    // The ways a worktree goes away outside the app.
    const removals: [string, (path: string) => void][] = [
      ['removed with git worktree remove', (path) => git(repo.path, 'worktree', 'remove', path)],
      [
        'deleted with rm -rf, still listed by git',
        (path) => {
          rmSync(path, { recursive: true, force: true })
          expect(git(repo.path, 'worktree', 'list', '--porcelain')).toContain(`worktree ${path}\n`)
        }
      ],
      [
        'emptied, with the folder left',
        (path) => {
          rmSync(path, { recursive: true, force: true })
          mkdirSync(path)
        }
      ]
    ]

    it.each(removals)('is created again at the same path when %s', async (_how, remove) => {
      alive.add('team-1').add('team-2')
      const slots = manager()
      const slot = await slots.acquire({
        repo,
        team: 'team-1',
        kind: 'worktree',
        limit: 1,
        isTeamAlive
      })
      await slots.prepare(slot, repo, { number: 1, title: 'First' })
      await slots.release(slot, repo, { mergedHead: null })
      remove(slot.path)
      expect(existsSync(join(slot.path, '.git'))).toBe(false)
      origin.pushToOrigin('NEW.md', 'from origin')

      const again = await slots.acquire({
        repo,
        team: 'team-2',
        kind: 'worktree',
        limit: 1,
        isTeamAlive
      })
      expect(again).toMatchObject({ id: slot.id, path: slot.path })
      expect(await slots.prepare(again, repo, { number: 2, title: 'Second' })).toEqual({
        branch: 'hecaton/2-second',
        continued: false
      })
      // A worktree of its own, not a folder inside the repo's checkout.
      expect(git(again.path, 'rev-parse', '--show-toplevel')).toBe(again.path)
      expect(git(again.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('hecaton/2-second')
      expect(existsSync(join(again.path, 'NEW.md'))).toBe(true)
      expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
      expect(git(repo.path, 'status', '--porcelain')).toBe('')
      expect(await slots.slots(repo)).toEqual([
        {
          id: 'hecaton-1',
          kind: 'worktree',
          path: slot.path,
          heldBy: 'team-2',
          branch: 'hecaton/2-second'
        }
      ])
    })

    it.each(removals)(
      'is released when %s: the slot is freed and the merged branch deleted',
      async (_how, remove) => {
        alive.add('team-1')
        const slots = manager()
        const slot = await slots.acquire({
          repo,
          team: 'team-1',
          kind: 'worktree',
          limit: 1,
          isTeamAlive
        })
        const { branch } = await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })
        writeFileSync(join(slot.path, 'feature.txt'), 'work')
        git(slot.path, 'add', 'feature.txt')
        git(slot.path, 'commit', '--quiet', '-m', 'Work')
        const head = git(slot.path, 'rev-parse', 'HEAD')
        remove(slot.path)

        expect(await slots.release(slot, repo, { mergedHead: head })).toEqual({
          branch,
          deleted: true
        })
        expect(git(repo.path, 'branch', '--list', 'hecaton/*')).toBe('')
        expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
      }
    )

    describe("with files left but its .git file lost, so git would find the repo's own checkout", () => {
      // For example an rm -rf stopped partway through a large node_modules.
      const loseGitFile = (path: string) => rmSync(join(path, '.git'))
      const editMainCheckout = () => writeFileSync(join(repo.path, 'README.md'), 'my unsaved work')
      const expectMainCheckoutUntouched = () => {
        expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
        expect(readFileSync(join(repo.path, 'README.md'), 'utf8')).toBe('my unsaved work')
      }

      it('fails to prepare it, and leaves its files and the main checkout as they are', async () => {
        alive.add('team-1').add('team-2')
        const slots = manager()
        const slot = await slots.acquire({
          repo,
          team: 'team-1',
          kind: 'worktree',
          limit: 1,
          isTeamAlive
        })
        await slots.prepare(slot, repo, { number: 1, title: 'First' })
        await slots.release(slot, repo, { mergedHead: null })
        loseGitFile(slot.path)
        editMainCheckout()

        const again = await slots.acquire({
          repo,
          team: 'team-2',
          kind: 'worktree',
          limit: 1,
          isTeamAlive
        })
        await expect(slots.prepare(again, repo, { number: 2, title: 'Second' })).rejects.toThrow(
          'already exists'
        )
        expectMainCheckoutUntouched()
        expect(readFileSync(join(slot.path, 'README.md'), 'utf8')).toBe('# Test\n')
      })

      it('releases it without touching the main checkout, and deletes the merged branch', async () => {
        alive.add('team-1')
        const slots = manager()
        const slot = await slots.acquire({
          repo,
          team: 'team-1',
          kind: 'worktree',
          limit: 1,
          isTeamAlive
        })
        const { branch } = await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })
        writeFileSync(join(slot.path, 'feature.txt'), 'work')
        git(slot.path, 'add', 'feature.txt')
        git(slot.path, 'commit', '--quiet', '-m', 'Work')
        const head = git(slot.path, 'rev-parse', 'HEAD')
        loseGitFile(slot.path)
        editMainCheckout()

        expect(await slots.release(slot, repo, { mergedHead: head })).toEqual({
          branch,
          deleted: true
        })
        expectMainCheckoutUntouched()
        expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
      })

      it('frees and reclaims it without touching the main checkout', async () => {
        alive.add('team-1')
        const slots = manager()
        const acquire = () =>
          slots.acquire({ repo, team: 'team-1', kind: 'worktree', limit: 1, isTeamAlive })
        const slot = await acquire()
        await slots.prepare(slot, repo, { number: 3, title: 'X' })
        loseGitFile(slot.path)
        editMainCheckout()

        await slots.free(slot, repo)
        expectMainCheckoutUntouched()
        // Forgotten by git, so its branch is free for another worktree.
        expect(git(repo.path, 'worktree', 'list', '--porcelain')).not.toContain(
          `worktree ${slot.path}\n`
        )

        await acquire()
        alive.delete('team-1')
        expect(await slots.reclaim(isTeamAlive)).toMatchObject([{ id: 'hecaton-1', heldBy: null }])
        expectMainCheckoutUntouched()
      })
    })
  })
})
