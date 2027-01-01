import { app, BrowserWindow, shell, type WebContents } from 'electron'
import { join } from 'node:path'
import { isOpenableExternally, type AppPage } from './security'

/**
 * The app's own page: the built index.html, or the dev server when run by
 * `npm run dev`. The dev server is only honoured in an unpackaged app.
 */
export function appPage(): AppPage {
  return {
    indexFile: join(__dirname, '../renderer/index.html'),
    devServerUrl: app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
  }
}

/**
 * Whether an end-to-end test launched the app: `HECATON_E2E=1`, which only
 * e2e/launch.ts sets, and never in the packaged app. Its window is then never
 * shown or brought forward, so it does not take the keyboard from the app you
 * are using, and no key you press can reach it (#66). It shows no system
 * notification and sets no Dock badge either (#581).
 */
export function launchedByTest(): boolean {
  return !app.isPackaged && process.env['HECATON_E2E'] === '1'
}

/** Brings the window to the front, taking focus from the app in front. Not when a test launched the app. */
export function bringForward(window: BrowserWindow): void {
  if (window.isDestroyed() || launchedByTest()) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
  // On macOS the app must also take focus from whatever app is in front.
  app.focus({ steal: true })
}

/** The least room the window's page gets, in px. */
const MIN_PAGE_WIDTH = 900
const MIN_PAGE_HEIGHT = 600

/**
 * Sets the window's smallest size so that its page keeps its least room. That
 * size counts the window's frame, which is taller on Windows: a thicker title
 * bar, with the menu under it. The agents pane did not fit in what a window
 * 600 px tall left it there (#582). The menu takes its room only once the
 * window is laid out, so call this once the page is there.
 */
function keepRoomForPage(window: BrowserWindow): void {
  const [width = 0, height = 0] = window.getSize()
  const [pageWidth = 0, pageHeight = 0] = window.getContentSize()
  window.setMinimumSize(MIN_PAGE_WIDTH + width - pageWidth, MIN_PAGE_HEIGHT + height - pageHeight)
}

/** Creates the app's single window with the security settings of docs/wiki/security.md. */
export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'Hecaton',
    width: 1400,
    height: 900,
    minWidth: MIN_PAGE_WIDTH,
    minHeight: MIN_PAGE_HEIGHT,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      // A window a test never shows still draws and keeps its timers.
      backgroundThrottling: !launchedByTest()
    }
  })

  window.webContents.once('dom-ready', () => keepRoomForPage(window))
  if (!launchedByTest()) window.once('ready-to-show', () => window.show())

  const page = appPage()
  const load = (): void => {
    if (window.isDestroyed()) return
    if (page.devServerUrl) {
      void window.loadURL(page.devServerUrl)
    } else {
      void window.loadFile(page.indexFile)
    }
  }
  const delayMs = testLoadDelayMs()
  if (delayMs > 0) setTimeout(load, delayMs)
  else load()

  return window
}

/**
 * How long an end-to-end test makes the window's page wait before it loads:
 * `HECATON_E2E_LOAD_DELAY_MS`, read only when a test launched the app. A test
 * uses it to make a terminal print before the window listens (#97).
 */
function testLoadDelayMs(): number {
  const delayMs = Number(process.env['HECATON_E2E_LOAD_DELAY_MS'])
  return launchedByTest() && delayMs > 0 ? delayMs : 0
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
