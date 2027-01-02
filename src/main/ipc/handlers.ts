// The handler for every request in src/shared/ipc.ts. Each handler validates
// its argument with a zod schema before `handle` runs.

import { AGENT_TYPE_IDS } from '../../shared/agent-types'
import { APPEARANCES } from '../../shared/appearance'
import { EFFORT_LEVELS } from '../../shared/effort'
import { MODEL_NAME } from '../../shared/models'
import {
  MAX_PANE_WIDTH,
  MAX_STRIP_HEIGHT,
  MIN_PANE_WIDTHS,
  MIN_STRIP_HEIGHT
} from '../../shared/layout'
import type { LayoutStore } from '../layout/store'
import type { AppearanceStore } from '../appearance/store'
import type { KeepAwakeService } from '../keep-awake/service'
import type { UsageService } from '../usage/service'
import type { NeedsService } from '../notifications/service'
import type { ActivityService } from '../projects/activity'
import { z } from 'zod'
import type { AppInfo, EnvironmentStatus, Requests } from '../../shared/ipc'
import { isAbsolute } from 'node:path'
import {
  DEFAULT_LEAVE_ALONE,
  type InvalidRoleFile,
  type RolePack,
  type RoleRow
} from '../../shared/projects'
import type { IssueListService } from '../forge/issue-list'
import { EMPTY_LABEL_FILTER, MAX_FILTER_LABELS, setLabelState } from '../forge/label-filter'
import { RoleRefusedError, UnknownAgentError, type AgentService } from '../sessions/agents'
import type { PairService } from '../pairs/service'
import { CommandError } from '../platform/exec'
import { ROLE_NAME } from '../roles/format'
import { newTeamApprovers } from '../pairs/assignment'
import {
  brokenPackRow,
  lockedRoles,
  ownSkills,
  projectRoles,
  type LibraryRole
} from '../projects/roles'
import { checkTokenFile } from '../platform/token-file'
import { checkSettings } from '../projects/settings'
import { ProjectIndexError, UnknownProjectError, type ProjectStore } from '../projects/store'
import { UnknownTerminalError, type TerminalManager } from '../sessions/terminals'
import { IpcFailure, type RequestHandlers } from './registry'

/** What the handlers need from the rest of the main process. */
export interface HandlerContext {
  appInfo: AppInfo
  /** Waits for the startup resolution of the command environment. */
  environmentStatus(): Promise<EnvironmentStatus>
  terminals: TerminalManager
  /** Where a development terminal starts when no folder is given. */
  homeDir: string
  projects: ProjectStore
  /** Shows the system folder picker. Null when cancelled. */
  pickFolder(): Promise<string | null>
  /** Shows the system file picker for role files (#600). None when cancelled. */
  pickRoleFiles?(): Promise<string[]>
  /** Checks a token file without reading it. Tests pass a fake. */
  checkTokenFile?: typeof checkTokenFile
  issues: IssueListService
  agents: AgentService
  pairs: PairService
  needs: NeedsService
  /** What runs in every project, for the project tabs (#82). */
  activity: ActivityService
  usage: UsageService
  /** The chosen widths of the side panes (#75). */
  layout: LayoutStore
  /** The keep-awake toggle (#114). */
  keepAwake: KeepAwakeService
  /** System, Light or Dark (#157, #163): one choice for the switch and View > Appearance. */
  appearance: AppearanceStore
  /** Puts the example in your roles folder and shows the folder. */
  openRolesFolder?(): Promise<void>
  /**
   * The roles a project has (#195): every loaded role in the library, built-in
   * and yours, the project's own project roles (#533) and the role files of
   * these role packs (#600), read first if they are not followed yet; the
   * files in your roles folder that are not valid roles, and the project role
   * files in the project's repos that are not; and the packs that cannot run,
   * each with its path as its row shows it and the reason.
   */
  roleLibrary?(
    projectId: string,
    packs: readonly RolePack[]
  ): Promise<{
    roles: LibraryRole[]
    invalid: InvalidRoleFile[]
    invalidProjectRoles?: InvalidRoleFile[]
    brokenPacks?: (RolePack & { shown: string; reason: string })[]
  }>
}

