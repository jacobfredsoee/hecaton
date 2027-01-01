// Starting a team agent's session from its brief (docs/wiki/agent-start.md):
// how the brief is written, how the session starts and how it is kept on the
// agent in the team's record. `PairService` keeps when to start, and this
// module keeps how (#408).

import { dirname, join } from 'node:path'
import type { ModelAndEffort } from '../../shared/models'
import type { ProjectSettings, Repo } from '../../shared/projects'
import {
  chatNameAllowRule,
  chatNameCommandLine,
  folderReadRule,
  guardCommandLine,
  reportAllowRule,
  reportCommandLine,
  requestAllowRule,
  requestCommandLine,
  teamStatusAllowRule,
  teamStatusCommandLine,
  type ReportRuntime
} from '../events/command'
import { ensurePrivateDir, fileExists } from '../platform/files'
import type { AppPaths } from '../platform/paths'
import { questionBrief } from '../roles/bar-brief'
import {
  leadValues,
  librarianValues,
  plannerValues,
  questionKickoff,
  reviewerValues,
  workerValues,
  writeBrief
} from '../roles/builtin'
import type { LoadedRole } from '../roles/loader'
import { roleSkillsRepo } from '../roles/project-roles'
import { chooseSkills } from '../roles/model'
import { renderBrief } from '../roles/render'
import { chooseSignOff, type SignOff } from '../roles/sign-off'
import { roleStartOptions, writeRepoSkillsPlugin } from '../roles/skills'
import { findWikiIndexes, wikiFolderOf, wikiIndexPaths, type WikiIndex } from '../roles/wiki'
import { namingPart } from '../sessions/chat-names'
import type { SessionRunner } from '../sessions/runner'
import { pickable, startsOn, teamApprovers } from './assignment'
import type { PairRecord, PairStore } from './record'
import type { ReviewIdentity, TeamState } from './team'

export interface TeamAgentStartsOptions {
  paths: Pick<
    AppPaths,
    'briefFile' | 'eventLog' | 'messagesDir' | 'teamStatusFile' | 'chatNameFile'
  >
  runner: Pick<SessionRunner, 'start'>
  reportRuntime: ReportRuntime
  /** The skills that ship with the app, loaded into every session with a brief. */
  skillsDir?: string
  /** The roles a project has: the library's, then its own project roles (#533). */
  roles(projectId: string): LoadedRole[]
  fileExists?(path: string): Promise<boolean>
  now?: () => number
}

/** The project, as a start reads it. */
export interface StartProject {
  name?: string
  baseFolder: string
  repos: Repo[]
  settings: ProjectSettings
}

type AgentRecord = PairRecord['agents'][number]

/** What a brief says of the team around its agent. */
export interface AgentTeam {
  /** Whether the project has a role at the before step on (#207). */
  planning: boolean
  /** The role of the team's agent at the lead step, which gets a question (#213). */
  lead: string | null
  /** Whether the team has a role at the review step (#198). */
  reviewed: boolean
  review: ReviewIdentity
}

/** The team a reconciler run has worked out, as a start reads it. */
export function agentTeam(state: TeamState): AgentTeam {
  return {
    planning: state.beforeStepOn,
    lead: state.agents.find((candidate) => candidate.step === 'lead')?.role ?? null,
    reviewed: state.agents.some((candidate) => candidate.step === 'review'),
    review: state.review
  }
}

export class TeamAgentStarts {
  constructor(private readonly options: TeamAgentStartsOptions) {}

