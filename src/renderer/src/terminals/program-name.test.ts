import { describe, expect, it } from 'vitest'
import { programName } from './program-name'

describe('programName (#582)', () => {
  it.each([
    ['claude', 'claude'],
    ['/usr/local/bin/node', 'node'],
    ['C:\\tools\\node.exe', 'node'],
    ['C:/tools/Node.EXE', 'Node'],
    ['/usr/bin/', '/usr/bin/']
  ])('names %j as %j', (command, name) => {
    expect(programName(command)).toBe(name)
  })
})
