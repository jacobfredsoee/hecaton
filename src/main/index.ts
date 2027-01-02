import { app, BrowserWindow, dialog, Menu, nativeTheme } from 'electron'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { issueRows } from '../shared/issues'
import { isActive, type PairView } from '../shared/pairs'
import type { ProjectView, RolePack } from '../shared/projects'
import { SlotManager } from './checkouts/slots'
import { trialMerge } from './checkouts/trial-merge'
import {
  chatNameAllowRule,
  chatNameCommandLine,
  statusLineCommandLine,
  type ReportRuntime
} from './events/command'
import { UsageService } from './usage/service'
import { ensureExample } from './roles/example'
import { RoleAgentStore } from './sessions/role-agents'
import { ChatNameWatcher } from './sessions/chat-names'
import { showFolder } from './platform/folders'
import { listNeeds } from './notifications/needs'
import { NeedsService } from './notifications/service'
import { ActivityService } from './projects/activity'
import { PairEventFollower } from './pairs/events'
import { electronNotifier, silenceNotifications } from './platform/notifier'
import { PairService, type PairIssue } from './pairs/service'
import { AutoQueue } from './pairs/auto-queue'
import { TeamStatusWriter } from './pairs/team-status'
import { clarifyRole } from './pairs/assignment'
import { queueListing } from './pairs/decide'
import { RoleLibrary, roleStep, type RoleSource } from './roles/loader'
import { ProjectRoleLibrary } from './roles/project-roles'
import type { Step } from './roles/format'
import { emitEvent, registerIpc, sendEventsOnceLoaded } from './ipc'
import { IssueListService, type IssueGroups } from './forge/issue-list'
import { issueRefreshDue } from './forge/refresh-policy'
import { ghSignedIn } from './forge/auth'
import { GhCliForge } from './forge/gh'
import { LayoutStore } from './layout/store'
import { AppearanceStore } from './appearance/store'
import { appMenuTemplate, appearanceItemId } from './appearance/menu'
import type { Appearance } from '../shared/appearance'
import { hasAppMenu } from './platform/app-menu'
import { KeepAwakeService } from './keep-awake/service'
import { keepAwakeComputer, keepAwakeStarter, keepAwakeSupported } from './platform/keep-awake'
import { createHandlers } from './ipc/handlers'
import {
  ensurePrivateDir,
  environmentStatus,
  startResolvingEnvironment,
  userDataPaths,
  versions
} from './platform'
import { sourceRunDataFolder } from './platform/paths'
import { quitWaitsForTerminals, spawnPty } from './platform/pty'
import {
  openFolder,
  openRequestFrom,
  parseOpenRequest,
  type OpenRequest
} from './projects/open-folder'
import { barRoles } from './projects/roles'
import { ProjectStore, type Project } from './projects/store'
import { isAppPage } from './security'
import { AgentService, type ModelRestart, type PairAgentsSource } from './sessions/agents'
import { environmentProblems } from './sessions/checks'
import { ClaudeBackgroundRunner } from './sessions/claude'
import { TerminalManager } from './sessions/terminals'
import {
  appPage,
  bringForward,
  createMainWindow,
  hardenWebContents,
  launchedByTest
} from './window'

// Sandbox every renderer, whatever its own settings say.
app.enableSandbox()

// Before anything can notify, so no test has to ask for it (#581).
if (launchedByTest()) silenceNotifications()

// A run from the source folder has its own data folder, so it never acts on
// the installed app's projects or takes its lock (#71). Set before anything
// reads it, and before the lock below, which is per data folder.
const ownDataFolder = sourceRunDataFolder({
  packaged: app.isPackaged,
  explicitFolder: app.commandLine.hasSwitch('user-data-dir'),
  appData: app.getPath('appData')
})
if (ownDataFolder) app.setPath('userData', ownDataFolder)

// `hecaton <folder>` (#303): the folder this start was given, if any.
const folderRequest = openRequestFrom(process.argv, process.defaultApp === true, process.cwd())

