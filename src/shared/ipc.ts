// The typed contract between the window and the main process. It is the only
// place where requests and events are declared. To add one, add an entry to
// `Requests` or `Events` here, then add its handler in src/main/ipc/handlers.ts.
// TypeScript reports a missing handler.

import type { AgentChoiceKey } from './agent-types'
import type { Appearance, AppearanceView } from './appearance'
import type { Effort } from './effort'
import type { KeepAwakeView } from './keep-awake'
import type { UsageView } from './usage'
import type { Layout, PaneWidths } from './layout'
import type { NeedsView } from './notifications'
import type { ActivityView } from './activity'
import type { AgentsView } from './agents'
import type { IssueDetail, IssueListView, LabelState } from './issues'
import type { ClarifyResult, MergeResult, RemoveResult, RestartResult, StartResult } from './pairs'
import type {
  InvalidRoleFile,
  ProjectSettings,
  ProjectsState,
  ProjectView,
  RolePack,
  RoleRow,
  SettingsField,
  SettingsResult
} from './projects'

/** Facts about the running app. */
export interface AppInfo {
  name: string
  version: string
  /** True in an unpackaged app run from the repo. Development tools are shown then. */
  development: boolean
}

/** Where the environment commands run with came from. Never the values: they may hold tokens. */
export interface EnvironmentStatus {
  source: 'login-shell' | 'fallback'
  /** The login shell that was asked. */
  shell: string
  /** Why the login shell was not used, when `source` is `fallback`. */
  reason?: string
}

/**
 * Requests the window can make. Each entry names the argument the window sends
 * and the result it gets back. Use `undefined` for a request without argument.
 */
