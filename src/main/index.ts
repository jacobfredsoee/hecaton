import { app, BrowserWindow, dialog } from 'electron'
import { homedir } from 'node:os'
import { emitEvent, registerIpc } from './ipc'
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
  const projects = new ProjectStore(userDataPaths().projectsFile, {
    onChange: (state) => emitEvent('projects.changed', state),
    log: (message) => console.warn(message)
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
      pickFolder
    }),
    (url) => isAppPage(url, page)
  )
  createMainWindow()

  // Repos may have been added, removed or moved since the last run.
  void projects.rescanAll().catch((error: unknown) => console.error('Rescan failed:', error))
})