// One Hecaton at a time: starting it again brings the existing window forward,
// and hands it the folder, which it opens.
const primary = app.requestSingleInstanceLock(folderRequest ?? undefined)
if (!primary) app.quit()

// Ask the login shell for its PATH now, so `claude`, `gh` and `git` are found
// even when the app is started from the Dock. Commands wait for this.
void startResolvingEnvironment().then((resolved) => {
  if (resolved.source === 'fallback') {
    console.warn(`Could not read the ${resolved.shell} environment: ${resolved.reason}`)
  }
})

/** How long quitting waits for the terminals to end, where it does, in ms. They take about one second. */
const QUIT_WAIT_MS = 5_000

let agents: AgentService | undefined

const terminals = new TerminalManager(spawnPty, {
  data: (id, data, offset) => emitEvent('terminal.data', { id, data, offset }),
  exit: (id, exitCode, signal) => {
    emitEvent('terminal.exit', { id, exitCode, signal })
    agents?.terminalExited(id)
  }
})

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

// Ends the attach terminals only. The sessions keep running and are found again on the next start.
app.on('will-quit', (event) => {
  agents?.stop()
  const wait = terminals.busy && quitWaitsForTerminals()
  const closed = terminals.closeAll()
  if (!wait) return
  // Everything else that stops at will-quit stops now too, so the app exits
  // after this without asking again.
  event.preventDefault()
  const exit = (): void => app.exit()
  void closed.then(exit)
  setTimeout(exit, QUIT_WAIT_MS)
})

async function pickFolder(): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    title: 'Add project',
    buttonLabel: 'Add project',
    properties: ['openDirectory']
  }
  const window = BrowserWindow.getFocusedWindow()
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

/** Shows the system file picker for Load role… (#600): one or several role files. */
async function pickRoleFiles(): Promise<string[]> {
  const options: Electron.OpenDialogOptions = {
    title: 'Load role',
    buttonLabel: 'Load role',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Role files', extensions: ['md'] }]
  }
  const window = BrowserWindow.getFocusedWindow()
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? [] : result.filePaths
}

