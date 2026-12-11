import { app, BrowserWindow, dialog } from 'electron'
import { homedir } from 'node:os'
import { emitEvent, registerIpc } from './ipc'
import { IssueListService } from './forge/issue-list'
import { ghSignedIn } from './forge/auth'
import { GhCliForge } from './forge/gh'
import { createHandlers } from './ipc/handlers'
import { environmentStatus, startResolvingEnvironment, userDataPaths, versions } from './platform'
import { spawnPty } from './platform/pty'
import { ProjectStore, type Project } from './projects/store'
import { isAppPage } from './security'
import { AgentService } from './sessions/agents'
import { environmentProblems } from './sessions/checks'
import { ClaudeBackgroundRunner } from './sessions/claude'
import { TerminalManager } from './sessions/terminals'
import { appPage, createMainWindow, hardenWebContents } from './window'

// Sandbox every renderer, whatever its own settings say.
app.enableSandbox()

// Ask the login shell for its PATH now, so `claude`, `gh` and `git` are found
// even when the app is started from the Dock. Commands wait for this.
void startResolvingEnvironment().then((resolved) => {
  if (resolved.source === 'fallback') {
    console.warn(`Could not read the ${resolved.shell} environment: ${resolved.reason}`)
  }
})

let agents: AgentService | undefined

const terminals = new TerminalManager(spawnPty, {
  data: (id, data) => emitEvent('terminal.data', { id, data }),
  exit: (id, exitCode, signal) => {
    emitEvent('terminal.exit', { id, exitCode, signal })
    agents?.terminalExited(id)
  }
})

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

// Ends the attach terminals only. The sessions keep running and are found again on the next start.
app.on('will-quit', () => {
  agents?.stop()
  terminals.closeAll()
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

void app.whenReady().then(async () => {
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

  const issues = new IssueListService({
    forge: new GhCliForge(),
    project: (projectId) => {
      const project = findProject(projectId)
      return project ? { repos: project.repos, hiddenLabels: project.settings.hiddenLabels } : null
    },
    onChange: (view) => emitEvent('issues.changed', view)
  })

  const agentService = new AgentService({
    runner: new ClaudeBackgroundRunner(),
    terminals,
    project: findProject,
    onChange: (view) => emitEvent('agents.changed', view),
    checkEnvironment: async () => environmentProblems(await versions(), await ghSignedIn())
  })
  agents = agentService

  let listedFor = ''
  const store = new ProjectStore(userDataPaths().projectsFile, {
    onChange: (state) => {
      emitEvent('projects.changed', state)
      // A newly selected project, a rescan that changed its repos, or new hidden
      // labels, gets a fresh list.
      const selected = state.projects.find((project) => project.id === state.selectedProjectId)
      const hidden = selected ? findProject(selected.id)?.settings.hiddenLabels : undefined
      const key = selected ? JSON.stringify([selected.id, selected.repos, hidden]) : ''
      if (selected && key !== listedFor) void issues.refresh(selected.id)
      listedFor = key
      void agentService.selectProject(state.selectedProjectId)
    },
    log: (message) => console.warn(message)
  })
  registry.projects = store
  await store.load().catch((error: unknown) => console.error('Loading projects failed:', error))

  const page = appPage()
  registerIpc(
    createHandlers({
      appInfo: { name: app.getName(), version: app.getVersion(), development: !app.isPackaged },
      environmentStatus,
      terminals,
      homeDir: homedir(),
      projects: store,
      pickFolder,
      issues,
      agents: agentService
    }),
    (url) => isAppPage(url, page)
  )
  const window = createMainWindow()

  // The selected project's issues are fetched every minute and whenever the
  // window comes back into focus, but not more than every 15 seconds.
  let lastRefresh = 0
  const refreshSelected = (minimumGapMs: number): void => {
    const id = store.state().selectedProjectId
    if (!id || Date.now() - lastRefresh < minimumGapMs) return
    lastRefresh = Date.now()
    void issues.refresh(id)
  }
  setInterval(() => refreshSelected(0), 60_000)
  window.on('focus', () => refreshSelected(15_000))

  // Sessions are watched from the start, so the app finds the ones from its last run.
  agentService.start()
  void agentService.selectProject(store.state().selectedProjectId)

  // Repos may have been added, removed or moved since the last run.
  void store.rescanAll().catch((error: unknown) => console.error('Rescan failed:', error))
})
