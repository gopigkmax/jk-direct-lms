import { describe, expect, it } from 'vitest'
import { daysWithoutMalayalam, fingerprint } from './bilingual'

describe('daysWithoutMalayalam', () => {
  it('lists days with a quiz question that has no approved Malayalam, ignoring old blanks', () => {
    const english = { text: 'q', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null }
    const done = { ...english, answer: null, textMl: 'ചോ', optionsMl: ['1', '2', '3', '4'], mlApprovedFor: fingerprint(english) }
    const quiz = [
      { ...done, dayNumber: 1 },
      { ...english, answer: null, dayNumber: 3 },
      { ...done, mlApprovedFor: null, dayNumber: 2 },
      { ...english, answer: 'blank', dayNumber: 4 },
    ]
    expect(daysWithoutMalayalam(quiz)).toEqual([2, 3])
  })
})
