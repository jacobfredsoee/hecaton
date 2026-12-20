// Auto queue (#430): docs/wiki/queue.md. With it on, a project's open issues
// that a team can take are queued without anyone pressing Start, each time
// its issue list is fetched: a Ready one as Start queues it, a Blocked one as
// Start when unblocked does. `autoQueuePlan` is the pure rule, and `AutoQueue`
// gathers what it reads and carries it out through PairService, whose
// requests decide() checks as it checks yours.

import type { IssueRow } from '../../shared/issues'
import type { ProjectSettings } from '../../shared/projects'
import type { Forge } from '../forge/forge'
import type { IssueGroups, IssueListService } from '../forge/issue-list'
import type { PairService } from './service'

export interface AutoQueueInput {
  /**
   * The project's issue list, before the label filter. An issue with a label
   * the project hides is not in it, so it is never queued.
   */
  groups: IssueGroups
  /** The labels auto queue leaves alone. */
  leaveAlone: readonly string[]
  /** The issues you took out of auto queue, by key: removed from the queue, or their team stopped. */
  takenOut: ReadonlySet<string>
  /** Whether the author of an issue in this repo, `owner/name`, can push to it. */
  canPush(repo: string, author: string): boolean
}

export interface AutoQueuePlan {
  /** The issues to queue, lowest number first. A blocked one waits for its blockers. */
  queue: { issueKey: string; whenUnblocked: boolean }[]
  /** Teams auto queue queued whose issue got a label it leaves alone, by id: they leave the queue. */
  leave: string[]
}

/**
 * What auto queue does with the list (#430). It queues an issue under Ready or
 * Blocked, which no team runs on, is queued for or clarifies, when:
 *
 * 1. it has no label auto queue leaves alone;
 * 2. no open pull request closes it;
 * 3. its author can push to the repo;
 * 4. you did not take it out;
 * 5. its last team lets it (`lastTeamLets`).
 *
 * A queued team of auto queue's that has not started leaves the queue once
 * its issue gets a label auto queue leaves alone. A team you queued stays.
 */
export function autoQueuePlan(input: AutoQueueInput): AutoQueuePlan {
  const leaveAlone = new Set(input.leaveAlone)
  const leftAlone = (row: IssueRow): boolean => row.labels.some((label) => leaveAlone.has(label))
  const queue = [
    ...input.groups.ready.map((row) => ({ row, whenUnblocked: false })),
    ...input.groups.blocked.map((row) => ({ row, whenUnblocked: true }))
  ]
    .filter(
      ({ row }) =>
        !leftAlone(row) &&
        row.pullRequest === null &&
        input.canPush(row.repo, row.author) &&
        !input.takenOut.has(row.key) &&
        lastTeamLets(row.pair)
    )
    // As the list sorts them (#241). The sort is stable.
    .sort((a, b) => a.row.number - b.row.number)
    .map(({ row, whenUnblocked }) => ({ issueKey: row.key, whenUnblocked }))
  const leave = input.groups.queued.flatMap((row) =>
    row.pair?.status === 'queued' && row.pair.autoQueued && leftAlone(row) ? [row.pair.id] : []
  )
  return { queue, leave }
}

/**
 * Whether an issue's last team lets auto queue take it: it has none, or a
 * planner clarified it (#206) and is done. One that failed needs you, one
 * that was stopped was stopped by you, and one that merged closes the issue.
 */
function lastTeamLets(pair: IssueRow['pair']): boolean {
  return pair === null || (pair.clarify && pair.status === 'done')
}

/** How long an answer to whether an author can push is kept before GitHub is asked again. */
const CAN_PUSH_RECHECK_MS = 10 * 60_000

export interface AutoQueueOptions {
  project(projectId: string): { settings: ProjectSettings } | null
  issues: Pick<IssueListService, 'groups' | 'settled' | 'detail'>
  pairs: Pick<PairService, 'records' | 'takenOut' | 'forgetTakenOut' | 'autoQueue' | 'leaveAlone'>
  forge: Pick<Forge, 'canPush'>
  now?: () => number
}