  /**
   * Starts the session of an agent of a team that builds its issue, with its
   * brief as filled in now and this first prompt, and keeps the session on
   * the agent in the team's record. By step (#198): an agent at before gets
   * its brief for an issue and reads the repo's own folder (#207), an agent
   * at review the reviewer's values, an agent at after the librarian's
   * (#217), an agent at lead its own with the request command (#208, #211),
   * every other the worker's, told who reviews from its own team. Refused for
   * review or after with no pull request, and for a team with no checkout.
   */
  async fromBrief(
    projectId: string,
    project: StartProject,
    record: PairRecord,
    agent: AgentRecord,
    roleFile: LoadedRole,
    store: PairStore,
    team: AgentTeam,
    pr: number | null,
    kickoff: string
  ): Promise<{ sessionId: string } | { refused: string }> {
    if (roleFile.step === 'before') {
      const sessionId = await this.planner(
        projectId,
        project,
        record,
        agent,
        roleFile,
        store,
        kickoff
      )
      return { sessionId }
    }
    if (!record.branch || !record.slot) return { refused: 'This team has no checkout.' }
    const { report, request } = this.commandLines(projectId, record.id, agent)
    const context = {
      issue: {
        key: record.issueKey,
        number: record.issueNumber,
        title: record.issueTitle,
        url: record.issueUrl
      },
      repo: {
        owner: record.repo.owner,
        name: record.repo.name,
        defaultBranch: record.repo.defaultBranch
      },
      checkout: record.slot.path,
      branch: record.branch,
      report,
      messages: this.options.paths.messagesDir(projectId, record.id),
      maxRounds: project.settings.maxRounds,
      planning: team.planning,
      // Who gets a question, from the team and not from a name (#213).
      lead: team.lead
    }
    let values: Record<string, string>
    if (roleFile.step === 'after') {
      if (pr === null) return { refused: 'No pull request has been reported for it to file in.' }
      values = librarianValues({
        ...context,
        pr,
        reviewed: team.reviewed,
        log: this.options.paths.eventLog(projectId, record.id),
        wikiFolder: join(record.slot.path, wikiFolderOf(project.settings))
      })
    } else if (roleFile.step === 'review') {
      if (pr === null) return { refused: 'No pull request has been reported for it to review.' }
      const { review } = team
      values = reviewerValues({
        ...context,
        pr,
        verdict:
          review.kind === 'review-account'
            ? { kind: 'review-account', account: review.account, tokenFile: review.tokenFile }
            : { kind: 'comment' }
      })
    } else if (roleFile.step === 'lead') {
      values = leadValues({
        ...context,
        request,
        // Whether it chooses the model and effort of a role left at Default (#432).
        chooses: project.settings.leadChoosesModels,
        // The roles it may pick for each step (#222).
        picks: pickable(this.options.roles(projectId), project.settings.rolesOn)
      })
    } else {
      values = workerValues({ ...context, reviewed: team.reviewed })
    }
    await this.writeAgentBrief(
      projectId,
      project,
      record.id,
      agent,
      roleFile,
      values,
      // The wikis (#214).
      await this.wikiIndexes(project, { repoPath: record.repo.path, path: record.slot.path }),
      // Sign-offs as the team's roles are (#215). A librarian started for a
      // question (#220) is not at the after step.
      this.signOff(
        projectId,
        roleFile,
        record.agents
          .filter((member) => member.question === undefined)
          .map((member) => member.role),
        context,
        wikiFolderOf(project.settings)
      )
    )
    return {
      sessionId: await this.launch(projectId, project, record, agent, roleFile, store, kickoff)
    }
  }

  /**
   * Starts the session of a team's agent at the before step, with this first
   * prompt (#206, #207): its brief for the issue, as filled in now, in the
   * project's base folder. It reads the repo's own folder, never a checkout.
   * Keeps the session on the agent in the team's record.
   */
  async planner(
    projectId: string,
    project: StartProject,
    record: PairRecord,
    agent: AgentRecord,
    roleFile: LoadedRole,
    store: PairStore,
    kickoff: string
  ): Promise<string> {
    await this.writeAgentBrief(
      projectId,
      project,
      record.id,
      agent,
      roleFile,
      plannerValues({
        issue: {
          key: record.issueKey,
          number: record.issueNumber,
          title: record.issueTitle,
          url: record.issueUrl
        },
        repo: { owner: record.repo.owner, name: record.repo.name },
        folder: record.repo.path,
        report: this.commandLines(projectId, record.id, agent).report
      }),
      await this.wikiIndexes(project, { repoPath: record.repo.path, path: record.repo.path })
    )
    return this.launch(projectId, project, record, agent, roleFile, store, kickoff)
  }

