import { app } from 'electron'
import { registerIpc } from './ipc'
import { createHandlers } from './ipc/handlers'
import { isAppPage } from './security'
import { appPage, createMainWindow, hardenWebContents } from './window'

// Sandbox every renderer, whatever its own settings say.
app.enableSandbox()

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

void app.whenReady().then(() => {
  const page = appPage()
  registerIpc(
    createHandlers({ appInfo: { name: app.getName(), version: app.getVersion() } }),
    (url) => isAppPage(url, page)
  )
  createMainWindow()
})