const terminalId = z.string().regex(/^terminal-\d{1,9}$/)
const terminalSize = z.number().int().min(1).max(1000)
const projectArg = z.strictObject({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/) })
/** An alias or a full model name (#39). */
const modelArg = z.string().regex(MODEL_NAME)
/** One of the effort levels (#103). */
const effortArg = z.enum(EFFORT_LEVELS)
/** A role's name, as a role file gives it. */
const roleArg = z.string().max(64).regex(ROLE_NAME)
/**
 * The key of an icon's kept choices in the agent bar: an agent type's, or a
 * role's as `role:<name>` (#201).
 */
const agentChoiceKeyArg = z.union([z.enum(AGENT_TYPE_IDS), z.templateLiteral(['role:', roleArg])])
/** `owner/repo#number`, and nothing else. A GitHub owner starts with a letter or digit. */
const issueKeyArg = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+#\d{1,9}$/)
const paneWidthsArg = z.strictObject({
  agents: z.number().int().min(MIN_PANE_WIDTHS.agents).max(MAX_PANE_WIDTH),
  issues: z.number().int().min(MIN_PANE_WIDTHS.issues).max(MAX_PANE_WIDTH)
})

/**
 * A role pack a project loads (#600): the path of a role file, in full, as the
 * file picker gives it, and a `.md` file, as the picker shows.
 */
const rolePackArg = z.strictObject({
  path: z
    .string()
    .max(4096)
    .refine((path) => isAbsolute(path) && path.endsWith('.md'))
})

const settingsArg = z.strictObject({
  pairsAtOnce: z.number(),
  autoMerge: z.boolean(),
  mergeMethod: z.enum(['squash', 'merge', 'rebase']),
  firstPairUsesMainCheckout: z.boolean(),
  // Settings sent without it keep agents in their checkout (#300).
  keepInCheckout: z.boolean().default(true),
  reviewAccount: z.string().max(200).optional(),
  reviewTokenFile: z.string().max(4096).optional(),
  hiddenLabels: z.array(z.string().max(200)).max(200),
  maxRounds: z.number(),
  roleModels: z.record(z.string().max(64), z.string().max(100)).default({}),
  // The window offers only the levels (#103).
  roleEfforts: z.record(z.string().max(64), z.enum(EFFORT_LEVELS)).default({}),
  // Settings sent without it leave models and effort to the settings (#432).
  leadChoosesModels: z.boolean().default(false),
  rolesOn: z.record(z.string().max(64), z.boolean()).default({}),
  // Generous bounds: the check says what is wrong with a name, or with a 21st (#196).
  roleSkills: z.record(z.string().max(64), z.array(z.string().max(200)).max(200)).default({}),
  // Settings sent without them have every gate on (#197).
  gates: z
    .strictObject({
      approved: z.boolean().default(true),
      checks: z.boolean().default(true),
      blockers: z.boolean().default(true),
      mainHealthy: z.boolean().default(true)
    })
    .prefault({}),
  // Settings sent without it keep the default folder (#214): empty is the default.
  wikiFolder: z.string().max(1000).default(''),
  // Settings sent without them have auto queue off and leave the default labels alone (#430).
  autoQueue: z.boolean().default(false),
  autoQueueLeaveAlone: z
    .array(z.string().max(200))
    .max(200)
    .default(() => [...DEFAULT_LEAVE_ALONE]),
  // Settings sent without them load no role pack (#600).
  rolePacks: z.array(rolePackArg).max(200).default([])
})

/** What `HandlerContext.roleLibrary` gives for a project. */
type ProjectRoleView = Awaited<ReturnType<NonNullable<HandlerContext['roleLibrary']>>>

/**
 * The Roles part of a project's settings, as the main process works it out
 * (#195): a row per role the project has, then a row per role pack it loaded
 * that cannot run (#600).
 */
function roleRows(
  library: ProjectRoleView,
  rolesOn: Readonly<Record<string, boolean>>
): { roles: RoleRow[] } {
  return {
    roles: [
      ...projectRoles(library.roles, rolesOn),
      ...(library.brokenPacks ?? []).map(brokenPackRow)
    ]
  }
}

