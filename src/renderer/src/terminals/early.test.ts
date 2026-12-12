import { describe, expect, it } from 'vitest'
import { EarlyOutput, exitLine, MAX_ENDED } from './early'

const at = (offset: number, data: string) => ({ data, offset })
const exit = (code: number) => ({ data: exitLine(code), offset: null })

describe('EarlyOutput', () => {
  it('keeps output in order, with its offsets, until it is taken, then no longer', () => {
    const early = new EarlyOutput()
    early.data('terminal-1', at(0, 'Attached to '))
    early.data('terminal-1', at(12, 'hecaton-app-chat-1\r\n'))
    early.data('terminal-2', at(0, 'other'))
    expect(early.take('terminal-1')).toEqual([
      at(0, 'Attached to '),
      at(12, 'hecaton-app-chat-1\r\n')
    ])
    expect(early.take('terminal-1')).toEqual([])
    expect(early.take('terminal-2')).toEqual([at(0, 'other')])
  })

  it('keeps the output and the exit line of a terminal that ended before its xterm was made', () => {
    const early = new EarlyOutput()
    early.data('terminal-1', at(0, 'No background session abc\r\n'))
    early.exit('terminal-1', 1)
    expect(early.take('terminal-1')).toEqual([
      at(0, 'No background session abc\r\n'),
      { data: '\r\n[Process exited with code 1]\r\n', offset: null }
    ])
  })

  it('gives a terminal that ended without printing its exit line', () => {
    const early = new EarlyOutput()
    early.exit('terminal-1', 0)
    expect(early.take('terminal-1')).toEqual([exit(0)])
  })

  it('keeps only the most recent ended terminals that never got an xterm', () => {
    const early = new EarlyOutput(2)
    early.data('running', at(0, 'still going'))
    for (const id of ['ended-1', 'ended-2', 'ended-3']) {
      early.data(id, at(0, `${id} printed`))
      early.exit(id, 1)
    }
    expect(early.ids.sort()).toEqual(['ended-2', 'ended-3', 'running'])
  })

  it('does not count an ended terminal whose output was taken or dropped', () => {
    const early = new EarlyOutput(1)
    early.exit('taken', 0)
    early.take('taken')
    early.exit('dropped', 0)
    early.drop('dropped')
    early.exit('kept', 2)
    expect(early.take('kept')).toEqual([exit(2)])
  })

  it(`keeps ${MAX_ENDED} ended terminals by default`, () => {
    const early = new EarlyOutput()
    for (let n = 0; n <= MAX_ENDED; n++) early.exit(`ended-${n}`, 0)
    expect(early.ids).toHaveLength(MAX_ENDED)
    expect(early.ids).not.toContain('ended-0')
  })
})
