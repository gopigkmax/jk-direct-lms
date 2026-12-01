import { describe, expect, it } from 'vitest'
import { normalizeNewQuestion, normalizeNewTest, scoreAttempt, TestValidationError } from './mock-test'

const q = (correctIndex: number) => ({ correctIndex, options: ['a', 'b', 'c', 'd'] })

describe('scoreAttempt', () => {
  it('gives 1 per right answer and takes 1/3 per wrong one', () => {
    const r = scoreAttempt([q(0), q(1), q(2), q(3)], [0, 1, 0, null])
    expect(r).toEqual({ score: 1.67, total: 4, correct: 2, wrong: 1, unanswered: 1 })
  })
  it('never goes below zero', () => {
    expect(scoreAttempt([q(0), q(0)], [1, 2]).score).toBe(0)
  })
  it('treats out-of-range answers as unanswered', () => {
    expect(scoreAttempt([q(0)], [9]).unanswered).toBe(1)
  })
})

describe('normalizeNewQuestion', () => {
  it('drops blank choices and checks the correct index', () => {
    expect(
      normalizeNewQuestion({ text: ' Who? ', options: ['A', '', 'B'], correctIndex: 1 }),
    ).toEqual({ text: 'Who?', options: ['A', 'B'], correctIndex: 1, explanation: null })
  })
  it('rejects a single choice, duplicates and a bad index', () => {
    expect(() => normalizeNewQuestion({ text: 'x', options: ['A'], correctIndex: 0 })).toThrow(TestValidationError)
    expect(() => normalizeNewQuestion({ text: 'x', options: ['A', 'a'], correctIndex: 0 })).toThrow(TestValidationError)
    expect(() => normalizeNewQuestion({ text: 'x', options: ['A', 'B'], correctIndex: 5 })).toThrow(TestValidationError)
  })
})

describe('normalizeNewTest', () => {
  it('validates the time limit', () => {
    expect(normalizeNewTest({ title: 'Mock 1', durationMinutes: '75' }).durationMinutes).toBe(75)
    expect(normalizeNewTest({ title: 'Mock 1', durationMinutes: '' }).durationMinutes).toBeNull()
    expect(() => normalizeNewTest({ title: 'Mock 1', durationMinutes: 0 })).toThrow(TestValidationError)
  })
})
