import { describe, expect, it } from 'vitest'
import {
  ExamPaperValidationError,
  MIXED_QUIZ_SIZE,
  cleanAnswers,
  examKeyOf,
  normalizeExamName,
  normalizePaperDetails,
  normalizePaperQuestion,
  pickMixed,
  resolveMixedQuestions,
  scoreAttempt,
  sortPapers,
} from './exam-papers'
import { normalizeReadQuestions } from './paper-reading'

describe('examKeyOf', () => {
  it('slugs exam names so a dated exam finds its papers', () => {
    expect(examKeyOf('LDC')).toBe('ldc')
    expect(examKeyOf('  Village Field Assistant ')).toBe('village-field-assistant')
    expect(examKeyOf('LD Clerk (Thrissur)')).toBe('ld-clerk-thrissur')
    expect(examKeyOf('ldc')).toBe(examKeyOf('LDC'))
  })
  it('keeps Malayalam letters', () => {
    expect(examKeyOf('എൽഡിസി 2026')).toBe('എൽഡിസി-2026')
  })
})

describe('normalizeExamName', () => {
  it('trims and keys the name', () => {
    expect(normalizeExamName('  LDC   Main ')).toEqual({ name: 'LDC Main', key: 'ldc-main' })
  })
  it('rejects empty or symbol-only names', () => {
    expect(() => normalizeExamName('')).toThrow(ExamPaperValidationError)
    expect(() => normalizeExamName('***')).toThrow(ExamPaperValidationError)
  })
})

describe('normalizePaperDetails', () => {
  it('defaults the title to the exam and year', () => {
    expect(normalizePaperDetails({ year: '2024' }, 'LDC', 2026)).toEqual({ year: 2024, title: 'LDC 2024', source: null })
  })
  it('keeps a given title and source', () => {
    expect(normalizePaperDetails({ year: 2023, title: ' LDC Thrissur ', source: 'Kerala PSC' }, 'LDC', 2026)).toEqual({ year: 2023, title: 'LDC Thrissur', source: 'Kerala PSC' })
  })
  it('rejects a year in the future or far past', () => {
    expect(() => normalizePaperDetails({ year: 2027 }, 'LDC', 2026)).toThrow(ExamPaperValidationError)
    expect(() => normalizePaperDetails({ year: 1900 }, 'LDC', 2026)).toThrow(ExamPaperValidationError)
    expect(() => normalizePaperDetails({ year: 'abc' }, 'LDC', 2026)).toThrow(ExamPaperValidationError)
  })
})

describe('normalizePaperQuestion', () => {
  const ok = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur'], correctIndex: 1 }
  it('accepts four choices', () => {
    expect(normalizePaperQuestion(ok)).toEqual({ ...ok, explanation: null })
  })
  it('needs all four choices', () => {
    expect(() => normalizePaperQuestion({ ...ok, options: ['a', 'b', 'c', ''] , correctIndex: 0 })).toThrow(/4 choices/)
  })
  it('turns mock-test errors into paper validation errors', () => {
    expect(() => normalizePaperQuestion({ ...ok, correctIndex: 7 })).toThrow(ExamPaperValidationError)
    expect(() => normalizePaperQuestion({ ...ok, text: '' })).toThrow(ExamPaperValidationError)
  })
})

describe('cleanAnswers', () => {
  it('pads, trims and blanks anything that is not a choice', () => {
    expect(cleanAnswers([0, 'x', -1, 2.5, 3, 9], 5)).toEqual([0, null, null, null, 3])
    expect(cleanAnswers([1], 3)).toEqual([1, null, null])
  })
  it('throws when answers are missing', () => {
    expect(() => cleanAnswers(undefined, 3)).toThrow(ExamPaperValidationError)
  })
})

describe('scoring', () => {
  it('marks the PSC way: +1 right, −⅓ wrong, 0 blank', () => {
    const qs = [0, 1, 2, 3].map((c) => ({ correctIndex: c, options: ['a', 'b', 'c', 'd'] }))
    expect(scoreAttempt(qs, [0, 1, 0, null])).toEqual({ score: 1.67, total: 4, correct: 2, wrong: 1, unanswered: 1 })
  })
})

describe('pickMixed', () => {
  it('takes at most `size`, with no repeats', () => {
    const pool = Array.from({ length: 50 }, (_, i) => i)
    const got = pickMixed(pool, MIXED_QUIZ_SIZE, () => 0.42)
    expect(got).toHaveLength(MIXED_QUIZ_SIZE)
    expect(new Set(got).size).toBe(MIXED_QUIZ_SIZE)
  })
  it('returns everything when the pool is small', () => {
    expect(pickMixed([1, 2, 3], 20).sort()).toEqual([1, 2, 3])
  })
})

describe('resolveMixedQuestions', () => {
  const available = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  it('returns the questions in the order asked', () => {
    expect(resolveMixedQuestions(['c', 'a'], available)).toEqual([{ id: 'c' }, { id: 'a' }])
  })
  it('refuses unknown, repeated or missing ids', () => {
    expect(() => resolveMixedQuestions(['z'], available)).toThrow(ExamPaperValidationError)
    expect(() => resolveMixedQuestions(['a', 'a'], available)).toThrow(ExamPaperValidationError)
    expect(() => resolveMixedQuestions([], available)).toThrow(ExamPaperValidationError)
    expect(() => resolveMixedQuestions('a', available)).toThrow(ExamPaperValidationError)
  })
  it('refuses more than a mixed quiz holds', () => {
    const many = Array.from({ length: MIXED_QUIZ_SIZE + 1 }, (_, i) => ({ id: String(i) }))
    expect(() => resolveMixedQuestions(many.map((q) => q.id), many)).toThrow(ExamPaperValidationError)
  })
})

describe('sortPapers', () => {
  it('puts the newest year first', () => {
    const p = (year: number, t: number) => ({ year, createdAt: new Date(t) })
    expect(sortPapers([p(2022, 1), p(2024, 2), p(2024, 1)])).toEqual([p(2024, 1), p(2024, 2), p(2022, 1)])
  })
})

describe('normalizeReadQuestions', () => {
  const q = (text: string, correct_index: number | null = 0, options = ['a', 'b', 'c', 'd']) => ({ text, options, correct_index, explanation: null })
  it('keeps good questions and counts what it drops', () => {
    const { questions, skipped } = normalizeReadQuestions({ questions: [q('One?'), q('Two?', null), q('Three?', 0, ['a', 'b', 'c']), q('one?'), q('Four?', 5)] })
    expect(questions.map((x) => x.text)).toEqual(['One?'])
    expect(skipped).toBe(4)
  })
  it('skips questions already on the paper and stops when the paper is full', () => {
    const { questions, skipped } = normalizeReadQuestions({ questions: [q('Old?'), q('New?'), q('Newer?')] }, ['old?'], 1)
    expect(questions.map((x) => x.text)).toEqual(['New?'])
    expect(skipped).toBe(2)
  })
})
