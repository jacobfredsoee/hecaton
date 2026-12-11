import { app } from 'electron'
import { registerIpc } from './ipc'
import { createHandlers } from './ipc/handlers'
import { environmentStatus, startResolvingEnvironment } from './platform'
import { isAppPage } from './security'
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

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

void app.whenReady().then(() => {
  const page = appPage()
  registerIpc(
    createHandlers({
      appInfo: { name: app.getName(), version: app.getVersion() },
      environmentStatus
    }),
    (url) => isAppPage(url, page)
  )
  createMainWindow()
})
