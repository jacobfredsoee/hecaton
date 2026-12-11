import { app } from 'electron'
import { createMainWindow, hardenWebContents } from './window'

// Sandbox every renderer, whatever its own settings say.
app.enableSandbox()

app.on('web-contents-created', (_event, contents) => hardenWebContents(contents))

// Hecaton has one window. Closing it quits the app on every platform.
app.on('window-all-closed', () => app.quit())

void app.whenReady().then(() => {
  createMainWindow()
})
