import { app, BrowserWindow, dialog } from 'electron'
import { homedir } from 'node:os'
import { emitEvent, registerIpc } from './ipc'
import { IssueListService } from './forge/issue-list'
import { GhCliForge } from './forge/gh'
import { createHandlers } from './ipc/handlers'
import { environmentStatus, startResolvingEnvironment, userDataPaths } from './platform'
import { spawnPty } from './platform/pty'
import { ProjectStore } from './projects/store'
import { isAppPage } from './security'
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

const terminals = new TerminalManager(spawnPty, {
  data: (id, data) => emitEvent('terminal.data', { id, data }),
  exit: (id, exitCode, signal) => emitEvent('terminal.exit', { id, exitCode, signal })
})

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

app.on('will-quit', () => terminals.closeAll())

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
  let listedFor = ''
  const projects: ProjectStore = new ProjectStore(userDataPaths().projectsFile, {
    onChange: (state) => {
      emitEvent('projects.changed', state)
      // A newly selected project, or a rescan that changed its repos, gets a fresh list.
      const selected = state.projects.find((project) => project.id === state.selectedProjectId)
      const key = selected ? JSON.stringify([selected.id, selected.repos]) : ''
      if (selected && key !== listedFor) void issues.refresh(selected.id)
      listedFor = key
    },
    log: (message) => console.warn(message)
  })
  const issues: IssueListService = new IssueListService({
    forge: new GhCliForge(),
    project: (projectId) => {
      try {
        const { repos, settings } = projects.project(projectId)
        return { repos, hiddenLabels: settings.hiddenLabels }
      } catch {
        return null
      }
    },
    onChange: (view) => emitEvent('issues.changed', view)
  })
  await projects.load().catch((error: unknown) => console.error('Loading projects failed:', error))

  const page = appPage()
  registerIpc(
    createHandlers({
      appInfo: { name: app.getName(), version: app.getVersion(), development: !app.isPackaged },
      environmentStatus,
      terminals,
      homeDir: homedir(),
      projects,
      pickFolder,
      issues
    }),
    (url) => isAppPage(url, page)
  )
  const window = createMainWindow()

  // The selected project's issues are fetched every minute and whenever the
  // window comes back into focus, but not more than every 15 seconds.
  let lastRefresh = 0
  const refreshSelected = (minimumGapMs: number): void => {
    const id = projects.state().selectedProjectId
    if (!id || Date.now() - lastRefresh < minimumGapMs) return
    lastRefresh = Date.now()
    void issues.refresh(id)
  }
  setInterval(() => refreshSelected(0), 60_000)
  window.on('focus', () => refreshSelected(15_000))

  // Repos may have been added, removed or moved since the last run.
  void projects.rescanAll().catch((error: unknown) => console.error('Rescan failed:', error))
})
