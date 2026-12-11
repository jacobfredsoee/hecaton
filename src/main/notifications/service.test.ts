import { describe, expect, it, vi } from 'vitest'
import type { NeedItem } from '../../shared/notifications'
import { NeedsService } from './service'

function item(key: string): NeedItem {
  return {
    key,
    projectId: 'app',
    kind: 'needs-you',
    sessionId: 'w1',
    title: `Title ${key}`,
    body: `Body ${key}`
  }
}

function setup() {
  let current: NeedItem[] = []
  const shown: { item: NeedItem; click(): void }[] = []
  const badges: number[] = []
  const onChange = vi.fn()
  const onOpen = vi.fn()
  const service = new NeedsService({
    collect: () => current,
    notifier: {
      show: (shownItem, click) => shown.push({ item: shownItem, click }),
      setBadgeCount: (count) => badges.push(count)
    },
    onChange,
    onOpen
  })
  return { service, shown, badges, onChange, onOpen, set: (items: NeedItem[]) => (current = items) }
}

describe('NeedsService', () => {
  it('notifies once per occurrence, keeps the badge count, and clears it when resolved', () => {
    const { service, shown, badges, onChange, set } = setup()
    service.update()
    expect(shown).toEqual([])
    expect(badges).toEqual([0])

    set([item('a')])
    service.update()
    service.update()
    service.update()
    expect(shown.map((entry) => entry.item.key)).toEqual(['a'])
    expect(badges).toEqual([0, 1])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(service.view()).toEqual({ items: [item('a')] })

    set([item('a'), item('b')])
    service.update()
    expect(shown.map((entry) => entry.item.key)).toEqual(['a', 'b'])
    expect(badges).toEqual([0, 1, 2])

    set([])
    service.update()
    expect(badges).toEqual([0, 1, 2, 0])
    expect(onChange).toHaveBeenLastCalledWith({ items: [] })

    // The same thing again, after it was resolved, is a new occurrence.
    set([item('a')])
    service.update()
    expect(shown.map((entry) => entry.item.key)).toEqual(['a', 'b', 'a'])
  })

  it('opens the item whose notification is clicked', () => {
    const { service, shown, onOpen, set } = setup()
    set([item('a')])
    service.update()
    shown[0]?.click()
    expect(onOpen).toHaveBeenCalledWith(item('a'))
  })
})