void app.whenReady().then(async () => {
  if (!primary) return
  // The services look projects up by id, through this function, so they can be
  // created before the store that answers it.
  const registry: { projects?: ProjectStore } = {}
  const findProject = (projectId: string): Project | null => {
    try {
      return registry.projects?.project(projectId) ?? null
    } catch {
      return null
    }
  }

  const paths = userDataPaths()

  // Light or dark (#157), set before the window is made so it opens as chosen.
  // The switch under Keep awake and View > Appearance are one choice (#163):
  // either applies it everywhere at once, and then it is saved.
  const appearance = new AppearanceStore({
    file: paths.appearanceFile,
    onChange: applyAppearance
  })
  await appearance
    .load()
    .catch((error: unknown) => console.error('Loading the appearance failed:', error))
  showAppearance(appearance)

  // Filled in once the agent service exists: its view carries the roles' emblems.
  const onRolesChanged: { agents?: AgentService } = {}

  // The skills that ship with the app (decision 40), one plugin folder that
  // sessions with a role load with --plugin-dir. Packaged, it is unpacked next
  // to the app archive, as real files, like the roles.
  const skillsDir = unpacked(join(app.getAppPath(), 'resources', 'skills'))

  // A role file added or removed changes every project's agent bar (#201).
  const rolesChanged = (): void => {
    registry.projects?.notify()
    const selected = registry.projects?.state().selectedProjectId
    if (selected) onRolesChanged.agents?.notify(selected)
  }
  // Roles: the built-in ones ship with the app; yours live in its data folder.
  const roleLibrary = new RoleLibrary({
    onChange: rolesChanged,
    // Packaged, the roles are unpacked next to the app archive, as real files.
    builtInDir: unpacked(join(app.getAppPath(), 'resources', 'roles')),
    userDir: paths.rolesDir,
    skillsDir
  })
  await ensurePrivateDir(paths.rolesDir)
  await roleLibrary.start().catch((error: unknown) => console.error('Loading roles failed:', error))
  // Each project's own roles, from its repos (#533), and the role files it
  // loaded (#600), read as your roles folder is. The projects are handed to
  // it once they are loaded.
  const projectRoleLibrary = new ProjectRoleLibrary({
    library: () => roleLibrary.roles,
    skillsDir,
    onChange: rolesChanged
  })
  app.on('will-quit', () => projectRoleLibrary.stop())
  /** Follows the projects' repos and the role files each saved as loaded (#600). */
  const followRoles = (projects: readonly ProjectView[]): void =>
    projectRoleLibrary.watch(
      projects.map((project) => ({
        ...project,
        packs: (findProject(project.id)?.settings.rolePacks ?? []).map(({ path }) => path)
      }))
    )
  /**
   * The roles a project has: the library's, then its own project roles
   * (#533), then the role files it loaded (#600), or these packs in their
   * place.
   */
  const rolesOf = (
    projectId: string,
    packs: readonly RolePack[] = findProject(projectId)?.settings.rolePacks ?? []
  ) => projectRoleLibrary.rolesOf(projectId, packs)
  const roleAgentStore = new RoleAgentStore(paths.agentsDir)

  // The report command agents run: plain node in development, the app's own
  // binary in Node mode when packaged (docs/wiki/report-command.md).
  const reportScript = join(app.getAppPath(), 'out', 'cli', 'report.cjs')
  const reportRuntime: ReportRuntime = app.isPackaged
    ? {
        kind: 'electron',
        executable: process.execPath,
        script: unpacked(reportScript)
      }
    : { kind: 'node', script: reportScript }

  // Every session gets the status line command, which keeps the rate limits
  // for the usage bars (#28). An end-to-end test names the folder where the
  // fake `claude` keeps transcripts and job states, in place of your
  // ~/.claude (#573, #574).
  const claudeDirForTest = launchedByTest() ? process.env['HECATON_E2E_CLAUDE_DIR'] : undefined
  const runner = new ClaudeBackgroundRunner(undefined, {
    statusLine: statusLineCommandLine(reportRuntime, paths.usageDir),
    ...(claudeDirForTest ? { claudeDir: claudeDirForTest } : {})
  })
  const usage = new UsageService({
    dir: paths.usageDir,
    onChange: (view) => emitEvent('usage.changed', view),
    // The model and effort each agent really runs show on the agent (#39, #103).
    onModels: () => {
      const selected = registry.projects?.state().selectedProjectId
      if (selected) onRolesChanged.agents?.notify(selected)
    }
  })
  void usage.start().catch((error: unknown) => console.error('Reading usage failed:', error))
  app.on('will-quit', () => usage.stop())

  const slotManagers = new Map<string, SlotManager>()
  const slotsFor = (projectId: string): SlotManager => {
    let manager = slotManagers.get(projectId)
    if (!manager) {
      manager = new SlotManager({ file: paths.slotsFile(projectId) })
      slotManagers.set(projectId, manager)
    }
    return manager
  }

  // A role's step in a project (#198), its project roles included (#533, #222):
  // who is started and handed what, and who may report a verdict.
  const step = (projectId: string, role: string): Step | null =>
    roleStep(rolesOf(projectId).roles, role)
  const services: {
    pairs?: PairService
    agents?: AgentService
    needs?: NeedsService
    activity?: ActivityService
    issues?: IssueListService
    autoQueue?: AutoQueue
  } = {}
  // The badges on the tabs, the agents and the Dock: what needs you, and what runs where.
  const updateBadges = (): void => {
    services.needs?.update()
    services.activity?.update()
  }
  const follower = new PairEventFollower({
    paths,
    step,
    onChange: (projectId) => {
      services.agents?.notify(projectId)
      // A new report may call for a hand-off or for starting the reviewer.
      void services.pairs?.reconcile(projectId)
    }
  })
  // Every project's pairs move on, not only the selected one's. Issue lists
  // are fetched as issueRefreshDue says: the selected project's every minute
  // while the window is focused, and any project with a running pair once a
  // minute, so its Blockers gate, and auto-merge, do not wait for you.
  const issuesFetchedAt = new Map<string, number>()
  const refreshIssuesIfDue = (
    projectId: string,
    trigger: 'tick' | 'focus',
    runningPair: boolean
  ): void => {
    const now = Date.now()
    const due = issueRefreshDue({
      trigger,
      focused: BrowserWindow.getFocusedWindow() !== null,
      selected: projectId === (registry.projects?.state().selectedProjectId ?? null),
      runningPair,
      lastFetchAt: issuesFetchedAt.get(projectId) ?? null,
      now
    })
    if (!due) return
    issuesFetchedAt.set(projectId, now)
    void services.issues?.refresh(projectId)
  }
  const reconcileAll = (): void => {
    const pairService = services.pairs
    if (!pairService) return
    for (const project of registry.projects?.state().projects ?? []) {
      void pairService.records(project.id).then((records) => {
        follower.sync(project.id, records)
        // A queued pair is checked against the list when its turn comes (#100),
        // and a waiting one as its blockers close (#117).
        refreshIssuesIfDue(
          project.id,
          'tick',
          records.some((record) => record.status === 'running' || record.status === 'queued')
        )
        return pairService.reconcile(project.id)
      })
    }
  }
  const forge = new GhCliForge()
  const pairsOf = (projectId: string) =>
    [...(services.pairs?.view(projectId).pairs ?? [])].sort((a, b) => a.createdAt - b.createdAt)

  // A team as the agents pane shows it, and as its status file holds it (#210):
  // PairService puts its facts together. A pair is listed only once it exists.
  const agentsSourceOf = (projectId: string, pair: PairView): PairAgentsSource => {
    if (!services.pairs) throw new Error('Teams are not ready yet.')
    return services.pairs.agentsSource(projectId, pair)
  }

  const issues = new IssueListService({
    forge,
    project: (projectId) => {
      const project = findProject(projectId)
      return project
        ? {
            repos: project.repos,
            hiddenLabels: project.settings.hiddenLabels,
            labelFilter: project.labelFilter,
            autoQueue: project.settings.autoQueue
          }
        : null
    },
    pairs: (projectId) =>
      pairsOf(projectId).map((pair) => ({
        id: pair.id,
        issueKey: pair.issueKey,
        status: pair.status,
        error: pair.error,
        mergedAt: pair.status === 'merged' || pair.status === 'done' ? pair.endedAt : null,
        place: pair.place,
        queuedAt: pair.queuedAt,
        waitsFor: pair.waitsFor,
        clarify: pair.clarify,
        autoQueued: pair.autoQueued
      })),
    redRepos: (projectId) => services.pairs?.redRepos(projectId) ?? [],
    // Whether a blocked issue can wait for its blockers: a pair must work on each (#117).
    whenUnblocked: (projectId, issueKey, openBlockers) =>
      services.pairs
        ? services.pairs.whenUnblockedRefusal(projectId, issueKey, openBlockers)
        : 'Teams are not ready yet.',
    // Clarify is on the issues of a project with a role at the before step on (#206).
    clarifies: (projectId) =>
      clarifyRole(roleLibrary.roles.roles, findProject(projectId)?.settings.rolesOn ?? {}) !== null,
    onChange: (view) => {
      emitEvent('issues.changed', view)
      // Blockers may have closed: the merge gates, and auto-merge, look again.
      void services.pairs?.reconcile(view.projectId)
    },
    // Each fetch ends with auto queue looking at the list (#430). No polling of its own.
    onRefreshed: (projectId) => void services.autoQueue?.run(projectId)
  })
  services.issues = issues

  // An end-to-end test shortens how long a pair waits before it counts as
  // stuck (#88), and with it the waits for a silent lead (#212, #213), for
  // an agent that owes a report (#518) and for a hand-off on a busy session
  // (#517).
  const stuckAfterMs =
    launchedByTest() && Number(process.env['HECATON_E2E_STUCK_MS']) > 0
      ? Number(process.env['HECATON_E2E_STUCK_MS'])
      : undefined

  const agentService = new AgentService({
    runner,
    terminals,
    roleAgents: {
      store: roleAgentStore,
      // The roles the project has: the agent bar starts any it has on (#201, #533).
      roles: (projectId) => ({ roles: rolesOf(projectId).roles }),
      briefFile: (projectId, name) => paths.agentBriefFile(projectId, name),
      skillsDir
    },
    // A new chat, agent from the bar, talk or explainer names itself with a
    // command of its own (#144, #532).
    chatNaming: {
      file: (key) => paths.chatNameFile(key),
      commandLine: (file) => chatNameCommandLine(reportRuntime, file),
      allowRule: chatNameAllowRule(reportRuntime)
    },
    // A team's explainer reads its folder: its status file and its agents' output (#305).
    explain: {
      teamDir: (projectId, pairId) => paths.teamDir(projectId, pairId),
      statusFile: (projectId, pairId) => paths.teamStatusFile(projectId, pairId),
      outputDir: (projectId, pairId) => paths.outputDir(projectId, pairId)
    },
    project: findProject,
    projectIds: () => registry.projects?.state().projects.map((project) => project.id) ?? [],
    runningModel: (conversationId) => usage.runningModel(conversationId),
    runningEffort: (conversationId) => usage.runningEffort(conversationId),
    restartPairAgentOnModel: (projectId, pairId, agentId, choice): Promise<ModelRestart> =>
      services.pairs
        ? services.pairs.restartOnModel(projectId, pairId, agentId, choice)
        : Promise.resolve({ result: 'refused', reason: 'Teams are not ready yet.' }),
    onChange: (view) => {
      emitEvent('agents.changed', view)
      updateBadges()
    },
    checkEnvironment: async () => environmentProblems(await versions(), await ghSignedIn()),
    pairAgents: (projectId) =>
      pairsOf(projectId)
        // A merged pair stays in view until it is cleaned up; then it is listed under Done.
        .filter((pair) => isActive(pair) || pair.status === 'merged' || pair.status === 'done')
        .map((pair) => agentsSourceOf(projectId, pair)),
    // Those waiting their turn, in line (#100), then those waiting for their
    // blockers (#117), then those that left the queue without starting.
    queuedPairs: (projectId) =>
      queueListing(pairsOf(projectId)).map((pair) => ({
        pairId: pair.id,
        issueKey: pair.issueKey,
        repo: pair.repo,
        issueNumber: pair.issueNumber,
        title: pair.title,
        place: pair.place,
        waitsFor: pair.waitsFor,
        error: pair.status === 'failed' ? pair.error : null,
        autoQueued: pair.autoQueued
      })),
    // A session that went idle may be waiting for a hand-off.
    onSessions: () => {
      reconcileAll()
      updateBadges()
    }
  })
  agents = agentService
  services.agents = agentService
  onRolesChanged.agents = agentService

  // Each team's status file, which the status command prints (#210): what
  // the agents pane and the strip show for the team.
  const statusWriter = new TeamStatusWriter({
    teams: (projectId) =>
      pairsOf(projectId)
        .filter((pair) => pair.status !== 'queued')
        .map((pair) => ({
          pairId: pair.id,
          status: pair.status,
          source: () => {
            const source = agentsSourceOf(projectId, pair)
            return {
              view: agentService.teamView(projectId, source),
              steps: Object.fromEntries(source.agents.map((agent) => [agent.id, agent.step]))
            }
          }
        })),
    file: (projectId, pairId) => paths.teamStatusFile(projectId, pairId)
  })

  const pairService = new PairService({
    paths,
    runner,
    slots: slotsFor,
    trialMerge,
    // A team's agents are read by name from the project's roles, so a project
    // role the lead picked for a step (#222) is found (#533).
    roles: (projectId) => rolesOf(projectId).roles,
    project: (projectId) => {
      const project = findProject(projectId)
      return project
        ? {
            name: project.name,
            baseFolder: project.baseFolder,
            repos: project.repos,
            settings: project.settings
          }
        : null
    },
    // Every issue, not only what the window's label filter shows (#76).
    issues: (projectId) => issuesForPairs(issues.groups(projectId)),
    issuesKnown: (projectId) => issues.settled(projectId),
    issuesListedAt: (projectId) => issues.listedAt(projectId),
    reportRuntime,
    skillsDir,
    forge,
    events: (projectId, pairId) => follower.events(projectId, pairId),
    sessions: () => agentService.knownSessions(),
    typer: agentService,
    // A team's start asks to trust its folder as a chat's does, in the agents pane (#618).
    trust: agentService,
    ...(stuckAfterMs !== undefined ? { stuckAfterMs } : {}),
    // The line that tells an agent to continue waits while the usage is used up (#518).
    usedUpUntil: () => usage.usedUpUntil(),
    onGates: (projectId) => agentService.notify(projectId),
    writeStatus: (projectId) => statusWriter.write(projectId),
    resume: (projectId, sessionId) => agentService.resumeSession(projectId, sessionId),
    // A cleaned-up pair's issue should be closed now, and a red repo shows on its issues.
    onRepoHealth: (projectId) => void issues.refresh(projectId),
    // So does a merged pair's, at once, so the next link in a chain does not wait (#117).
    onMerged: (projectId) => void issues.refresh(projectId),
    // The planner updated the issue: the issue view shows it at once (#206).
    onPlanned: (projectId) => void issues.refresh(projectId),
    onChange: (projectId) => {
      issues.notify(projectId)
      void pairService.records(projectId).then((records) => follower.sync(projectId, records))
      void agentService.refresh()
    }
  })
  services.pairs = pairService
  services.autoQueue = new AutoQueue({ project: findProject, issues, pairs: pairService, forge })

  // What needs you, across all projects: notifications and badges (docs/wiki/notifications.md).
  const shown: { window?: BrowserWindow } = {}
  const needs = new NeedsService({
    collect: () =>
      listNeeds(
        (registry.projects?.state().projects ?? []).map((project) => ({
          projectId: project.id,
          projectName: project.name,
          view: agentService.view(project.id)
        }))
      ),
    notifier: electronNotifier,
    onChange: (view) => emitEvent('needs.changed', view),
    onOpen: (item) => {
      if (shown.window) bringForward(shown.window)
      void registry.projects
        ?.select(item.projectId)
        .then(() =>
          emitEvent('needs.open', { projectId: item.projectId, sessionId: item.sessionId })
        )
        .catch(() => {})
    }
  })
  services.needs = needs
  // The open and working agents in every project, for the tabs that are not selected too (#82, #510).
  const activity = new ActivityService({
    collect: () =>
      (registry.projects?.state().projects ?? []).map((project) => agentService.view(project.id)),
    onChange: (view) => emitEvent('activity.changed', view)
  })
  services.activity = activity
  const badgesTimer = setInterval(updateBadges, 5_000)
  app.on('will-quit', () => clearInterval(badgesTimer))

  let listedFor = ''
  /** Each project's "Teams at once", so a raised cap starts queued pairs at once (#100). */
  const caps = new Map<string, number>()
  const store = new ProjectStore(userDataPaths().projectsFile, {
    // Every role a project has on is in its agent bar (#201), its project roles too (#533).
    barRoles: (project) => barRoles(rolesOf(project.id).roles, project.settings.rolesOn),
    // The projects added before #326 keep the role switches they had.
    roles: () => roleLibrary.roles.roles,
    onChange: (state) => {
      emitEvent('projects.changed', state)
      for (const { id } of state.projects) {
        const cap = findProject(id)?.settings.pairsAtOnce
        if (cap === undefined || caps.get(id) === cap) continue
        caps.set(id, cap)
        void pairService.reconcile(id)
      }
      // A newly selected project, a rescan that changed its repos, or new hidden
      // labels, gets a fresh list.
      const selected = state.projects.find((project) => project.id === state.selectedProjectId)
      const hidden = selected ? findProject(selected.id)?.settings.hiddenLabels : undefined
      const key = selected ? JSON.stringify([selected.id, selected.repos, hidden]) : ''
      if (selected && key !== listedFor) {
        issuesFetchedAt.set(selected.id, Date.now())
        void issues.refresh(selected.id)
      }
      listedFor = key
      // Load the project's pair records before its agents and issues are shown.
      if (selected) {
        void pairService.records(selected.id).then((records) => {
          follower.sync(selected.id, records)
          issues.notify(selected.id)
        })
      }
      void agentService.selectProject(state.selectedProjectId)
      // A project added, removed or rescanned has its repos' roles read
      // (#533), and one saved with other role files loaded has them (#600).
      followRoles(state.projects)
    },
    log: (message) => console.warn(message)
  })
  registry.projects = store
  await store.load().catch((error: unknown) => console.error('Loading projects failed:', error))
  followRoles(store.state().projects)
  // Every project's role agents, so their permission prompts reach notifications too.
  await Promise.all(
    store.state().projects.map((project) => roleAgentStore.load(project.id).catch(() => []))
  )
  // The names every session gives itself (#144, #532), read once the chats
  // are known: an agent of a team keeps its own in the team's record, every
  // other session in agents/<project>.json.
  const chatNames = new ChatNameWatcher({
    dir: paths.chatNamesDir,
    onNames: async (names) => {
      await agentService.namesRead(names)
      await pairService.namesRead(names)
    }
  })
  void chatNames
    .start()
    .catch((error: unknown) => console.error('Reading chat names failed:', error))
  app.on('will-quit', () => chatNames.stop())

  // The side pane widths, read before the window asks for them (#75).
  const layout = new LayoutStore(paths.layoutFile)
  await layout.load().catch((error: unknown) => console.error('Loading the layout failed:', error))

  // Keep awake (#114): on again if it was on when the app quit. Not waited
  // for: the toggle turns on in the window once caffeinate runs, or the power
  // save blocker on Windows (#461).
  const keepAwake = new KeepAwakeService({
    file: paths.keepAwakeFile,
    supported: keepAwakeAvailable(),
    computer: keepAwakeComputer(),
    start: keepAwakeStarter(),
    onChange: (view) => emitEvent('keepAwake.changed', view)
  })
  void keepAwake
    .load()
    .catch((error: unknown) => console.error('Loading keep awake failed:', error))
  // A normal quit ends it too. When the app is killed, `-w` ends caffeinate,
  // and a power save blocker ends with the app's process.
  app.on('will-quit', () => keepAwake.quit())

  const page = appPage()
  registerIpc(
    createHandlers({
      appInfo: { name: app.getName(), version: __APP_VERSION__, development: !app.isPackaged },
      environmentStatus,
      terminals,
      homeDir: homedir(),
      projects: store,
      pickFolder,
      pickRoleFiles,
      issues,
      agents: agentService,
      pairs: pairService,
      needs,
      activity,
      usage,
      layout,
      keepAwake,
      appearance,
      roleLibrary: async (projectId, packs) => {
        // A file loaded in the settings and not saved yet is read first (#600).
        await projectRoleLibrary.load(packs.map(({ path }) => path))
        const { roles, invalid, brokenPacks } = rolesOf(projectId, packs)
        const from = (source: RoleSource) =>
          invalid
            .filter((role) => role.source === source)
            .map(({ file, reason }) => ({ file, reason }))
        return {
          roles,
          // A built-in role that fails to load is the app's own bug, not yours to fix.
          invalid: from('yours'),
          invalidProjectRoles: from('project'),
          brokenPacks
        }
      },
      openRolesFolder: async () => {
        const dir = paths.rolesDir
        await ensureExample(dir)
        // Nothing opens on screen while a test runs (#66).
        const failure = launchedByTest() ? null : await showFolder(dir)
        if (failure) throw new Error(failure)
      }
    }),
    (url) => isAppPage(url, page)
  )
  const window = createMainWindow()
  sendEventsOnceLoaded(window.webContents)
  // A reload's new xterms must not answer what the old ones answered (#127).
  window.webContents.on('did-start-loading', () => terminals.pageLoading())
  shown.window = window
  // Selects the folder's project, or adds it as one (#303).
  const open = (request: OpenRequest | null): void => {
    if (!request) return
    void openFolder(request, {
      projects: store,
      onProblem: (message) => emitEvent('projects.openFailed', { message })
    }).catch((error: unknown) => console.error('Opening a folder failed:', error))
  }
  app.on('second-instance', (_event, _argv, _cwd, data) => {
    bringForward(window)
    open(parseOpenRequest(data))
  })
  // The folder this start was given, now that the projects are loaded.
  open(folderRequest)

  // The reconciler also runs on a timer, not only when you press a button.
  const reconcileTimer = setInterval(reconcileAll, 10_000)
  app.on('will-quit', () => clearInterval(reconcileTimer))
  reconcileAll()
  // Coming back into focus fetches the selected project's issues, at least
  // 15 seconds after the last fetch.
  window.on('focus', () => {
    const id = store.state().selectedProjectId
    if (id) refreshIssuesIfDue(id, 'focus', false)
  })

  // Sessions are watched from the start, so the app finds the ones from its last run.
  agentService.start()
  void agentService.selectProject(store.state().selectedProjectId)

  // Repos may have been added, removed or moved since the last run.
  void store.rescanAll().catch((error: unknown) => console.error('Rescan failed:', error))
})