export interface Requests {
  'app.getInfo': { arg: undefined; result: AppInfo }
  'app.getEnvironment': { arg: undefined; result: EnvironmentStatus }
  /** Development only: opens a terminal on any command. A session's terminal is attached by the app. */
  'terminal.openDev': { arg: OpenTerminalArg; result: { id: string } }
  'terminal.write': { arg: { id: string; data: string }; result: null }
  'terminal.resize': { arg: { id: string; cols: number; rows: number }; result: null }
  /** Kills the terminal's command. A `terminal.exit` event follows. */
  'terminal.close': { arg: { id: string }; result: null }
  /**
   * The terminal's latest output, for a new xterm, so a reload of the window
   * shows what the program drew (#118). `terminal.data` from `end` on is new.
   * Asking for it says an xterm has the terminal's output from here on, until
   * the page loads again, so a later replay counts that output as answered (#127).
   */
  'terminal.replay': { arg: { id: string }; result: TerminalReplay }
  'projects.list': { arg: undefined; result: ProjectsState }
  /** Asks for a folder with the system folder picker. `added` is null when cancelled. */
  'projects.add': { arg: undefined; result: { added: ProjectView | null; state: ProjectsState } }
  /** Forgets the project. Nothing in its folder is touched. */
  'projects.remove': { arg: { id: string }; result: ProjectsState }
  'projects.select': { arg: { id: string }; result: ProjectsState }
  /**
   * Moves the project's tab to `index`, counted from 0 (#183). The order is
   * kept in projects.json; the window shows the order it gets back. An index
   * outside the tabs is invalid-argument.
   */
  'projects.move': { arg: { id: string; index: number }; result: ProjectsState }
  /** Finds the project's repos again. */
  'projects.rescan': { arg: { id: string }; result: ProjectsState }
  /** A project's settings, with any warning about them, such as a token file others can read. */
  'projects.getSettings': {
    arg: { id: string }
    result: {
      settings: ProjectSettings
      warnings: Partial<Record<SettingsField, string>>
      /**
       * A row per role the project has (#195), in the library, a project
       * role of its own (#533) or a role file it loaded, a role pack (#600):
       * whether it is on in this project, whether its switch is locked and
       * why, and the model and effort its role file gives (#39, #103). Then a
       * row per role pack it loaded that cannot run, with the reason.
       */
      roles: RoleRow[]
      /** The files in your roles folder that are not valid roles, each with the reason. */
      invalidRoles: InvalidRoleFile[]
      /** The project role files in the project's repos that are not valid roles (#533), each with the reason. */
      invalidProjectRoles: InvalidRoleFile[]
      /**
       * How many roles of a new team of this project have an approval that
       * counts (#197). With none and the Approved gate on, your click on Merge
       * is the approval, so Auto-merge by default is not offered.
       */
      newTeamApprovers: number
    }
  }
  /**
   * The rows of a project's Roles part as they would be with these role packs
   * loaded (#600), for the settings dialog while you load and remove them.
   * Nothing is saved.
   */
  'projects.roleRows': {
    arg: { id: string; rolePacks: RolePack[] }
    result: { roles: RoleRow[] }
  }
  /**
   * Asks for role files with the system file picker, for Load role… (#600):
   * one or several `.md` files, by their paths in full. None when cancelled.
   * Nothing is loaded or saved.
   */
  'projects.pickRoleFiles': { arg: undefined; result: { paths: string[] } }
  /** Checks and saves a project's settings. Nothing is saved when a field is wrong. */
  'projects.updateSettings': {
    arg: { id: string; settings: ProjectSettings }
    result: SettingsResult
  }
  /**
   * Keeps the model and effort chosen under an icon in the agent bar (#113):
   * Generalist's by `general`, a role's by `role:<name>` (#201). Null is
   * Default. It starts nothing.
   */
  'projects.setAgentChoice': {
    arg: { id: string; agentType: AgentChoiceKey; model: string | null; effort: Effort | null }
    result: ProjectsState
  }
  /** The project's issue list as last fetched. Starts a fetch if there was none. */
  'issues.list': { arg: { projectId: string }; result: IssueListView }
  /**
   * One issue of the list with its description, for the issue view (#85), as
   * last fetched. The window asks again when `issues.changed` arrives.
   */
  'issues.get': { arg: { projectId: string; issueKey: string }; result: IssueDetail }
  /** Fetches the project's issues again. The list arrives as `issues.changed`. */
  'issues.refresh': { arg: { projectId: string }; result: null }
  /**
   * Sets one label of the project's label filter to off, only or hide (#76).
   * The narrowed list arrives as `issues.changed`.
   */
  'issues.setLabel': {
    arg: { projectId: string; label: string; state: LabelState }
    result: null
  }
  /** Removes every label from the project's label filter. */
  'issues.clearFilter': { arg: { projectId: string }; result: null }
  /**
   * Turns the project's auto queue on or off (#430), from the switch at the
   * top of the issue list. Turned on, the list is fetched again, and every
   * issue a team can take is queued. The list arrives as `issues.changed`.
   */
  'issues.setAutoQueue': { arg: { projectId: string; on: boolean }; result: null }
  'agents.list': { arg: { projectId: string }; result: AgentsView }
  /**
   * Starts a plain session in the project's base folder. When Claude Code does
   * not trust the folder, `trustTerminalId` is a terminal asking to trust it.
   */
  'agents.newChat': {
    /**
     * `model`: an alias or a full name for this chat, and `effort` a level;
     * each left out for your default (#39, #103).
     */
    arg: { projectId: string; model?: string; effort?: Effort }
    result: { sessionId: string | null; trustTerminalId: string | null }
  }
  /**
   * Talk about it (#123): starts a talk about the issue, a chat whose first
   * prompt points it at the issue by its key, or returns the talk the issue
   * already has. The main process decides which. When Claude Code does not
   * trust the folder, `trustTerminalId` is a terminal asking to trust it.
   */
  'agents.talk': {
    arg: { projectId: string; issueKey: string }
    result: { sessionId: string | null; trustTerminalId: string | null }
  }
  /**
   * Explain (#305): starts an explainer for a running team, a chat that reads
   * the team and explains where it stands, or returns the one the team
   * already has. The main process decides which, and refuses a team that is
   * not running. When Claude Code does not trust the folder,
   * `trustTerminalId` is a terminal asking to trust it.
   */
  'agents.explain': {
    arg: { projectId: string; pairId: string }
    result: { sessionId: string | null; trustTerminalId: string | null }
  }
  /**
   * Starts an agent of a role the project has on, from the agent bar (#201):
   * built-in or yours, with no issue, on the model and effort chosen under
   * its icon, if any (#39, #103). A role that is off or not in the library is
   * refused, with the reason. When Claude Code does not trust the folder,
   * `trustTerminalId` is a terminal asking to trust it.
   */
  'agents.newRole': {
    arg: { projectId: string; role: string; model?: string; effort?: Effort }
    result: { sessionId: string | null; trustTerminalId: string | null }
  }
  /**
   * The trust box's Start team (#618): starts the team whose start met the
   * trust prompt once more, with the same request, which the main process
   * keeps. `sessionId` is its first agent's once it started, and the request
   * fails when nothing waits for the folder to be trusted.
   */
  'agents.startWaiting': {
    arg: { projectId: string }
    result: { sessionId: string | null; trustTerminalId: string | null }
  }
  /**
   * Restarts an agent on another model or effort, on the same conversation
   * (#39, #103): now if it is idle or stopped, otherwise once it is idle. Null
   * is your default.
   */
  'agents.changeModel': {
    arg: { projectId: string; sessionId: string; model: string | null; effort: Effort | null }
    result: { status: 'restarted' | 'pending' }
  }
  /**
   * Gives a chat a name of your own (#115). Empty takes it back to the name
   * the chat gave itself (#144), or "Chat N" if it has none. The name stays in
   * the app; the session keeps its own name.
   */
  'agents.rename': { arg: { projectId: string; sessionId: string; name: string }; result: null }
  /** Shows your roles folder, with the example in it. */
  'agents.openRolesFolder': { arg: undefined; result: null }
  'agents.stop': { arg: { projectId: string; sessionId: string }; result: null }
  'agents.remove': { arg: { projectId: string; sessionId: string }; result: null }
  /** Attaches to a stopped session, which resumes it. */
  'agents.resume': { arg: { projectId: string; sessionId: string }; result: null }
  /** Everything that needs you, across all projects (docs/wiki/notifications.md). */
  'needs.list': { arg: undefined; result: NeedsView }
  /**
   * The open and working agents in every project, for the project tabs
   * (docs/wiki/project-activity.md, #510).
   */
  'activity.list': { arg: undefined; result: ActivityView }
  /** The subscription's usage limits, for the top bar (docs/wiki/usage-bar.md). */
  'usage.get': { arg: undefined; result: UsageView }
  /**
   * Starts a pair on an issue. `force` is "Start anyway" for a blocked issue.
   * When every place is taken, the issue is queued instead (#100).
   * `whenUnblocked` is "Start when unblocked" for a blocked issue: it is queued
   * to wait for its open blockers (#117).
   */
  'pairs.start': {
    arg: {
      projectId: string
      issueKey: string
      force?: boolean | undefined
      whenUnblocked?: boolean | undefined
    }
    result: StartResult
  }
  /**
   * Clarify (#206): starts a team of one planner on the issue, the role at
   * the before step the project has on, with no checkout. It is never queued
   * and starts on a blocked issue too. Refused, with the reason, when the
   * issue is not in the list, a team runs on it or it is queued.
   */
  'pairs.clarify': { arg: { projectId: string; issueKey: string }; result: ClarifyResult }
  /** Takes a queued pair out of the queue, or one that left it without starting (#100). */
  'pairs.remove': { arg: { projectId: string; pairId: string }; result: RemoveResult }
  /** Stops a pair. Its branch, checkout and pull request are left as they are. */
  'pairs.stop': {
    arg: { projectId: string; pairId: string }
    result: { stopped: boolean; reason?: string | undefined }
  }
  /** Merges the pair's pull request, only when every gate is open on fresh reads. */
  'pairs.merge': { arg: { projectId: string; pairId: string }; result: MergeResult }
  /** Starts a pair agent again whose session stopped or is gone (docs/wiki/stuck.md). */
  'pairs.restartAgent': {
    arg: { projectId: string; pairId: string; agentId: string }
    result: RestartResult
  }
  /**
   * Turns a pair's auto-merge on or off (docs/wiki/merging.md). Turning it on
   * is refused, with the reason, for a pair whose approval is your click on
   * Merge (#197).
   */
  'pairs.setAutoMerge': {
    arg: { projectId: string; pairId: string; on: boolean }
    result: { changed: boolean; reason?: string }
  }
  /**
   * The chosen widths of the agents pane and the issue list (#75), the chosen
   * height of the strip under a team agent's terminal (#522), and whether the
   * project box is open (#126). One layout for the whole app.
   */
  'layout.get': { arg: undefined; result: Layout }
  /** Keeps new chosen widths for the side panes. Returns what was kept. */
  'layout.setPaneWidths': { arg: PaneWidths; result: PaneWidths }
  /** Keeps a new chosen height for the strip under a team agent's terminal. Returns what was kept. */
  'layout.setStripHeight': { arg: { height: number }; result: number }
  /** Keeps whether the project box shows its repos (#126). Returns what was kept. */
  'layout.setProjectBoxOpen': { arg: { open: boolean }; result: boolean }
  /** Whether the Mac is kept awake, and whether it can be (#114). One toggle for the whole app. */
  'keepAwake.get': { arg: undefined; result: KeepAwakeView }
  /**
   * Turns keep awake on or off, and keeps that across a restart. Resolves once
   * the process runs, or has stopped. Fails where it is not supported.
   */
  'keepAwake.set': { arg: { on: boolean }; result: KeepAwakeView }
  /**
   * The appearance, System, Light or Dark (#163): the switch under Keep awake
   * and View > Appearance are one choice, kept by the main process.
   */
  'appearance.get': { arg: undefined; result: AppearanceView }
  /**
   * Chooses System, Light or Dark, as View > Appearance does: it applies at
   * once, the menu checks it, and it is kept across a restart. Resolves once
   * it is saved.
   */
  'appearance.set': { arg: { appearance: Appearance }; result: AppearanceView }
}

