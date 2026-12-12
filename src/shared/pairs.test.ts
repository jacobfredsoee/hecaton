import { describe, expect, it } from 'vitest'
import { placeInLine } from './pairs'

describe('placeInLine (#100)', () => {
  it.each([
    [1, '1st in line'],
    [2, '2nd in line'],
    [3, '3rd in line'],
    [4, '4th in line'],
    [11, '11th in line'],
    [12, '12th in line'],
    [13, '13th in line'],
    [21, '21st in line'],
    [22, '22nd in line'],
    [101, '101st in line'],
    [111, '111th in line']
  ])('says %i as %s', (place, text) => {
    expect(placeInLine(place)).toBe(text)
  })
})