  /**
   * Starts the session of a librarian started for a question (#220),
   * read-only, in the project's base folder: its brief is the one an agent of
   * its role started from the agent bar gets, said for the question, with the
   * team's messages folder, the file and its report and request command
   * lines. Its first prompt is the fixed line that names the file. Keeps the
   * session on the agent in the team's record.
   */
  async questionLibrarian(
    projectId: string,
    project: StartProject,
    record: PairRecord,
    agent: AgentRecord,
    roleFile: LoadedRole,
    store: PairStore,
    askedBy: { agent: string; role: string }
  ): Promise<string> {
    const file = agent.question
    if (file === undefined) throw new Error(`${agent.id} was not started for a question.`)
    const { report, request } = this.commandLines(projectId, record.id, agent)
    const repos = project.repos.map((repo) => `${repo.owner}/${repo.name} at ${repo.path}`)
    await this.writeNamedBrief(
      projectId,
      record.id,
      agent,
      questionBrief(
        roleFile,
        {
          project: project.name ?? projectId,
          baseFolder: project.baseFolder,
          repos: repos.length > 0 ? repos.join('; ') : 'none'
        },
        {
          skills: chooseSkills(roleFile, project.settings),
          // Read-only in the base folder: each repo's wiki in its own folder (#214).
          wiki: await this.wikiIndexes(project, {
            repoPath: record.repo.path,
            path: record.repo.path
          })
        },
        {
          issue: record.issueKey,
          messages: this.options.paths.messagesDir(projectId, record.id),
          file,
          askedBy,
          report,
          request
        }
      )
    )
    return this.launch(projectId, project, record, agent, roleFile, store, questionKickoff(file))
  }

  /**
   * Starts an agent's session again on the conversation it held, with the
   * brief written at its start and a new model and effort (#39, #103), and
   * keeps them on the agent with the time it started. With no conversation
   * to resume, as for an agent that has had no message yet, it starts
   * without one and with no first prompt (#573). Returns the new session's id.
   */
  async resumeOnModel(
    projectId: string,
    project: StartProject,
    record: PairRecord,
    agent: AgentRecord,
    roleFile: LoadedRole | undefined,
    store: PairStore,
    resume: string | null,
    choice: ModelAndEffort
  ): Promise<string> {
    const sessionId = await this.startSession(
      projectId,
      project,
      record,
      { ...agent, ...choice },
      roleFile,
      resume ? { resume } : {}
    )
    await this.saveSession(store, record, agent.id, {
      sessionId,
      ...choice,
      startedAt: (this.options.now ?? Date.now)()
    })
    return sessionId
  }

  /**
   * Writes the brief of a team's agent where its session reads it (#250):
   * its role's brief with these values and the team's own (#210), the skills
   * the role uses in this project as they are now (#196), the wikis (#214)
   * and the sign-off it asks for (#215), then its naming part (#532).
   */
  private async writeAgentBrief(
    projectId: string,
    project: StartProject,
    pairId: string,
    agent: Pick<AgentRecord, 'id' | 'nameKey'>,
    roleFile: LoadedRole,
    values: Record<string, string>,
    wiki: readonly WikiIndex[],
    signOff: SignOff | null = null
  ): Promise<void> {
    await this.writeNamedBrief(
      projectId,
      pairId,
      agent,
      renderBrief(
        roleFile,
        { ...this.teamValues(projectId, pairId), ...values },
        chooseSkills(roleFile, project.settings),
        wiki,
        signOff
      )
    )
  }

