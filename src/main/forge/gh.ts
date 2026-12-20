// The Forge on the `gh` command, through the platform module. Every call is
// an argument array, and every call that reads uses `--json`, but `canPush`,
// whose `gh api` prints JSON by itself; `merge` has none, as `gh pr merge`
// gives nothing back.

import { tmpdir } from 'node:os'
import { z } from 'zod'
import type { MergeMethod } from '../../shared/projects'
import { issueKey, parseIssueKey, type IssueKey } from '../../shared/issues'
import { errorMessage } from '../../shared/errors'
import { CommandError, firstLine, run, type RunOptions, type RunResult } from '../platform/exec'
import {
  ForgeError,
  OPEN_ISSUE_LIMIT,
  type CheckBucket,
  type ChecksSummary,
  type Forge,
  type ForgeIssue,
  type ForgePullRequest,
  type Pipeline,
  type PullRequestInfo,
  type RepoRef,
  type Review
} from './forge'

type Run = (command: string, args: readonly string[], options?: RunOptions) => Promise<RunResult>

const ISSUE_LIMIT = String(OPEN_ISSUE_LIMIT)
const PR_LIMIT = '200'

const issuesSchema = z.array(
  z.object({
    number: z.number(),
    title: z.string(),
    body: z.string().nullish(),
    labels: z.array(z.object({ name: z.string() })).nullish(),
    url: z.string(),
    updatedAt: z.string(),
    author: z.object({ login: z.string() }).nullish()
  })
)

const pullRequestsSchema = z.array(
  z.object({
    number: z.number(),
    headRefName: z.string(),
    url: z.string(),
    closingIssuesReferences: z
      .array(
        z.object({
          number: z.number(),
          repository: z.object({ name: z.string(), owner: z.object({ login: z.string() }) })
        })
      )
      .nullish()
  })
)

const issueStateSchema = z.object({ state: z.string() })

// GitHub's older word for a login's permission on a repo: maintain is write,
// and triage is read.
const permissionSchema = z.object({ permission: z.string() })

// A GitHub login. Anything else, such as a bot's `app/<name>`, is never put
// in a path for GitHub's API.
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/

const PR_FIELDS = ['number', 'state', 'headRefName', 'headRefOid', 'isDraft', 'mergeable', 'url']

const pullRequestSchema = z.object({
  number: z.number(),
  state: z.string(),
  headRefName: z.string(),
  headRefOid: z.string(),
  isDraft: z.boolean(),
  mergeable: z.string(),
  url: z.string()
})

const checksSchema = z.array(
  z.object({
    name: z.string(),
    bucket: z.string(),
    state: z.string(),
    workflow: z.string().nullish(),
    link: z.string().nullish()
  })
)

const reviewsSchema = z.object({
  reviews: z.array(
    z.object({
      author: z.object({ login: z.string() }).nullish(),
      state: z.string(),
      submittedAt: z.string().nullish(),
      commit: z.object({ oid: z.string() }).nullish()
    })
  )
})

const runsSchema = z.array(
  z.object({
    status: z.string(),
    conclusion: z.string().nullish(),
    headSha: z.string(),
    url: z.string()
  })
)

export class GhCliForge implements Forge {
  constructor(private readonly runCommand: Run = run) {}

  async listOpenIssues(repo: RepoRef): Promise<ForgeIssue[]> {
    const data = await this.gh(
      ['issue', 'list', '-R', slug(repo), '--state', 'open', '--limit', ISSUE_LIMIT],
      ['number', 'title', 'body', 'labels', 'url', 'updatedAt', 'author'],
      issuesSchema
    )
    return data.map(mapIssue)
  }

  async getIssueState(key: IssueKey): Promise<'open' | 'closed'> {
    const parsed = parseIssueKey(key)
    if (!parsed) throw new ForgeError('unknown', `Not an issue key: ${key}`)
    const { state } = await this.gh(
      ['issue', 'view', String(parsed.number), '-R', `${parsed.owner}/${parsed.repo}`],
      ['state'],
      issueStateSchema
    )
    return state.toUpperCase() === 'OPEN' ? 'open' : 'closed'
  }

  async canPush(repo: RepoRef, login: string): Promise<boolean> {
    if (!LOGIN.test(login)) return false
    const path = `repos/${slug(repo)}/collaborators/${login}/permission`
    let stdout: string
    try {
      stdout = (await this.runCommand('gh', ['api', path], { timeoutMs: 30_000 })).stdout
    } catch (error) {
      throw toForgeError(error)
    }
    let parsed: z.infer<typeof permissionSchema>
    try {
      parsed = permissionSchema.parse(JSON.parse(stdout))
    } catch {
      throw new ForgeError('unknown', 'gh api printed unexpected JSON')
    }
    return parsed.permission === 'admin' || parsed.permission === 'write'
  }

