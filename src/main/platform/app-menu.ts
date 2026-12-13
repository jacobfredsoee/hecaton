// The menu bar's shape on each system (#157). On macOS the first menu is the
// app's own, named after it, with About, Hide and Quit. Elsewhere there is none.

/** Whether the system puts an app menu, named after the app, first in the menu bar: macOS. */
export function hasAppMenu(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'darwin'
}
