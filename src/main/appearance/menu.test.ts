import type { MenuItemConstructorOptions } from 'electron'
import { describe, expect, it } from 'vitest'
import { APPEARANCE_LABELS, DEFAULT_APPEARANCE, type Appearance } from '../../shared/appearance'
import { appMenuTemplate, appearanceItemId } from './menu'

function template(appearance: Appearance = DEFAULT_APPEARANCE, appMenu = true) {
  const chosen: Appearance[] = []
  const menu = appMenuTemplate({ appMenu, appearance, choose: (choice) => chosen.push(choice) })
  return { menu, chosen }
}

function submenu(item: MenuItemConstructorOptions | undefined): MenuItemConstructorOptions[] {
  if (!Array.isArray(item?.submenu)) throw new Error(`${item?.label} has no submenu`)
  return item.submenu
}

function view(menu: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  return submenu(menu.find((item) => item.label === 'View'))
}

function appearanceItems(menu: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  return submenu(view(menu).find((item) => item.label === 'Appearance'))
}

describe('appMenuTemplate (#157)', () => {
  it("keeps Electron's menus, with the app menu first on macOS", () => {
    expect(template('system', true).menu.map((item) => item.role ?? item.label)).toEqual([
      'appMenu',
      'fileMenu',
      'editMenu',
      'View',
      'windowMenu'
    ])
    expect(template('system', false).menu.map((item) => item.role ?? item.label)).toEqual([
      'fileMenu',
      'editMenu',
      'View',
      'windowMenu'
    ])
  })

  it("keeps Electron's View menu, reload and all, and adds Appearance at its end", () => {
    expect(view(template().menu).map((item) => item.role ?? item.label ?? item.type)).toEqual([
      'reload',
      'forceReload',
      'toggleDevTools',
      'separator',
      'resetZoom',
      'zoomIn',
      'zoomOut',
      'separator',
      'togglefullscreen',
      'separator',
      'Appearance'
    ])
  })

  it('offers System, Light and Dark as radio items, with System checked by default', () => {
    const items = appearanceItems(template().menu)
    expect(items.map(({ id, label, type, checked }) => ({ id, label, type, checked }))).toEqual([
      { id: 'appearance-system', label: 'System', type: 'radio', checked: true },
      { id: 'appearance-light', label: 'Light', type: 'radio', checked: false },
      { id: 'appearance-dark', label: 'Dark', type: 'radio', checked: false }
    ])
  })

  it.each(['light', 'dark'] as const)('checks %s when it is the choice', (choice) => {
    const items = appearanceItems(template(choice).menu)
    expect(items.filter((item) => item.checked).map((item) => item.id)).toEqual([
      appearanceItemId(choice)
    ])
  })

  it('says which choice was clicked', () => {
    const { menu, chosen } = template('system')
    for (const item of appearanceItems(menu)) {
      ;(item.click as () => void)()
    }
    expect(chosen).toEqual(['system', 'light', 'dark'])
  })

  it('names the choices in English', () => {
    expect(APPEARANCE_LABELS).toEqual({ system: 'System', light: 'Light', dark: 'Dark' })
  })
})
