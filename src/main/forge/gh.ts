// The Forge on the `gh` command, through the platform module. Every call uses
// `--json` and an argument array.

import { z } from 'zod'
import { issueKey, parseIssueKey, type IssueKey } from '../../shared/issues'
import { CommandError, run, type RunOptions, type RunResult } from '../platform/exec'
import {
  ForgeError,
  OPEN_ISSUE_LIMIT,
  type Forge,
  type ForgeIssue,
  type ForgePullRequest,
  type RepoRef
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
    updatedAt: z.string()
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

export class GhCliForge implements Forge {
  constructor(private readonly runCommand: Run = run) {}

  async listOpenIssues(repo: RepoRef): Promise<ForgeIssue[]> {
    const data = await this.gh(
      ['issue', 'list', '-R', slug(repo), '--state', 'open', '--limit', ISSUE_LIMIT],
      ['number', 'title', 'body', 'labels', 'url', 'updatedAt'],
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

  private async gh<T>(args: string[], fields: string[], schema: z.ZodType<T>): Promise<T> {
    let stdout: string
    try {
      ;({ stdout } = await this.runCommand('gh', [...args, '--json', fields.join(',')], {
        timeoutMs: 30_000
      }))
    } catch (error) {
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

export function mapIssue(issue: z.infer<typeof issuesSchema>[number]): ForgeIssue {
  return {
    number: issue.number,
    title: issue.title,
    body: issue.body ?? '',
    labels: (issue.labels ?? []).map((label) => label.name),
    url: issue.url,
    updatedAt: issue.updatedAt
  }
}

/** Turns a failed `gh` run into a ForgeError with a kind the window can explain. */
export function toForgeError(error: unknown): ForgeError {
  if (!(error instanceof CommandError)) {
    return new ForgeError('unknown', error instanceof Error ? error.message : String(error))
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

function firstLine(text: string): string {
  return text.trim().split('\n')[0]?.trim() ?? ''
}