  /**
   * Writes a team agent's brief with the part that has it name its own part
   * of the work after it (#532), with the command for its own name file,
   * whose folder it makes, since the command never does. An agent of a team
   * started before has no key, and its brief no naming part.
   */
  private async writeNamedBrief(
    projectId: string,
    pairId: string,
    agent: Pick<AgentRecord, 'id' | 'nameKey'>,
    brief: string
  ): Promise<void> {
    let named = brief
    if (agent.nameKey !== undefined) {
      const file = this.options.paths.chatNameFile(agent.nameKey)
      await ensurePrivateDir(dirname(file))
      const command = chatNameCommandLine(this.options.reportRuntime, file)
      named = `${brief}\n\n${namingPart(command, { team: true })}`
    }
    await writeBrief(this.options.paths.briefFile(projectId, pairId, agent.id), named)
  }

  /**
   * Starts the session of a team's agent (#250), named for it, in the
   * project's base folder, with its brief, a project role's own skills from
   * its repo's own folder, never the team's checkout (#538), its model and
   * effort, the tools it runs with no prompt, and, while the project keeps
   * agents in their checkout, the guard (#300). `start` is the first prompt of a new
   * conversation, the conversation to resume, or neither for a new one that
   * waits (#573). Returns the new session's id.
   */
  private async startSession(
    projectId: string,
    project: StartProject,
    record: Pick<PairRecord, 'id' | 'slot'>,
    agent: AgentRecord,
    roleFile: Pick<LoadedRole, 'step' | 'placeholders' | 'repo' | 'pack'> | undefined,
    start: { kickoff: string } | { resume?: string }
  ): Promise<string> {
    const pairId = record.id
    const briefFile = this.options.paths.briefFile(projectId, pairId, agent.id)
    const repoSkillsDir = await writeRepoSkillsPlugin(
      briefFile,
      roleSkillsRepo(roleFile, project),
      this.options.fileExists ?? fileExists
    )
    return this.options.runner.start({
      name: agent.sessionName,
      cwd: project.baseFolder,
      ...start,
      ...roleStartOptions({
        briefFile,
        skillsDir: this.options.skillsDir,
        repoSkillsDir,
        model: agent.model,
        effort: agent.effort
      }),
      ...(project.settings.keepInCheckout
        ? {
            editGuard: guardCommandLine(this.options.reportRuntime, {
              log: this.options.paths.eventLog(projectId, pairId),
              agent: agent.id,
              // A team with no checkout, such as one that clarifies its issue (#206).
              checkout: record.slot?.path ?? null
            })
          }
        : {}),
      allowedTools: this.allowedTools(roleFile, agent, projectId, pairId)
    })
  }

  /**
   * Keeps a new session on its agent in the team's record (#250), with the
   * model and effort it runs on when they changed. Saved on the record as it
   * is now, so nothing saved while the session started is lost.
   */
  private async saveSession(
    store: PairStore,
    record: PairRecord,
    agentId: string,
    session: { sessionId: string; startedAt: number } & Partial<ModelAndEffort>
  ): Promise<void> {
    const latest = store.get(record.id) ?? record
    await store.put({
      ...latest,
      agents: latest.agents.map((candidate) =>
        candidate.id === agentId ? { ...candidate, ...session } : candidate
      )
    })
  }

  /**
   * Starts a new conversation for a team's agent whose brief is written
   * (#366): starts its session with this first prompt on the model and effort
   * of `startsOn`, which at its first start can be the lead's choice (#432),
   * and keeps them on the agent with the session and the time taken before
   * the start. Returns the new session's id.
   */
  private async launch(
    projectId: string,
    project: StartProject,
    record: PairRecord,
    agent: AgentRecord,
    roleFile: LoadedRole,
    store: PairStore,
    kickoff: string
  ): Promise<string> {
    const now = (this.options.now ?? Date.now)()
    const runsOn = startsOn(agent, record.assignment, roleFile, project.settings)
    const sessionId = await this.startSession(
      projectId,
      project,
      record,
      { ...agent, ...runsOn },
      roleFile,
      { kickoff }
    )
    await this.saveSession(store, record, agent.id, { sessionId, ...runsOn, startedAt: now })
    return sessionId
  }

