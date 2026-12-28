import { describe, expect, it } from 'vitest'
import { insertFound, joinPageGroups, missingNumbers } from './page-groups'
import { normalizeReadQuestions, type ReadPaper } from './paper-reading'

type Q = ReadPaper['questions'][number]
const q = (number: number | null, text = `Question about topic ${number}`, options = ['one', 'two', 'three', 'four'], correct_index: number | null = 0): Q => ({ number, text, options, correct_index, explanation: null })
const paper = (questions: Q[]): ReadPaper => ({ questions, duration_minutes: null, paper_code: null, booklet_code: null })
const numbers = (qs: Q[]) => qs.map((x) => x.number)

describe('putting page groups back together', () => {
  it('keeps the whole copy of a question cut by a page edge, once', () => {
    expect(joinPageGroups([[q(1), q(2)], [q(2, 'cut', ['three', 'four']), q(3)]]).flat()).toEqual([q(1), q(2), q(3)])
    expect(joinPageGroups([[q(1), q(2, 'cut', ['one'])], [q(2), q(3)]]).flat()).toEqual([q(1), q(2), q(3)])
  })

  it('keeps both when a new section starts again at the same number', () => {
    const joined = joinPageGroups([[q(1, 'Capital of Kerala is which city', ['Kochi', 'Kollam', 'Palakkad', 'Thrissur'])], [q(1, 'Value of twelve squared', ['144', '121', '169', '100'])]])
    expect(joined.flat()).toHaveLength(2)
  })
})

describe('finding the questions nobody copied', () => {
  it('sees gaps, half-read questions, and the end of the paper from its key', () => {
    expect(missingNumbers([q(1), q(2), q(4), q(5, 'half', ['a'])], [1, 2, 3, 4, 5, 6])).toEqual([3, 5, 6])
    expect(missingNumbers([q(1), q(2), q(3)])).toEqual([])
  })

  it('says nothing when the numbering cannot tell', () => {
    expect(missingNumbers([q(1), q(2), q(5), q(1, 'again')])).toEqual([])
    expect(missingNumbers([q(1), q(2), q(2026)])).toEqual([])
    expect(missingNumbers([q(null), q(null), q(9)])).toEqual([])
  })

  it('puts found questions in their place and ignores ones not asked for', () => {
    expect(numbers(insertFound([q(1), q(2, 'half', []), q(4)], [q(3), q(2), q(9)], [2, 3]))).toEqual([1, 2, 3, 4])
  })
})

describe('what counts as a repeat', () => {
  it('keeps a reused stem with other choices', () => {
    const stem = 'Find the odd one'
    const out = normalizeReadQuestions(paper([q(1, stem, ['Red', 'Blue', 'Green', 'Dog']), q(2, stem, ['Cat', 'Cow', 'Goat', 'Car']), q(3, stem, ['Red', 'Blue', 'Green', 'Dog'])]))
    expect(out.questions.map((x) => x.number)).toEqual([1, 2])
    expect(out.leftOut).toEqual([{ number: 3, text: stem, reason: 'repeat' }])
  })

  it('tells sums apart by their signs', () => {
    const opts = ['2', '8', '15', '4']
    expect(normalizeReadQuestions(paper([q(1, '5 + 3 = ?', opts), q(2, '5 - 3 = ?', opts)])).questions).toHaveLength(2)
  })

  it('leaves out what the exam already has, by stem and choices', () => {
    const existingQuestions = [{ text: 'Find the odd one', options: ['Red', 'Blue', 'Green', 'Dog'] }]
    const out = normalizeReadQuestions(paper([q(1, 'Find the odd one.', ['Red', 'Blue', 'Green', 'Dogs']), q(2, 'Find the odd one', ['Cat', 'Cow', 'Goat', 'Car'])]), { existingQuestions })
    expect(out.questions.map((x) => x.number)).toEqual([2])
    expect(out.leftOut[0].reason).toBe('in_exam')
  })

  it('names a question without a sure answer', () => {
    expect(normalizeReadQuestions(paper([q(7, 'Unsure', undefined, null)])).leftOut).toEqual([{ number: 7, text: 'Unsure', reason: 'no_answer' }])
  })
})