/** Runs auto queue on a project's list, one look at a time per project. */
export class AutoQueue {
  /** Whether an author can push, by `owner/name login`, and when GitHub said so. */
  private readonly pushers = new Map<string, { at: number; canPush: boolean }>()
  private readonly looking = new Set<string>()
  private readonly lookAgain = new Set<string>()

  constructor(private readonly options: AutoQueueOptions) {}

  /**
   * One look at the project's list, after it was fetched (#430). Nothing
   * happens while auto queue is off or the list is not settled. A look asked
   * for during another runs once that one is done. It never throws.
   */
  async run(projectId: string): Promise<void> {
    if (this.looking.has(projectId)) {
      this.lookAgain.add(projectId)
      return
    }
    this.looking.add(projectId)
    try {
      do {
        this.lookAgain.delete(projectId)
        await this.look(projectId).catch((error: unknown) => {
          console.error(`Auto queue in ${projectId} failed:`, error)
        })
      } while (this.lookAgain.has(projectId))
    } finally {
      this.looking.delete(projectId)
    }
  }

  private async look(projectId: string): Promise<void> {
    const settings = this.options.project(projectId)?.settings
    if (!settings?.autoQueue || !this.options.issues.settled(projectId)) return
    // Loaded first, so the list shows each issue's teams.
    await this.options.pairs.records(projectId)
    const groups = this.options.issues.groups(projectId)

    // A closed issue is forgotten: reopened, auto queue can take it again.
    const kept = await this.options.pairs.takenOut(projectId)
    const closed = kept.filter(
      (key) => this.options.issues.detail(projectId, key).state === 'closed'
    )
    if (closed.length > 0) await this.options.pairs.forgetTakenOut(projectId, closed)

    const input = {
      groups,
      leaveAlone: settings.autoQueueLeaveAlone,
      takenOut: new Set(kept)
    }
    // GitHub is asked only about the authors of issues every other rule lets through.
    const wanted = new Set(
      autoQueuePlan({ ...input, canPush: () => true }).queue.map((pick) => pick.issueKey)
    )
    const pushers = await this.canPush(
      [...groups.ready, ...groups.blocked].filter((row) => wanted.has(row.key))
    )
    const plan = autoQueuePlan({
      ...input,
      canPush: (repo, author) => pushers.get(`${repo} ${author}`) === true
    })
    // Asked for at once, so they are handled in one run, in this order: a
    // blocker queued first counts for the issue it blocks.
    await Promise.all([
      ...plan.leave.map((pairId) => this.options.pairs.leaveAlone(projectId, pairId)),
      ...plan.queue.map(({ issueKey, whenUnblocked }) =>
        this.options.pairs.autoQueue(projectId, issueKey, whenUnblocked)
      )
    ])
  }

  /**
   * Whether each row's author can push to its repo, by `owner/name login`.
   * An answer is kept for a while; one GitHub could not give is left out, so
   * the issue waits for the next look.
   */
  private async canPush(rows: readonly IssueRow[]): Promise<Map<string, boolean>> {
    const now = (this.options.now ?? Date.now)()
    const answers = new Map<string, boolean>()
    for (const { repo, author } of rows) {
      const key = `${repo} ${author}`
      if (answers.has(key)) continue
      const kept = this.pushers.get(key)
      if (kept && now - kept.at < CAN_PUSH_RECHECK_MS) {
        answers.set(key, kept.canPush)
        continue
      }
      const [owner = '', name = ''] = repo.split('/')
      try {
        const canPush = await this.options.forge.canPush({ owner, name }, author)
        this.pushers.set(key, { at: now, canPush })
        answers.set(key, canPush)
      } catch (error) {
        console.warn(`Could not tell whether ${author} can push to ${repo}:`, error)
      }
    }
    return answers
  }
}