export function createHandlers(context: HandlerContext): RequestHandlers<Requests> {
  const {
    terminals,
    projects,
    issues,
    agents,
    pairs,
    needs,
    activity,
    usage,
    layout,
    keepAwake,
    appearance
  } = context
  const projectIdArg = z.strictObject({ projectId: projectArg.shape.id })
  /** A project's roles with these role packs loaded (#600). */
  const roleLibrary = async (id: string, packs: readonly RolePack[]): Promise<ProjectRoleView> =>
    (await context.roleLibrary?.(id, packs)) ?? { roles: [], invalid: [] }
  const pairArg = z.strictObject({
    ...projectIdArg.shape,
    pairId: z.string().regex(/^pair-\d{1,9}$/)
  })
  const sessionArg = z.strictObject({
    projectId: projectArg.shape.id,
    sessionId: z.string().regex(/^[0-9a-f]{8}$/)
  })
  return {
    'app.getInfo': {
      arg: z.undefined(),
      handle: () => context.appInfo
    },
    'app.getEnvironment': {
      arg: z.undefined(),
      handle: () => context.environmentStatus()
    },
    'terminal.openDev': {
      arg: z.strictObject({
        command: z.string().min(1).max(4096),
        args: z.array(z.string().max(65_536)).max(256),
        cwd: z.string().min(1).max(4096).optional(),
        cols: terminalSize,
        rows: terminalSize
      }),
      handle: async ({ command, args, cwd, cols, rows }) => {
        if (!context.appInfo.development) {
          throw new IpcFailure(
            'not-available',
            'Opening a terminal on any command is only available in development.'
          )
        }
        try {
          const id = await terminals.open({
            command,
            args,
            cwd: cwd ?? context.homeDir,
            cols,
            rows
          })
          return { id }
        } catch (error) {
          if (error instanceof CommandError) throw new IpcFailure('not-found', error.message)
          throw error
        }
      }
    },
    'terminal.write': {
      arg: z.strictObject({ id: terminalId, data: z.string().max(1_000_000) }),
      handle: ({ id, data }) => withTerminal(() => terminals.write(id, data))
    },
    'terminal.resize': {
      arg: z.strictObject({ id: terminalId, cols: terminalSize, rows: terminalSize }),
      handle: ({ id, cols, rows }) => withTerminal(() => terminals.resize(id, cols, rows))
    },
    'terminal.close': {
      arg: z.strictObject({ id: terminalId }),
      handle: ({ id }) => withTerminal(() => terminals.close(id))
    },
    'terminal.replay': {
      arg: z.strictObject({ id: terminalId }),
      handle: ({ id }) => openTerminal(() => terminals.replay(id))
    },
    'projects.list': {
      arg: z.undefined(),
      handle: () => projects.state()
    },
    'projects.add': {
      arg: z.undefined(),
      handle: async () => {
        const folder = await context.pickFolder()
        const added = folder === null ? null : await projects.add(folder)
        return { added, state: projects.state() }
      }
    },
    'projects.remove': {
      arg: projectArg,
      handle: ({ id }) => withProject(() => projects.remove(id), projects)
    },
    'projects.select': {
      arg: projectArg,
      handle: ({ id }) => withProject(() => projects.select(id), projects)
    },
    'projects.move': {
      arg: z.strictObject({ id: projectArg.shape.id, index: z.number().int().min(0).max(9999) }),
      handle: async ({ id, index }) => {
        try {
          return await withProject(() => projects.move(id, index), projects)
        } catch (error) {
          if (error instanceof ProjectIndexError) {
            throw new IpcFailure('invalid-argument', error.message)
          }
          throw error
        }
      }
    },
    'projects.rescan': {
      arg: projectArg,
      handle: ({ id }) => withProject(() => projects.rescan(id), projects)
    },
    'projects.getSettings': {
      arg: projectArg,
      handle: async ({ id }) => {
        requireProject(projects, id)
        const { settings } = projects.project(id)
        const check = checkSettings(settings, context.checkTokenFile ?? checkTokenFile)
        const library = await roleLibrary(id, settings.rolePacks)
        return {
          settings,
          warnings: check.warnings,
          ...roleRows(library, settings.rolesOn),
          invalidRoles: library.invalid,
          invalidProjectRoles: library.invalidProjectRoles ?? [],
          // Who would approve a new team's pull request (#197), with the roles it has on (#198).
          newTeamApprovers: newTeamApprovers(library.roles, settings.rolesOn)
        }
      }
    },
    'projects.roleRows': {
      arg: z.strictObject({ id: projectArg.shape.id, rolePacks: z.array(rolePackArg).max(200) }),
      handle: async ({ id, rolePacks }) => {
        requireProject(projects, id)
        const { settings } = projects.project(id)
        return roleRows(await roleLibrary(id, rolePacks), settings.rolesOn)
      }
    },
    'projects.pickRoleFiles': {
      arg: z.undefined(),
      handle: async () => ({ paths: (await context.pickRoleFiles?.()) ?? [] })
    },
    'projects.updateSettings': {
      arg: z.strictObject({ id: projectArg.shape.id, settings: settingsArg }),
      handle: async ({ id, settings }) => {
        requireProject(projects, id)
        // The roles as they are with the packs it saves (#600).
        const library = await roleLibrary(id, settings.rolePacks)
        const check = checkSettings(
          settings,
          context.checkTokenFile ?? checkTokenFile,
          lockedRoles(library.roles),
          ownSkills(library.roles)
        )
        if (!check.ok) {
          return {
            saved: false,
            settings,
            errors: check.errors,
            warnings: check.warnings,
            ...(check.errorRoles ? { errorRoles: check.errorRoles } : {})
          }
        }
        const wasOn = projects.project(id).settings.autoQueue
        await projects.updateSettings(id, check.settings)
        // Auto queue turned on looks at a fresh list at once (#430).
        if (check.settings.autoQueue && !wasOn) void issues.refresh(id)
        return { saved: true, settings: check.settings, errors: {}, warnings: check.warnings }
      }
    },
    'projects.setAgentChoice': {
      arg: z.strictObject({
        id: projectArg.shape.id,
        agentType: agentChoiceKeyArg,
        model: modelArg.nullable(),
        effort: effortArg.nullable()
      }),
      handle: ({ id, agentType, model, effort }) =>
        withProject(() => projects.setAgentChoice(id, agentType, { model, effort }), projects)
    },
    'issues.list': {
      arg: projectIdArg,
      handle: ({ projectId }) => {
        requireProject(projects, projectId)
        const view = issues.view(projectId)
        if (view.refreshedAt === null && !view.repos.some((repo) => repo.loading)) {
          void issues.refresh(projectId)
        }
        return view
      }
    },
    'issues.get': {
      arg: z.strictObject({ projectId: projectArg.shape.id, issueKey: z.string().min(1).max(300) }),
      handle: ({ projectId, issueKey }) => {
        requireProject(projects, projectId)
        return issues.detail(projectId, issueKey)
      }
    },
    'issues.refresh': {
      arg: projectIdArg,
      handle: ({ projectId }) => {
        requireProject(projects, projectId)
        void issues.refresh(projectId)
        return null
      }
    },
    'issues.setLabel': {
      arg: z.strictObject({
        projectId: projectArg.shape.id,
        // Text from GitHub: stored and shown as text, never passed to a command.
        label: z.string().min(1).max(200),
        state: z.enum(['off', 'only', 'hide'])
      }),
      handle: async ({ projectId, label, state }) => {
        requireProject(projects, projectId)
        const filter = setLabelState(projects.project(projectId).labelFilter, label, state)
        if (filter.only.length + filter.hide.length > MAX_FILTER_LABELS) {
          throw new IpcFailure(
            'invalid-argument',
            `The filter can hold at most ${MAX_FILTER_LABELS} labels.`
          )
        }
        await projects.setLabelFilter(projectId, filter)
        issues.notify(projectId)
        return null
      }
    },
    'issues.clearFilter': {
      arg: projectIdArg,
      handle: async ({ projectId }) => {
        requireProject(projects, projectId)
        await projects.setLabelFilter(projectId, EMPTY_LABEL_FILTER)
        issues.notify(projectId)
        return null
      }
    },
    'issues.setAutoQueue': {
      arg: z.strictObject({ projectId: projectArg.shape.id, on: z.boolean() }),
      handle: async ({ projectId, on }) => {
        requireProject(projects, projectId)
        await projects.setAutoQueue(projectId, on)
        issues.notify(projectId)
        // Turned on, it looks at a fresh list at once (#430): each fetch ends with a look.
        if (on) void issues.refresh(projectId)
        return null
      }
    },
    'agents.list': {
      arg: projectIdArg,
      handle: ({ projectId }) => {
        requireProject(projects, projectId)
        return agents.view(projectId)
      }
    },
    'agents.newChat': {
      arg: z.strictObject({
        projectId: projectArg.shape.id,
        model: modelArg.optional(),
        effort: effortArg.optional()
      }),
      handle: ({ projectId, model, effort }) =>
        withAgent(() => agents.newChat(projectId, { model: model ?? null, effort: effort ?? null }))
    },
    'agents.talk': {
      // Only the key: the prompt never takes the issue's title or description.
      arg: z.strictObject({ projectId: projectArg.shape.id, issueKey: issueKeyArg }),
      handle: ({ projectId, issueKey }) => withAgent(() => agents.talk(projectId, issueKey))
    },
    'agents.explain': {
      // Only the team: the main process decides whether it runs, and whether to start or open.
      arg: pairArg,
      handle: ({ projectId, pairId }) => withAgent(() => agents.explain(projectId, pairId))
    },
    'agents.newRole': {
      arg: z.strictObject({
        projectId: projectArg.shape.id,
        role: roleArg,
        model: modelArg.optional(),
        effort: effortArg.optional()
      }),
      handle: ({ projectId, role, model, effort }) =>
        withAgent(() =>
          agents.newRoleAgent(projectId, role, { model: model ?? null, effort: effort ?? null })
        )
    },
    'agents.startWaiting': {
      // Only the project: the main process keeps what waits for its folder to be trusted (#618).
      arg: z.strictObject({ projectId: projectArg.shape.id }),
      handle: ({ projectId }) => withAgent(() => agents.startWaiting(projectId))
    },
    'agents.changeModel': {
      arg: z.strictObject({
        ...sessionArg.shape,
        model: modelArg.nullable(),
        effort: effortArg.nullable()
      }),
      handle: ({ projectId, sessionId, model, effort }) =>
        withAgent(() => agents.changeModel(projectId, sessionId, { model, effort }))
    },
    'agents.rename': {
      // Cut to one line of 60 characters when it is kept (#115).
      arg: z.strictObject({ ...sessionArg.shape, name: z.string().max(1000) }),
      handle: ({ projectId, sessionId, name }) =>
        withAgent(() => agents.renameChat(projectId, sessionId, name)).then(() => null)
    },
    'agents.openRolesFolder': {
      arg: z.undefined(),
      handle: async () => {
        if (!context.openRolesFolder) throw new IpcFailure('not-available', 'No roles folder.')
        await context.openRolesFolder()
        return null
      }
    },
    'agents.stop': {
      arg: sessionArg,
      handle: ({ projectId, sessionId }) =>
        withAgent(() => agents.stopSession(projectId, sessionId)).then(() => null)
    },
    'agents.remove': {
      arg: sessionArg,
      handle: ({ projectId, sessionId }) =>
        withAgent(() => agents.removeSession(projectId, sessionId)).then(() => null)
    },
    'agents.resume': {
      arg: sessionArg,
      handle: ({ projectId, sessionId }) =>
        withAgent(() => agents.resumeSession(projectId, sessionId)).then(() => null)
    },
    'needs.list': {
      arg: z.undefined(),
      handle: () => needs.view()
    },
    'activity.list': {
      arg: z.undefined(),
      handle: () => activity.view()
    },
    'usage.get': {
      arg: z.undefined(),
      handle: () => usage.view()
    },
    'layout.get': {
      arg: z.undefined(),
      handle: () => layout.layout()
    },
    'layout.setPaneWidths': {
      arg: paneWidthsArg,
      handle: (widths) => layout.setPaneWidths(widths)
    },
    'layout.setStripHeight': {
      arg: z.strictObject({
        height: z.number().int().min(MIN_STRIP_HEIGHT).max(MAX_STRIP_HEIGHT)
      }),
      handle: ({ height }) => layout.setStripHeight(height)
    },
    'layout.setProjectBoxOpen': {
      arg: z.strictObject({ open: z.boolean() }),
      handle: ({ open }) => layout.setProjectBoxOpen(open)
    },
    'keepAwake.get': {
      arg: z.undefined(),
      handle: () => keepAwake.view()
    },
    'keepAwake.set': {
      arg: z.strictObject({ on: z.boolean() }),
      handle: ({ on }) => {
        if (!keepAwake.view().supported) {
          throw new IpcFailure(
            'not-available',
            'Keeping the computer awake needs macOS or Windows.'
          )
        }
        return keepAwake.set(on)
      }
    },
    'appearance.get': {
      arg: z.undefined(),
      handle: () => ({ appearance: appearance.appearance() })
    },
    'appearance.set': {
      arg: z.strictObject({ appearance: z.enum(APPEARANCES) }),
      handle: async ({ appearance: choice }) => ({ appearance: await appearance.set(choice) })
    },
    'pairs.start': {
      arg: z.strictObject({
        projectId: projectArg.shape.id,
        issueKey: issueKeyArg,
        force: z.boolean().optional(),
        whenUnblocked: z.boolean().optional()
      }),
      handle: ({ projectId, issueKey, force, whenUnblocked }) => {
        requireProject(projects, projectId)
        return pairs.start(projectId, issueKey, force ?? false, whenUnblocked ?? false)
      }
    },
    'pairs.clarify': {
      // Only the key: the planner's prompt never takes the issue's title or description.
      arg: z.strictObject({ projectId: projectArg.shape.id, issueKey: issueKeyArg }),
      handle: ({ projectId, issueKey }) => {
        requireProject(projects, projectId)
        return pairs.clarify(projectId, issueKey)
      }
    },
    'pairs.stop': {
      arg: pairArg,
      handle: ({ projectId, pairId }) => {
        requireProject(projects, projectId)
        return pairs.stop(projectId, pairId)
      }
    },
    'pairs.remove': {
      arg: pairArg,
      handle: ({ projectId, pairId }) => {
        requireProject(projects, projectId)
        return pairs.remove(projectId, pairId)
      }
    },
    'pairs.merge': {
      arg: pairArg,
      handle: ({ projectId, pairId }) => {
        requireProject(projects, projectId)
        return pairs.merge(projectId, pairId)
      }
    },
    'pairs.restartAgent': {
      arg: z.strictObject({
        ...pairArg.shape,
        agentId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/)
      }),
      handle: ({ projectId, pairId, agentId }) => {
        requireProject(projects, projectId)
        return pairs.restart(projectId, pairId, agentId)
      }
    },
    'pairs.setAutoMerge': {
      arg: z.strictObject({
        ...pairArg.shape,
        on: z.boolean()
      }),
      handle: ({ projectId, pairId, on }) => {
        requireProject(projects, projectId)
        return pairs.setAutoMerge(projectId, pairId, on)
      }
    }
  }
}

async function withAgent<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (error) {
    if (error instanceof UnknownAgentError) throw new IpcFailure('not-found', error.message)
    // Off in the project, or not in the library (#201): the reason is the message.
    if (error instanceof RoleRefusedError) throw new IpcFailure('not-available', error.message)
    throw error
  }
}

async function withProject(action: () => Promise<void>, projects: ProjectStore) {
  try {
    await action()
    return projects.state()
  } catch (error) {
    if (error instanceof UnknownProjectError) throw new IpcFailure('not-found', error.message)
    throw error
  }
}

function withTerminal(action: () => void): null {
  openTerminal(action)
  return null
}

/** Runs `action` on an open terminal: an unknown one is not-found. */
function openTerminal<T>(action: () => T): T {
  try {
    return action()
  } catch (error) {
    if (error instanceof UnknownTerminalError) throw new IpcFailure('not-found', error.message)
    throw error
  }
}

function requireProject(projects: ProjectStore, id: string): void {
  try {
    projects.project(id)
  } catch (error) {
    if (error instanceof UnknownProjectError) throw new IpcFailure('not-found', error.message)
    throw error
  }
}
