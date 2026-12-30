import { describe, expect, it } from 'vitest'
import { normalizeChoiceQuestion, shuffleOptions } from './choice-question'

describe('normalizeChoiceQuestion', () => {
  it('tidies a good question', () => {
    expect(normalizeChoiceQuestion({ text: '  Who founded  the SNDP Yogam? ', options: [' Guru ', 'Ayyankali', 'Palpu', 'Kelappan'], correctIndex: 0, explanation: '  ' })).toEqual({
      text: 'Who founded the SNDP Yogam?',
      options: ['Guru', 'Ayyankali', 'Palpu', 'Kelappan'],
      correctIndex: 0,
      explanation: null,
    })
  })

  it('keeps options that differ only by a sign', () => {
    // Both printed in the Day 17 (Lens) notes, and both dropped before.
    const power = ['+0.5 D', '+2 D', '+5 D', '-2 D']
    const formula = ['1/v + 1/u = 1/f', '1/v - 1/u = 1/f', 'v + u = f', 'v x u = f']
    expect(normalizeChoiceQuestion({ text: 'The power of a lens of focal length +50 cm is', options: power, correctIndex: 1 }).options).toEqual(power)
    expect(normalizeChoiceQuestion({ text: 'Lens formula is', options: formula, correctIndex: 1 }).options).toEqual(formula)
  })

  it('refuses what a student could not answer fairly', () => {
    const options = ['a', 'b', 'c', 'd']
    expect(() => normalizeChoiceQuestion({ text: ' ', options, correctIndex: 0 })).toThrow(/question is required/)
    expect(() => normalizeChoiceQuestion({ text: 'Q?', options: ['a', 'b', '', 'd'], correctIndex: 0 })).toThrow(/all 4 options/)
    expect(() => normalizeChoiceQuestion({ text: 'Q?', options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 0 })).toThrow(/all 4 options/)
    expect(() => normalizeChoiceQuestion({ text: 'Q?', options: ['1903', 'b', 'c', '1903.'], correctIndex: 0 })).toThrow(/the same/)
    expect(() => normalizeChoiceQuestion({ text: 'Q?', options, correctIndex: 4 })).toThrow(/right option/)
    expect(() => normalizeChoiceQuestion({ text: 'Q?', options, correctIndex: -1 })).toThrow(/right option/)
  })
})

describe('shuffleOptions', () => {
  it('moves the right answer along with its option', () => {
    const q = { text: 'Q?', options: ['right', 'w1', 'w2', 'w3'], correctIndex: 0, explanation: null }
    for (const seed of [0, 0.2, 0.5, 0.8, 0.99]) {
      const out = shuffleOptions(q, () => seed)
      expect(out.options[out.correctIndex]).toBe('right')
      expect([...out.options].sort()).toEqual(['right', 'w1', 'w2', 'w3'])
    }
  })
})
