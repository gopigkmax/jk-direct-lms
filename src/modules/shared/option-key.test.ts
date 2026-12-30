import { describe, expect, it } from 'vitest'
import { optionKey } from './option-key'

describe('optionKey', () => {
  it.each([
    ['+2 D', '-2 D'],
    ['+2 D', '−2 D'],
    ['1/v + 1/u = 1/f', '1/v - 1/u = 1/f'],
    ['x + y', 'x - y'],
    ['1.5', '15'],
    ['.5', '5'],
    ['10%', '10'],
    ['R = 2f', 'R = f/2'],
  ])('%s and %s are different answers', (a, b) => {
    expect(optionKey(a)).not.toBe(optionKey(b))
  })

  it.each([
    ['1903', ' 1903. '],
    ['Far-sighted', 'far sighted'],
    ['1,000', '1000'],
    ['1,00,000', '100000'],
    ['Dr. Palpu', 'Dr Palpu'],
    ['−2 D', '-2 D'],
    ['"Guru"', 'Guru'],
  ])('%s and %s are the same answer', (a, b) => {
    expect(optionKey(a)).toBe(optionKey(b))
  })
})