  /**
   * The tools a team's agent runs with no permission prompt: the report
   * command, reading its team's message files (#209), for a role at the
   * lead step and a librarian started for a question (#220) the request
   * command too (#208), for a role whose brief has the status command,
   * that one (#210), and for an agent that names itself, the chat-name
   * command (#532), so naming never stops on a permission prompt.
   */
  private allowedTools(
    role: Pick<LoadedRole, 'step' | 'placeholders'> | undefined,
    agent: Pick<AgentRecord, 'question' | 'nameKey'>,
    projectId: string,
    pairId: string
  ): string[] {
    const runtime = this.options.reportRuntime
    const requests = role?.step === 'lead' || agent.question !== undefined
    return [
      reportAllowRule(runtime),
      folderReadRule(this.options.paths.messagesDir(projectId, pairId)),
      ...(requests ? [requestAllowRule(runtime)] : []),
      ...(role?.placeholders.includes('status') ? [teamStatusAllowRule(runtime)] : []),
      ...(agent.nameKey !== undefined ? [chatNameAllowRule(runtime)] : [])
    ]
  }

  /**
   * What every brief of a team's agent may use besides its role's own values
   * (#210): `{{status}}`, the status command line with the team's status
   * file, as `{{report}}` is the report command line.
   */
  private teamValues(projectId: string, pairId: string): { status: string } {
    return {
      status: teamStatusCommandLine(
        this.options.reportRuntime,
        this.options.paths.teamStatusFile(projectId, pairId)
      )
    }
  }

  /**
   * A team agent's report and request command lines (#366), with its one
   * identity: its team's event log, its id, its role and its token. A brief
   * uses the request line only for a role at the lead step and a librarian
   * started for a question (#208, #220).
   */
  private commandLines(
    projectId: string,
    pairId: string,
    agent: Pick<AgentRecord, 'id' | 'role' | 'token'>
  ): { report: string; request: string } {
    const identity = {
      log: this.options.paths.eventLog(projectId, pairId),
      agent: agent.id,
      role: agent.role,
      token: agent.token
    }
    return {
      report: reportCommandLine(this.options.reportRuntime, identity),
      request: requestCommandLine(this.options.reportRuntime, identity)
    }
  }

  /**
   * The wiki indexes for a brief of a team's agent (#214): the issue's repo
   * in the team's checkout, the project's other repos in their own folders.
   */
  private async wikiIndexes(
    project: StartProject,
    checkout: { repoPath: string; path: string }
  ): Promise<WikiIndex[]> {
    return findWikiIndexes(
      wikiIndexPaths({
        repos: project.repos,
        wikiFolder: wikiFolderOf(project.settings),
        checkout
      }),
      this.options.fileExists ?? fileExists
    )
  }

  /**
   * The sign-off an agent's brief asks for (#215): only in a team with a role
   * at the after step, which the project had on when the team started
   * (#217), and by the agent's step. The role at build signs off on the
   * approval, or right after it reports the pull request in a team where no
   * agent's approval counts.
   */
  private signOff(
    projectId: string,
    role: LoadedRole,
    team: readonly string[],
    context: { repo: { owner: string; name: string; defaultBranch: string }; report: string },
    wikiFolder: string
  ): SignOff | null {
    const roles = this.options.roles(projectId)
    const facts = (name: string) => roles.find((candidate) => candidate.name === name)
    return chooseSignOff({
      role,
      librarian: team.some((name) => facts(name)?.step === 'after'),
      approval: teamApprovers(roles, team) > 0,
      repo: `${context.repo.owner}/${context.repo.name}`,
      report: context.report,
      defaultBranch: context.repo.defaultBranch,
      wikiFolder
    })
  }
}
