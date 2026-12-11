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
import { DirtyCheckoutError, SlotLimitError, SlotManager, UnpushedBranchError } from './slots'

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
    expect(await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })).toBe(
      'hecaton/12-mirror-figure'
    )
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
    const branch = await slots.prepare(slot, repo, { number: 12, title: 'Mirror figure' })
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
    const branch = await slots.prepare(slot, repo, { number: 4, title: 'Main slot' })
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

  it('refuses to branch anew over a kept issue branch with commits not on origin', async () => {
    alive.add('team-1').add('team-2')
    const slots = manager()
    const slot = await slots.acquire({
      repo,
      team: 'team-1',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    await slots.prepare(slot, repo, { number: 3, title: 'X' })
    writeFileSync(join(slot.path, 'feature.txt'), 'work')
    git(slot.path, 'add', 'feature.txt')
    git(slot.path, 'commit', '--quiet', '-m', 'Work not pushed')
    await slots.free(slot, repo)

    // The same issue again, in the same slot or another.
    const again = await slots.acquire({
      repo,
      team: 'team-2',
      kind: 'worktree',
      limit: 2,
      isTeamAlive
    })
    const error = await slots
      .prepare(again, repo, { number: 3, title: 'X' })
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(UnpushedBranchError)
    expect((error as Error).message).toBe(
      'The branch hecaton/3-x has 1 commit that is not on origin, so the app will not reset it. Push it, or delete it with git branch -D hecaton/3-x, then start again.'
    )
    expect(git(repo.path, 'log', '--format=%s', '-1', 'hecaton/3-x')).toBe('Work not pushed')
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
    const branch = await slots.prepare(slot, repo, { number: 5, title: 'X' })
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
    const branch = await slots.prepare(slot, repo, { number: 6, title: 'Y' })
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
    const other = await slots.prepare(again, repo, { number: 7, title: 'Z' })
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
    const branch = await slots.prepare(slot, repo, { number: 8, title: 'Reclaim' })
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
})
