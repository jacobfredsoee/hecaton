import { describe, expect, it } from 'vitest'
import { counted } from './words'

describe('counted', () => {
  it('says one in the singular', () => {
    expect(counted(1, 'team')).toBe('1 team')
  })

  it('says several, and none, in the plural', () => {
    expect(counted(2, 'team')).toBe('2 teams')
    expect(counted(0, 'team')).toBe('0 teams')
  })

  it('uses an irregular plural when given', () => {
    expect(counted(1, 'child', 'children')).toBe('1 child')
    expect(counted(3, 'child', 'children')).toBe('3 children')
  })
})