  async listOpenPullRequests(repo: RepoRef): Promise<ForgePullRequest[]> {
    const data = await this.gh(
      ['pr', 'list', '-R', slug(repo), '--state', 'open', '--limit', PR_LIMIT],
      ['number', 'headRefName', 'url', 'closingIssuesReferences'],
      pullRequestsSchema
    )
    return data.map((pr) => ({
      number: pr.number,
      headBranch: pr.headRefName,
      url: pr.url,
      closes: (pr.closingIssuesReferences ?? []).map((issue) =>
        issueKey(issue.repository.owner.login, issue.repository.name, issue.number)
      )
    }))
  }

  async findPullRequest(repo: RepoRef, branch: string): Promise<PullRequestInfo | null> {
    const data = await this.gh(
      ['pr', 'list', '-R', slug(repo), '--head', branch, '--state', 'all', '--limit', '20'],
      PR_FIELDS,
      z.array(pullRequestSchema)
    )
    const prs = data.filter((pr) => pr.headRefName === branch).map(mapPullRequest)
    return (
      prs.find((pr) => pr.state === 'open') ?? prs.sort((a, b) => b.number - a.number)[0] ?? null
    )
  }

  async getPullRequest(repo: RepoRef, number: number): Promise<PullRequestInfo> {
    return mapPullRequest(
      await this.gh(['pr', 'view', String(number), '-R', slug(repo)], PR_FIELDS, pullRequestSchema)
    )
  }

  // Required checks count when the repo has any; otherwise every check does,
  // so a repo without branch protection still waits for its CI.
  async getChecks(repo: RepoRef, number: number): Promise<ChecksSummary> {
    const args = ['pr', 'checks', String(number), '-R', slug(repo)]
    const fields = ['name', 'bucket', 'state', 'workflow', 'link']
    // gh exits 1 when a check failed and 8 while checks are pending, even with --json.
    const required = await this.ghOrEmpty(
      [...args, '--required'],
      fields,
      checksSchema,
      [0, 1, 8],
      NO_CHECKS
    )
    if (required !== null) return summarizeChecks(required, true)
    const all = await this.ghOrEmpty(args, fields, checksSchema, [0, 1, 8], NO_CHECKS)
    return summarizeChecks(all ?? [], false)
  }

  async listReviews(repo: RepoRef, number: number): Promise<Review[]> {
    const { reviews } = await this.gh(
      ['pr', 'view', String(number), '-R', slug(repo)],
      ['reviews'],
      reviewsSchema
    )
    return reviews.map((review) => ({
      author: review.author?.login ?? '',
      state: review.state,
      commit: review.commit?.oid ?? '',
      submittedAt: review.submittedAt ?? ''
    }))
  }

  async getDefaultBranchPipeline(repo: RepoRef & { defaultBranch: string }): Promise<Pipeline> {
    const [run] = await this.gh(
      ['run', 'list', '-R', slug(repo), '--branch', repo.defaultBranch, '--limit', '1'],
      ['status', 'conclusion', 'headSha', 'url'],
      runsSchema
    )
    if (!run) return { status: 'none', headSha: null, url: null }
    return {
      status: pipelineStatus(run.status, run.conclusion ?? null),
      headSha: run.headSha,
      url: run.url
    }
  }

  async merge(
    repo: RepoRef,
    number: number,
    { method, headSha }: { method: MergeMethod; headSha: string }
  ): Promise<void> {
    if (!/^[0-9a-f]{7,40}$/i.test(headSha)) throw new ForgeError('unknown', 'Not a commit hash.')
    const args = [
      'pr',
      'merge',
      String(number),
      '-R',
      slug(repo),
      `--${method}`,
      '--delete-branch',
      '--match-head-commit',
      headSha
    ]
    try {
      // Outside any checkout: inside one, --delete-branch would also switch
      // and delete local branches. The app's checkouts are its own business.
      await this.runCommand('gh', args, { timeoutMs: 60_000, cwd: tmpdir() })
    } catch (error) {
      throw toForgeError(error)
    }
  }

  /** Runs gh with --json and checks the output. */
  private async gh<T>(args: string[], fields: string[], schema: z.ZodType<T>): Promise<T> {
    const result = await this.ghOrEmpty(args, fields, schema, [0])
    if (result === null) throw new ForgeError('unknown', `gh ${args[0]} ${args[1]} gave no answer`)
    return result
  }

