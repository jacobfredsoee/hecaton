import { app, BrowserWindow, shell, type WebContents } from 'electron'
import { join } from 'node:path'
import { isOpenableExternally } from './security'

/** Creates the app's single window with the security settings from design section 18. */
export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'Hecaton',
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false
    }
  })

  window.once('ready-to-show', () => window.show())

  // The dev server URL is only honoured in an unpackaged app run by `npm run dev`.
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

/**
 * Blocks navigation, new windows and webviews in every web contents. Links go
 * to the system browser instead, and only http and https links.
 */
export function hardenWebContents(contents: WebContents): void {
  contents.on('will-navigate', (event) => {
    event.preventDefault()
    openExternally(event.url)
  })
  contents.setWindowOpenHandler(({ url }) => {
    openExternally(url)
    return { action: 'deny' }
  })
  contents.on('will-attach-webview', (event) => event.preventDefault())
}

function openExternally(url: string): void {
  if (isOpenableExternally(url)) {
    void shell.openExternal(url)
  }
}
