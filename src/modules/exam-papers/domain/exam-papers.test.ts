import { describe, expect, it } from 'vitest'
import {
  ExamPaperValidationError,
  MIXED_QUIZ_SIZE,
  SUBMIT_GRACE_SECONDS,
  inTime,
  normalizeDuration,
  secondsLeft,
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
import { normalizePaperCode, paperCodeMedium, parseAnswerKey } from './answer-key'
import { bookletOf, normalizeReadQuestions } from './paper-reading'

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
  const q = (text: string, correct_index: number | null = 0, options = ['a', 'b', 'c', 'd'], number: number | null = null) => ({ text, options, correct_index, explanation: null, number })
  const read = (...questions: ReturnType<typeof q>[]) => ({ questions, duration_minutes: null, paper_code: null, booklet_code: null })

  it('keeps good questions and counts what it drops', () => {
    const { questions, skipped } = normalizeReadQuestions(read(q('One?'), q('Two?', null), q('Three?', 0, ['a', 'b', 'c']), q('one?'), q('Four?', 5)))
    expect(questions.map((x) => x.text)).toEqual(['One?'])
    expect(skipped).toBe(4)
  })
  it('skips questions already on the paper and stops when the paper is full', () => {
    const { questions, skipped } = normalizeReadQuestions(read(q('Old?'), q('New?'), q('Newer?')), { existing: ['old?'], room: 1 })
    expect(questions.map((x) => x.text)).toEqual(['New?'])
    expect(skipped).toBe(2)
  })

  const key = { booklet: 'B' as const, answers: parseAnswerKey('1\nA\nC\nD\nB\n2\nB\nX\nA\nA').answers }

  it('takes answers from the key alone, matched by printed number', () => {
    // The model's own answer (0) is ignored; question 3 has no key row and 9 has no number.
    const { questions, skipped } = normalizeReadQuestions(read(q('Second?', 0, undefined, 2), q('First?', 0, undefined, 1), q('Third?', 0, undefined, 3), q('Unnumbered?')), { key })
    expect(questions).toEqual([
      expect.objectContaining({ text: 'Second?', number: 2, deleted: true }),
      expect.objectContaining({ text: 'First?', number: 1, deleted: false, correctIndex: 2 }),
    ])
    expect(skipped).toBe(2)
  })
  it('keeps two questions with the same stem when the numbers differ, and drops a repeated number', () => {
    const { questions } = normalizeReadQuestions(read(q('Find the odd one', null, undefined, 1), q('Find the odd one', null, undefined, 2), q('Again', null, undefined, 1)), { key })
    expect(questions.map((x) => x.number)).toEqual([1, 2])
  })
})

describe('the answer key', () => {
  const text = 'FINAL ANSWER KEY\nQuestion Paper Code:85-26 M\nCategory Code:571/2025\nDate Of Test:19-Sep-2026\nQ No.\nQUESTION BOOKLET ALPHA CODE\nA\nB\nC\nD\n1\nB\nC\nC\nB\n5\nA\nX\nA\nC\n'
  it('reads the table, the code and deletions', () => {
    const key = parseAnswerKey(text)
    expect(key).toMatchObject({ code: '85/26', final: true })
    expect(key.answers.get(1)).toEqual({ A: 1, B: 2, C: 2, D: 1 })
    expect(key.answers.get(5)).toEqual({ A: 0, B: 'deleted', C: 0, D: 2 })
    expect(key.answers.size).toBe(2)
  })
  it('writes a paper code one way', () => {
    expect(['090-26', '90/2026', '85/26-M', '91/26 - K', 'no code'].map(normalizePaperCode)).toEqual(['90/26', '90/26', '85/26', '91/26', null])
    expect([paperCodeMedium('85-26 M'), paperCodeMedium('103/26 (M/T/K)'), paperCodeMedium('090-26')]).toEqual(['M', null, null])
  })
  it('finds the booklet letter on the cover or in the file name', () => {
    expect(bookletOf('a', null)).toBe('A')
    for (const name of ['85-26-M (A)_0.pdf', '085-26-K (Set A).pdf', '102-2026-M_A.pdf', '098-2026-M-A.pdf', '105-26 (A).pdf']) expect(bookletOf(null, name)).toBe('A')
    expect(bookletOf(null, '099-26M.pdf')).toBeNull()
  })
})

describe('the clock', () => {
  const started = new Date('2026-12-15T10:00:00Z')
  const after = (s: number) => new Date(started.getTime() + s * 1000)
  it('counts down from the limit, with a short grace for the hand-in to travel', () => {
    expect(secondsLeft(started, 90, after(60))).toBe(5340)
    expect(inTime(started, 90, after(5400 + SUBMIT_GRACE_SECONDS))).toBe(true)
    expect(inTime(started, 90, after(5400 + SUBMIT_GRACE_SECONDS + 1))).toBe(false)
  })
  it('accepts a sensible limit or none', () => {
    expect([normalizeDuration('90'), normalizeDuration(''), normalizeDuration(null)]).toEqual([90, null, null])
    for (const bad of [0, 1.5, 301, 'x']) expect(() => normalizeDuration(bad)).toThrow(ExamPaperValidationError)
  })
})