  /**
   * Like `gh`, but null instead of an error when stderr matches `emptyWhen`.
   * An exit code in `okExitCodes` counts as an answer when gh printed JSON.
   */
  private async ghOrEmpty<T>(
    args: string[],
    fields: string[],
    schema: z.ZodType<T>,
    okExitCodes: number[],
    emptyWhen?: RegExp
  ): Promise<T | null> {
    const fullArgs = [...args, '--json', fields.join(',')]
    let stdout: string
    try {
      const result = await this.runCommand('gh', fullArgs, { timeoutMs: 30_000, okExitCodes })
      stdout = result.stdout
      if (stdout.trim() === '' && emptyWhen?.test(result.stderr)) return null
      if (stdout.trim() === '' && result.code !== 0) {
        throw new CommandError(
          'exited',
          'gh',
          fullArgs,
          `gh exited with code ${result.code}`,
          result
        )
      }
    } catch (error) {
      if (
        emptyWhen &&
        error instanceof CommandError &&
        emptyWhen.test(error.details.stderr ?? '')
      ) {
        return null
      }
      throw toForgeError(error)
    }
    let json: unknown
    try {
      json = JSON.parse(stdout)
    } catch {
      throw new ForgeError('unknown', `gh ${args[0]} ${args[1]} printed something that is not JSON`)
    }
    const parsed = schema.safeParse(json)
    if (!parsed.success) {
      throw new ForgeError('unknown', `gh ${args[0]} ${args[1]} printed unexpected JSON`)
    }
    return parsed.data
  }
}

/** gh's words when a pull request has no checks, or no required ones. */
const NO_CHECKS = /no (required )?checks reported/i

function mapPullRequest(pr: z.infer<typeof pullRequestSchema>): PullRequestInfo {
  const state = pr.state.toUpperCase()
  const mergeable = pr.mergeable.toUpperCase()
  return {
    number: pr.number,
    state: state === 'MERGED' ? 'merged' : state === 'CLOSED' ? 'closed' : 'open',
    headBranch: pr.headRefName,
    headSha: pr.headRefOid,
    draft: pr.isDraft,
    conflicts:
      mergeable === 'MERGEABLE' ? 'none' : mergeable === 'CONFLICTING' ? 'conflicting' : 'unknown',
    url: pr.url
  }
}

const BUCKETS: readonly CheckBucket[] = ['pass', 'fail', 'pending', 'skipping', 'cancel']

/** One summary for the checks that count. */
export function summarizeChecks(
  checks: z.infer<typeof checksSchema>,
  requiredOnly: boolean
): ChecksSummary {
  const runs = checks.map((check) => ({
    name: check.name,
    // An unknown bucket is treated as still running, never as passed.
    bucket: (BUCKETS as readonly string[]).includes(check.bucket)
      ? (check.bucket as CheckBucket)
      : 'pending',
    state: check.state,
    workflow: check.workflow ?? '',
    url: check.link ?? ''
  }))
  let summary: ChecksSummary['summary'] = 'passed'
  if (runs.length === 0) summary = 'none'
  else if (runs.some((run) => run.bucket === 'fail' || run.bucket === 'cancel')) summary = 'failed'
  else if (runs.some((run) => run.bucket === 'pending')) summary = 'running'
  return { summary, requiredOnly, checks: runs }
}

/** A workflow run's status and conclusion as passed, failed or running. */
export function pipelineStatus(status: string, conclusion: string | null): Pipeline['status'] {
  if (status !== 'completed') return 'running'
  return conclusion === 'success' || conclusion === 'skipped' || conclusion === 'neutral'
    ? 'passed'
    : 'failed'
}

export function mapIssue(issue: z.infer<typeof issuesSchema>[number]): ForgeIssue {
  return {
    number: issue.number,
    title: issue.title,
    body: issue.body ?? '',
    labels: (issue.labels ?? []).map((label) => label.name),
    url: issue.url,
    updatedAt: issue.updatedAt,
    author: issue.author?.login ?? ''
  }
}

/** Turns a failed `gh` run into a ForgeError with a kind the window can explain. */
export function toForgeError(error: unknown): ForgeError {
  if (!(error instanceof CommandError)) {
    return new ForgeError('unknown', errorMessage(error))
  }
  if (error.kind === 'not-found') {
    return new ForgeError('not-installed', 'The GitHub CLI gh is not installed or not on the PATH.')
  }
  if (error.kind === 'timed-out') {
    return new ForgeError('network', 'gh did not answer in time. Check the network connection.')
  }
  const stderr = error.details.stderr ?? ''
  const detail = firstLine(stderr) || error.message
  if (
    /gh auth login|authentication required|not logged in|bad credentials|HTTP 401/i.test(stderr) ||
    error.details.code === 4
  ) {
    return new ForgeError('not-signed-in', 'gh is not signed in. Run gh auth login.')
  }
  if (/rate limit|HTTP 429/i.test(stderr)) {
    return new ForgeError('rate-limited', `GitHub rate limit reached: ${detail}`)
  }
  if (/could not resolve to a repository|HTTP 404|HTTP 403|not found|permission/i.test(stderr)) {
    return new ForgeError('no-access', `No access to this repository: ${detail}`)
  }
  if (
    /dial tcp|connection refused|no such host|could not connect|network is unreachable|timeout|error connecting/i.test(
      stderr
    )
  ) {
    return new ForgeError('network', `Could not reach GitHub: ${detail}`)
  }
  return new ForgeError('unknown', detail)
}

function slug(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`
}
