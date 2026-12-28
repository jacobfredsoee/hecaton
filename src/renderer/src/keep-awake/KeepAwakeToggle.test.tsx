import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { KEEP_AWAKE_EMBLEMS, type KeepAwakeComputer } from '../../../shared/keep-awake'
import { KeepAwakeButton } from './KeepAwakeToggle'

function html(on: boolean, busy = false, computer: KeepAwakeComputer = 'mac'): string {
  return renderToStaticMarkup(
    createElement(KeepAwakeButton, {
      view: { supported: true, computer, on, problem: null },
      busy,
      onToggle: () => undefined
    })
  )
}

/** The name written under the cup, which is the button's accessible name too. */
function nameOf(markup: string): string | undefined {
  return /<span class="emblem-name">([^<]*)<\/span>/.exec(markup)?.[1]
}

describe('the keep-awake toggle as drawn (#172)', () => {
  it('says Keeping awake and is pressed when on', () => {
    const markup = html(true)
    expect(nameOf(markup)).toBe('Keeping awake')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup.match(/<path /g)).toHaveLength(KEEP_AWAKE_EMBLEMS.on.charge.length)
  })

  it('says Keep awake and is not pressed when off', () => {
    const markup = html(false)
    expect(nameOf(markup)).toBe('Keep awake')
    expect(markup).toContain('aria-pressed="false"')
    expect(markup.match(/<path /g)).toHaveLength(KEEP_AWAKE_EMBLEMS.off.charge.length)
  })

  it('keeps its name while a change runs, until the main process says the new state', () => {
    expect(nameOf(html(false, true))).toBe('Keep awake')
    expect(html(false, true)).toContain('aria-busy="true"')
    expect(nameOf(html(true, true))).toBe('Keeping awake')
  })

  it('keeps its tooltip, which says on or off', () => {
    expect(html(true)).toContain(
      'title="Keep this Mac awake: on\nClosing the lid still puts it to sleep."'
    )
    expect(html(false)).toContain(
      'title="Keep this Mac awake: off\nClosing the lid still puts it to sleep."'
    )
  })

  it('calls a PC a PC in its tooltip, as the main process says (#461)', () => {
    expect(html(true, false, 'pc')).toContain(
      'title="Keep this PC awake: on\nClosing the lid may still put it to sleep."'
    )
    expect(nameOf(html(true, false, 'pc'))).toBe('Keeping awake')
  })
})