/**
 * A resource's path in the unpacked folder next to the app archive
 * (electron-builder's asarUnpack): real files, which a session or a child
 * process can read. Unchanged when the path is not inside the archive.
 */
function unpacked(path: string): string {
  return path.replace('app.asar', 'app.asar.unpacked')
}

/**
 * Sets the app's menu, with the saved appearance checked in View > Appearance,
 * and the appearance itself (#157). `nativeTheme.themeSource` is what
 * `prefers-color-scheme` says in the window, and what the title bar and the
 * menus are drawn in: System follows the Mac, at once when it changes. A
 * choice in the menu goes to the store, which applies it at once and then
 * saves it, as a choice with the switch does (#163).
 */
function showAppearance(store: AppearanceStore): void {
  nativeTheme.themeSource = store.appearance()
  const template = appMenuTemplate({
    appMenu: hasAppMenu(),
    appearance: store.appearance(),
    choose: (choice) => {
      void store
        .set(choice)
        .catch((error: unknown) => console.error('Saving the appearance failed:', error))
    }
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/**
 * Applies a choice, from the menu or the switch, everywhere it shows (#163):
 * the window's colours through `nativeTheme`, the checked item in View >
 * Appearance, and the switch, through `appearance.changed`.
 */
function applyAppearance(choice: Appearance): void {
  nativeTheme.themeSource = choice
  // A radio item: checking it unchecks the others in its group. A click in
  // the menu has checked it already.
  const item = Menu.getApplicationMenu()?.getMenuItemById(appearanceItemId(choice))
  if (item) item.checked = true
  emitEvent('appearance.changed', { appearance: choice })
}

/**
 * Whether the keep-awake toggle is shown: on macOS and Windows (#461). An
 * end-to-end run can say so itself with `HECATON_E2E_KEEP_AWAKE` (1 or 0), so
 * CI on Linux turns it on and off against the fake caffeinate (#114).
 */
function keepAwakeAvailable(): boolean {
  const forTest = launchedByTest() ? process.env['HECATON_E2E_KEEP_AWAKE'] : undefined
  if (forTest === '1') return true
  if (forTest === '0') return false
  return keepAwakeSupported()
}

/** The issues a pair can be started on, from the issue list, with what decide() needs. */
function issuesForPairs(view: IssueGroups): Map<string, PairIssue> {
  const issues = new Map<string, PairIssue>()
  for (const row of issueRows(view)) {
    issues.set(row.key, {
      key: row.key,
      number: row.number,
      title: row.title,
      url: row.url,
      repo: row.repo,
      facts: {
        openBlockers: row.blockers
          .filter((blocker) => blocker.state === 'open')
          .map((blocker) => blocker.key),
        hasOpenPullRequest: row.pullRequest !== null
      },
      blockers: row.blockers
    })
  }
  return issues
}