export interface OpenTerminalArg {
  command: string
  args: string[]
  /** The working folder. Defaults to your home folder. */
  cwd?: string | undefined
  cols: number
  rows: number
}

/** A terminal's latest output, kept by the main process (#118). */
export interface TerminalReplay {
  /** The output, starting a line or an escape sequence, after any modes the program set before it. */
  data: string
  /** Where `data` ends in everything the terminal printed. */
  end: number
  /**
   * Where the output that already went into an xterm ends, at most `end`. That
   * xterm answered the queries in it, so the new one drops its replies to the
   * replay up to here (#127).
   */
  answered: number
  /** The size the program was last given, which it drew the output for. */
  cols: number
  rows: number
}

/** Events the main process sends to the window, by name, with their payload. */
export interface Events {
  /**
   * Output from a terminal's command. `offset` is where `data` starts in
   * everything the terminal printed, so a window that wrote a replay writes
   * nothing twice (#118).
   */
  'terminal.data': { id: string; data: string; offset: number }
  /** A terminal's command ended. The terminal is gone. */
  'terminal.exit': { id: string; exitCode: number; signal: number | null }
  /** The projects, after any change. */
  'projects.changed': ProjectsState
  /** Why `hecaton <folder>` opened nothing (#303), for the project tabs to show. */
  'projects.openFailed': { message: string }
  /** A project's issue list, whenever it changes. */
  'issues.changed': IssueListView
  /** A project's agents, whenever they change. */
  'agents.changed': AgentsView
  /** What needs you, whenever it changes. */
  'needs.changed': NeedsView
  /** The open and working agents in every project, whenever they change. */
  'activity.changed': ActivityView
  /** The usage limits, whenever they change. */
  'usage.changed': UsageView
  /** Keep awake, whenever it turns on or off, also when its process ends by itself (#114). */
  'keepAwake.changed': KeepAwakeView
  /** The appearance, whenever it is chosen, with the switch or in View > Appearance (#163). */
  'appearance.changed': AppearanceView
  /** A notification was clicked: show this agent's terminal. Its project is selected already. */
  'needs.open': { projectId: string; sessionId: string | null }
}

