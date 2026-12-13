// The app's menu (#157): Electron's own menus, built from their roles so copy,
// paste, reload and the other defaults stay, with View > Appearance added:
// System, Light and Dark as radio items. Pure: the template is plain data, and
// the main process builds the menu from it.

import type { MenuItemConstructorOptions } from 'electron'
import { APPEARANCES, type Appearance } from './store'

/** What each choice is called in View > Appearance. */
export const APPEARANCE_LABELS: Readonly<Record<Appearance, string>> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark'
}

/** The id of a choice's menu item, so it can be found in the built menu. */
export function appearanceItemId(appearance: Appearance): string {
  return `appearance-${appearance}`
}

export interface AppMenuOptions {
  /** Whether the system puts an app menu, named after the app, first in the menu bar (macOS). */
  appMenu: boolean
  /** The choice that is checked. */
  appearance: Appearance
  /** Called when a choice is clicked. The radio items check it themselves. */
  choose(appearance: Appearance): void
}

/** The menu bar: the app menu on macOS, File, Edit, View with Appearance, and Window. */
export function appMenuTemplate(options: AppMenuOptions): MenuItemConstructorOptions[] {
  return [
    ...(options.appMenu ? [{ role: 'appMenu' } as const] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      // Electron's View menu, then Appearance.
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        {
          label: 'Appearance',
          submenu: APPEARANCES.map((appearance) => ({
            id: appearanceItemId(appearance),
            label: APPEARANCE_LABELS[appearance],
            type: 'radio',
            checked: appearance === options.appearance,
            click: () => options.choose(appearance)
          }))
        }
      ]
    },
    { role: 'windowMenu' }
  ]
}
