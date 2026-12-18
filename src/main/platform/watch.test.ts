import { EventEmitter } from 'node:events'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { watchFolder } from './watch'

let folder: ReturnType<typeof tempFolder>
let root: string
beforeEach(() => {
  folder = tempFolder('hecaton-watch-')
  root = folder.path
})
afterEach(() => {
  vi.useRealTimers()
  vi.doUnmock('node:fs')
  vi.resetModules()
  folder.cleanup()
})

/** watchFolder over a fake `fs.watch`, so a change is made by calling `change()`. */
async function withFakeWatch(options: { throws?: boolean } = {}) {
  const watcher = Object.assign(new EventEmitter(), { close: vi.fn() })
  let change = (): void => {}
  vi.resetModules()
  vi.doMock('node:fs', () => ({
    watch: (_dir: string, listener: () => void) => {
      if (options.throws) throw new Error('ENOENT')
      change = listener
      return watcher
    }
  }))
  const { watchFolder: watchFake } = await import('./watch')
  vi.useFakeTimers()
  return { watchFake, watcher, change: () => change() }
}

describe('watchFolder', () => {
  it('calls onChange once, after the wait, for a burst of changes', async () => {
    const { watchFake, change } = await withFakeWatch()
    const onChange = vi.fn()
    const stop = watchFake(root, onChange, { debounceMs: 50, pollMs: 60_000 })
    change()
    vi.advanceTimersByTime(30)
    change()
    vi.advanceTimersByTime(30)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(30)
    expect(onChange).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })

  it('calls onChange on the poll when nothing changes', async () => {
    const { watchFake } = await withFakeWatch()
    const onChange = vi.fn()
    const stop = watchFake(root, onChange, { debounceMs: 50, pollMs: 1000 })
    vi.advanceTimersByTime(2500)
    expect(onChange).toHaveBeenCalledTimes(2)
    stop()
  })

  it('does not throw when the watcher reports an error, and the poll goes on', async () => {
    const { watchFake, watcher } = await withFakeWatch()
    const onChange = vi.fn()
    const stop = watchFake(root, onChange, { debounceMs: 50, pollMs: 1000 })
    expect(() => watcher.emit('error', new Error('EPERM'))).not.toThrow()
    vi.advanceTimersByTime(1000)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })

  it('falls back to the poll when watching throws', async () => {
    const { watchFake } = await withFakeWatch({ throws: true })
    const onChange = vi.fn()
    const stop = watchFake(root, onChange, { debounceMs: 50, pollMs: 1000 })
    vi.advanceTimersByTime(1000)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })

  it('stopping ends the poll, a change that is waiting, and the watcher', async () => {
    const { watchFake, watcher, change } = await withFakeWatch()
    const onChange = vi.fn()
    const stop = watchFake(root, onChange, { debounceMs: 50, pollMs: 1000 })
    change()
    stop()
    vi.advanceTimersByTime(5000)
    expect(onChange).not.toHaveBeenCalled()
    expect(watcher.close).toHaveBeenCalledTimes(1)
  })

  it('hears a change to a real folder', async () => {
    const onChange = vi.fn()
    const stop = watchFolder(root, onChange, { debounceMs: 10, pollMs: 60_000 })
    try {
      // The system may need a moment before it reports the first change.
      let n = 0
      const writer = setInterval(() => writeFileSync(join(root, 'a'), String(n++)), 25)
      try {
        await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 5_000 })
      } finally {
        clearInterval(writer)
      }
    } finally {
      stop()
    }
  })
})
