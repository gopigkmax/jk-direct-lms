import { describe, expect, it } from 'vitest'
import {
  PRACTICE_DAILY_LIMIT,
  assertPracticeAllowance,
  generatedQuizTitle,
  normalizeGenerateRequest,
  normalizeGeneratedQuestions,
  quizSystemPrompt,
  quizUserPrompt,
  startOfIstDay,
} from './quiz-generation'
import { SubjectConflictError, SubjectValidationError } from './subjects'

const q = (text: string, options = ['A', 'B', 'C', 'D'], correct_index = 1) => ({ text, options, correct_index, explanation: 'because' })

describe('normalizeGenerateRequest', () => {
  it('defaults by kind, and Malayalam for the Malayalam subject', () => {
    expect(normalizeGenerateRequest({}, 'staff', 'constitution')).toEqual({ count: 10, difficulty: 'medium', language: 'en' })
    expect(normalizeGenerateRequest({}, 'practice', 'malayalam')).toEqual({ count: 5, difficulty: 'medium', language: 'ml' })
  })
  it('rejects counts outside the kind’s range', () => {
    expect(() => normalizeGenerateRequest({ count: 20 }, 'practice', 'x')).toThrow(SubjectValidationError)
    expect(() => normalizeGenerateRequest({ count: 2 }, 'staff', 'x')).toThrow(SubjectValidationError)
    expect(normalizeGenerateRequest({ count: '20' }, 'staff', 'x').count).toBe(20)
  })
  it('rejects unknown difficulty and language', () => {
    expect(() => normalizeGenerateRequest({ difficulty: 'insane' }, 'staff', 'x')).toThrow(SubjectValidationError)
    expect(() => normalizeGenerateRequest({ language: 'fr' }, 'staff', 'x')).toThrow(SubjectValidationError)
  })
})

describe('normalizeGeneratedQuestions', () => {
  it('keeps good questions up to the max', () => {
    const out = normalizeGeneratedQuestions({ questions: [q('One?'), q('Two?'), q('Three?')] }, 2)
    expect(out.map((x) => x.text)).toEqual(['One?', 'Two?'])
    expect(out[0]).toEqual({ text: 'One?', options: ['A', 'B', 'C', 'D'], correctIndex: 1, explanation: 'because' })
  })
  it('drops malformed questions rather than guessing', () => {
    const out = normalizeGeneratedQuestions(
      {
        questions: [
          q('Three options?', ['A', 'B', 'C']),
          q('Same options?', ['A', 'a', 'B', 'C']),
          q('Blank option?', ['A', '', 'B', 'C']),
          q('Out of range?', ['A', 'B', 'C', 'D'], 4),
          q('   '),
          q('Fine?'),
        ],
      },
      10,
    )
    expect(out.map((x) => x.text)).toEqual(['Fine?'])
  })
  it('drops repeats within the batch and from the already-asked list', () => {
    const out = normalizeGeneratedQuestions({ questions: [q('Who wrote it?'), q('who wrote it'), q('Old one?'), q('New one?')] }, 10, ['Old one'])
    expect(out.map((x) => x.text)).toEqual(['Who wrote it?', 'New one?'])
  })
})

describe('practice allowance', () => {
  it('allows up to the daily limit', () => {
    expect(() => assertPracticeAllowance(PRACTICE_DAILY_LIMIT - 1)).not.toThrow()
    expect(() => assertPracticeAllowance(PRACTICE_DAILY_LIMIT)).toThrow(SubjectConflictError)
  })
  it('counts the day in India time', () => {
    // 20:00 UTC on 1 Dec is 01:30 IST on 2 Dec → the day began 18:30 UTC on 1 Dec.
    expect(startOfIstDay(new Date('2026-12-01T20:00:00Z')).toISOString()).toBe('2026-12-01T18:30:00.000Z')
    expect(startOfIstDay(new Date('2026-12-01T10:00:00Z')).toISOString()).toBe('2026-11-30T18:30:00.000Z')
  })
})

describe('prompts and titles', () => {
  it('asks for the count, difficulty and language', () => {
    const p = quizSystemPrompt('Indian Constitution', { count: 7, difficulty: 'hard', language: 'ml' })
    expect(p).toContain('exactly 7')
    expect(p).toContain('HARD')
    expect(p).toContain('Malayalam')
  })
  it('sends typed notes inline and lists what not to repeat', () => {
    const p = quizUserPrompt({ noteTitle: 'Rights', body: 'Article 21…', avoid: ['Q1'] })
    expect(p).toContain('Article 21')
    expect(p).toContain('- Q1')
    expect(quizUserPrompt({ noteTitle: 'Scan', body: null, avoid: [] })).toContain('attached file')
  })
  it('names quizzes by note and kind', () => {
    expect(generatedQuizTitle('Rights', 'staff', 1)).toBe('Rights')
    expect(generatedQuizTitle('Rights', 'staff', 2)).toBe('Rights · set 2')
    expect(generatedQuizTitle('Rights', 'practice', 3)).toBe('Practice · Rights (3)')
  })
})