export type RequestName = keyof Requests
export type RequestArg<K extends RequestName> = Requests[K]['arg']
export type RequestResult<K extends RequestName> = Requests[K]['result']
export type EventName = keyof Events
export type EventPayload<K extends EventName> = Events[K]

/** Why a request failed. Feature code adds its own codes here. */
export type IpcErrorCode =
  | 'unknown-request'
  | 'invalid-argument'
  | 'untrusted-sender'
  | 'internal'
  | 'not-found'
  | 'not-available'

/** An error as it crosses the boundary: plain data, never a thrown object. */
export interface IpcError {
  code: IpcErrorCode
  message: string
}

/** What every request resolves to. Requests never reject. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: IpcError }

/** The arguments `request` takes after the name: none when the request has no argument. */
export type RequestArgs<K extends RequestName> =
  RequestArg<K> extends undefined ? [arg?: undefined] : [arg: RequestArg<K>]

/** The API the preload script exposes to the window as `window.hecaton`. Nothing else. */
export interface HecatonApi {
  request<K extends RequestName>(
    name: K,
    ...args: RequestArgs<K>
  ): Promise<IpcResult<RequestResult<K>>>
  /** Calls `handler` for every event with this name. Returns a function that unsubscribes. */
  subscribe<K extends EventName>(name: K, handler: (payload: EventPayload<K>) => void): () => void
}

/** The one channel requests travel on: `(name, arg)` in, an `IpcResult` out. */
export const REQUEST_CHANNEL = 'hecaton:request'

/** The one channel events travel on, as `IpcEventMessage`. */
export const EVENT_CHANNEL = 'hecaton:event'

/** An event as it travels on `EVENT_CHANNEL`. */
export interface IpcEventMessage {
  name: string
  payload: unknown
}
