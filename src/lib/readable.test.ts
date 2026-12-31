import { describe, expect, it } from 'vitest'
import { onColour } from './readable'

describe('onColour', () => {
  it('writes navy on gold and white on the deep colours', () => {
    expect(onColour('#f2b705')).toBe('#14153b')
    for (const deep of ['#1e3a8a', '#0f766e', '#dc2f2f', '#7a5d00', '#111827']) expect(onColour(deep)).toBe('#ffffff')
  })
})
